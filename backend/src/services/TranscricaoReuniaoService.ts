import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

/**
 * A transcrição de uma reunião, com o nome de quem disse cada coisa.
 *
 * As partes gravadas (4 minutos cada, ver gravadorSegmentado.ts no frontend)
 * são de três tipos: o microfone do anfitrião ("host"), o som da chamada que
 * o anfitrião grava ao partilhar o separador do Jitsi ("sala": as vozes de
 * quem está do outro lado) e o microfone de um convidado ("convidado").
 *
 * 1. Cada parte é descodificada (ffmpeg) e partida em falas pelos silêncios.
 * 2. No som da chamada podem falar várias pessoas. O nosso Jitsi regista quem
 *    é o orador principal a cada momento (infra/jitsi/mod_businessos_eventos.lua);
 *    a parte é cortada nas trocas de orador — no silêncio mais próximo, porque
 *    o Jitsi só dá pela troca uns instantes depois de a pessoa começar — e cada
 *    pedaço leva o nome de quem falava.
 * 3. Cada pedaço é transcrito pelo gpt-transcribe, com os nomes das pessoas,
 *    o nome da empresa e o que acabou de ser dito como contexto.
 *
 * Sem ffmpeg, ou se a descodificação falhar, a parte vai inteira, como antes.
 * Sem registo do Jitsi (reuniões antigas), o som da chamada fica com o nome do
 * convidado, se só houver um, ou "Participantes da chamada".
 *
 * As horas são do servidor: as partes já chegam com a hora acertada pela do
 * servidor, e o Jitsi corre na mesma máquina.
 */

export type TipoParte = 'host' | 'convidado' | 'sala';

export interface ParteGravada {
    id: string;
    tipo: TipoParte;
    nome: string;
    inicio: number;           // ms, hora do servidor
    caminho: string;
}

export interface EventoJitsi {
    em: number;               // ms, hora do servidor
    tipo: string;             // 'entrou' | 'saiu' | 'fala' | 'nome' | 'fim'
    participante: string | null;
    nome: string | null;
    anfitriao: boolean;
    silencio: boolean;
}

export interface Fala {
    t: number;                // ms
    fim: number;              // ms
    nome: string;
    tipo: TipoParte;
    texto: string;
    incerto: boolean;
}

export interface Presenca {
    nome: string;
    papel: 'Anfitrião' | 'Equipa' | 'Convidado';
    entrou: number;
    saiu: number | null;
}

export interface Intervalo { a: number; b: number }   // segundos dentro de uma parte
export interface Pedaco extends Intervalo { nome: string }

const TAXA = 16000;            // 16 kHz, mono, 16 bits
const QUADRO = 320;            // 20 ms
const Q_SEG = QUADRO / TAXA;   // 0,02 s
const MAX_PEDACO = 28;         // segundos: o bastante para dar contexto, curto para as falas ficarem por ordem
const MODELOS = ['gpt-transcribe', 'gpt-4o-transcribe', 'whisper-1'];

// O que os modelos de voz às vezes "ouvem" no silêncio.
const ALUCINACOES = [
    /amara\.org/i,
    /^(obrigad[oa] por (assistir|ver)|legendas? (por|pela)|subt[ií]tulos)/i,
    /^\W*$/,
];

const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();

// ─── Áudio ───────────────────────────────────────────────────────────────────

let ffmpegExiste: Promise<boolean> | null = null;
function temFfmpeg(): Promise<boolean> {
    if (!ffmpegExiste) {
        ffmpegExiste = new Promise(res => {
            const p = spawn('ffmpeg', ['-version']);
            p.on('error', () => res(false));
            p.on('close', c => res(c === 0));
        });
    }
    return ffmpegExiste;
}

/** O áudio de uma parte em amostras de 16 kHz mono, ou null se não der. */
export async function descodificar(buffer: Buffer, ext: string): Promise<Int16Array | null> {
    if (!(await temFfmpeg())) return null;
    const tmp = path.join(os.tmpdir(), `reuniao-${crypto.randomUUID()}.${ext}`);
    fs.writeFileSync(tmp, buffer);
    try {
        const pcm = await new Promise<Buffer>((resolve, reject) => {
            const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', tmp, '-vn', '-ac', '1', '-ar', String(TAXA), '-f', 's16le', 'pipe:1']);
            const bocados: Buffer[] = [];
            let erro = '';
            const limite = setTimeout(() => p.kill('SIGKILL'), 120000);
            p.stdout.on('data', d => bocados.push(d));
            p.stderr.on('data', d => { erro += d; });
            p.on('error', e => { clearTimeout(limite); reject(e); });
            p.on('close', c => {
                clearTimeout(limite);
                if (c === 0) resolve(Buffer.concat(bocados));
                else reject(new Error(erro.trim().slice(-300) || `ffmpeg terminou com ${c}`));
            });
        });
        const util = pcm.length & ~1;
        if (util < TAXA) return null; // menos de meio segundo
        const copia = new Int16Array(util / 2);
        for (let i = 0; i < copia.length; i++) copia[i] = pcm.readInt16LE(i * 2);
        return copia;
    } catch (e: any) {
        console.error('[Transcrição] Não foi possível descodificar a parte:', e?.message || e);
        return null;
    } finally {
        fs.unlink(tmp, () => { /* já não interessa */ });
    }
}

/** Um bocado do áudio como ficheiro WAV, para enviar à transcrição. */
export function wav(pcm: Int16Array, a: number, b: number): Buffer {
    const i0 = Math.max(0, Math.floor(a * TAXA));
    const i1 = Math.min(pcm.length, Math.ceil(b * TAXA));
    const n = Math.max(0, i1 - i0);
    const out = Buffer.alloc(44 + n * 2);
    out.write('RIFF', 0); out.writeUInt32LE(36 + n * 2, 4); out.write('WAVE', 8);
    out.write('fmt ', 12); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
    out.writeUInt32LE(TAXA, 24); out.writeUInt32LE(TAXA * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
    out.write('data', 36); out.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) out.writeInt16LE(pcm[i0 + i], 44 + i * 2);
    return out;
}

/** A energia (dB) de cada quadro de 20 ms. */
export function energia(pcm: Int16Array): Float32Array {
    const n = Math.floor(pcm.length / QUADRO);
    const db = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        let soma = 0;
        for (let j = i * QUADRO; j < (i + 1) * QUADRO; j++) soma += pcm[j] * pcm[j];
        const rms = Math.sqrt(soma / QUADRO) / 32768;
        db[i] = rms > 0 ? 20 * Math.log10(rms) : -100;
    }
    return db;
}

/**
 * Onde há voz. O limiar acompanha o ruído de fundo de cada gravação (um
 * portátil numa sala não é o som limpo da chamada): fica 12 dB acima do
 * ruído, entre -60 e -35 dB. Pausas até 0,3 s não partem uma fala; voz com
 * menos de 0,2 s (um toque na mesa) não conta.
 */
export function detetarVoz(db: Float32Array): Intervalo[] {
    const n = db.length;
    if (!n) return [];
    const ordenado = Array.from(db).sort((x, y) => x - y);
    const ruido = ordenado[Math.floor(n * 0.15)];
    const limiar = Math.min(-35, Math.max(-60, ruido + 12));
    const PAUSA = 15, MIN_VOZ = 10, MARGEM = 0.15;
    const duracao = n * Q_SEG;

    const regioes: Intervalo[] = [];
    const fechar = (i0: number, i1: number) => {
        let voz = 0;
        for (let i = i0; i <= i1; i++) if (db[i] > limiar) voz++;
        if (voz < MIN_VOZ) return;
        const a = Math.max(0, i0 * Q_SEG - MARGEM);
        const b = Math.min(duracao, (i1 + 1) * Q_SEG + MARGEM);
        const ultima = regioes[regioes.length - 1];
        if (ultima && a <= ultima.b) ultima.b = Math.max(ultima.b, b);
        else regioes.push({ a, b });
    };
    let ini = -1, ult = -1;
    for (let i = 0; i < n; i++) {
        if (db[i] <= limiar) continue;
        if (ini >= 0 && i - ult <= PAUSA) { ult = i; continue; }
        if (ini >= 0) fechar(ini, ult);
        ini = i; ult = i;
    }
    if (ini >= 0) fechar(ini, ult);
    return regioes;
}

/** O ponto mais calmo (100 ms de menor energia) entre a e b, em segundos. */
export function pontoCalmo(db: Float32Array, a: number, b: number): number {
    const i0 = Math.max(0, Math.floor(a / Q_SEG)), i1 = Math.min(db.length - 5, Math.floor(b / Q_SEG));
    let melhor = (a + b) / 2, menor = Infinity;
    for (let i = i0; i <= i1; i++) {
        let s = 0;
        for (let k = 0; k < 5; k++) s += db[i + k];
        if (s < menor) { menor = s; melhor = (i + 2.5) * Q_SEG; }
    }
    return melhor;
}

/**
 * Onde cortar quando o Jitsi diz que o orador mudou em `pos` (segundos): no
 * silêncio mais perto de ~0,6 s antes (o Jitsi dá pela troca com atraso),
 * procurando até 2,5 s para trás e 0,7 s para a frente. Sem silêncio aí (as
 * pessoas falaram por cima uma da outra), no ponto mais calmo.
 */
export function ondeCortar(pos: number, voz: Intervalo[], db: Float32Array, duracao: number): number {
    const alvo = pos - 0.6;
    const de = pos - 2.5, ate = pos + 0.7;
    const silencios: Intervalo[] = [];
    let antes = 0;
    for (const r of voz) { if (r.a > antes) silencios.push({ a: antes, b: r.a }); antes = r.b; }
    if (antes < duracao) silencios.push({ a: antes, b: duracao });
    let melhor: number | null = null;
    for (const s of silencios) {
        if (s.b < de || s.a > ate) continue;
        const c = Math.min(Math.max(alvo, s.a), s.b);
        if (melhor === null || Math.abs(c - alvo) < Math.abs(melhor - alvo)) melhor = c;
    }
    if (melhor !== null) return Math.max(0, Math.min(duracao, melhor));
    return pontoCalmo(db, Math.max(0, pos - 1.5), Math.min(duracao, pos + 0.3));
}

/**
 * As falas de uma parte em pedaços para transcrever: cortados nas trocas de
 * orador; o mesmo orador fica junto até ~28 s, a não ser que pare mais de 2 s
 * depois de já ter dito alguma coisa (assim a resposta de outra pessoa, noutra
 * gravação, fica no sítio certo da conversa).
 */
export function agrupar(voz: Intervalo[], cortes: Array<{ em: number; nome: string }>, nomeInicial: string, db: Float32Array): Pedaco[] {
    const pontos = [...cortes].sort((x, y) => x.em - y.em);
    const nomeEm = (s: number) => {
        let nome = nomeInicial;
        for (const c of pontos) { if (c.em <= s) nome = c.nome; else break; }
        return nome;
    };

    // 1) Partir a voz nos cortes.
    const bocados: Intervalo[] = [];
    for (const r of voz) {
        let a = r.a;
        for (const c of pontos) {
            if (c.em > a + 0.2 && c.em < r.b - 0.2) { bocados.push({ a, b: c.em }); a = c.em; }
        }
        bocados.push({ a, b: r.b });
    }

    // 2) Juntar o mesmo orador.
    const pedacos: Pedaco[] = [];
    for (const r of bocados) {
        const nome = nomeEm((r.a + r.b) / 2);
        const ultimo = pedacos[pedacos.length - 1];
        const junta = ultimo && ultimo.nome === nome
            && r.b - ultimo.a <= MAX_PEDACO
            && !(r.a - ultimo.b > 2 && ultimo.b - ultimo.a >= 6);
        if (junta) ultimo.b = r.b;
        else pedacos.push({ a: r.a, b: r.b, nome });
    }

    // 3) Uma fala muito comprida parte-se nos pontos mais calmos.
    const final: Pedaco[] = [];
    for (const p of pedacos) {
        let a = p.a;
        while (p.b - a > MAX_PEDACO + 2) {
            const corte = pontoCalmo(db, a + MAX_PEDACO - 8, a + MAX_PEDACO);
            final.push({ a, b: corte, nome: p.nome });
            a = corte;
        }
        final.push({ a, b: p.b, nome: p.nome });
    }
    return final.filter(p => p.b - p.a >= 0.5);
}

// ─── Quem fala, pelo registo do Jitsi ────────────────────────────────────────

export class LinhaDoTempo {
    private nomes = new Map<string, string>();
    private anfitrioes = new Set<string>();
    private presencas = new Map<string, Array<{ a: number; b: number | null }>>();
    private falas: Array<{ t: number; p: string }> = [];
    private excluidos = new Set<string>();
    public readonly vazia: boolean;
    public readonly fim: number | null;

    constructor(private eventos: EventoJitsi[]) {
        const ord = [...eventos].sort((x, y) => x.em - y.em);
        let fim: number | null = null;
        for (const e of ord) {
            if (e.tipo === 'fim') { fim = e.em; continue; }
            const p = e.participante;
            if (!p) continue;
            if (e.nome && e.nome.trim()) this.nomes.set(p, e.nome.trim());
            if (e.anfitriao) this.anfitrioes.add(p);
            if (e.tipo === 'entrou') {
                const l = this.presencas.get(p) || [];
                l.push({ a: e.em, b: null });
                this.presencas.set(p, l);
            } else if (e.tipo === 'saiu') {
                const l = this.presencas.get(p);
                const aberta = l && [...l].reverse().find(x => x.b === null);
                if (aberta) aberta.b = e.em;
            } else if (e.tipo === 'fala' && !e.silencio) {
                this.falas.push({ t: e.em, p });
            }
        }
        this.vazia = this.presencas.size === 0 && this.falas.length === 0;
        this.fim = fim;
    }

    public nomeDe(p: string): string {
        return this.nomes.get(p) || 'Participante';
    }

    /**
     * Quem está a gravar o som da chamada não se ouve nele (o Jitsi não toca
     * a voz da própria pessoa). Quando é essa pessoa o orador principal, a
     * chamada está calada ou é alguém do outro lado a dizer "sim" — por isso
     * sai das contas. É quem entrou com o link de anfitrião; havendo mais do
     * que um, o que tem o nome de quem gravou, ou, se nem assim, aquele cujas
     * vezes de orador batem com a voz no microfone do anfitrião.
     */
    public definirQuemGrava(nomeDeQuemGrava: string | null, vozDoAnfitriao: Array<{ a: number; b: number }>): void {
        const candidatos = Array.from(this.anfitrioes);
        let escolhidos: string[] = candidatos;
        if (candidatos.length > 1 && nomeDeQuemGrava) {
            const alvo = normalizar(nomeDeQuemGrava);
            const pelosNomes = candidatos.filter(p => normalizar(this.nomeDe(p)) === alvo);
            if (pelosNomes.length) escolhidos = pelosNomes;
        }
        if (escolhidos.length > 1 && vozDoAnfitriao.length) {
            const tempo = new Map<string, number>();
            this.falas.forEach((f, i) => {
                if (!escolhidos.includes(f.p)) return;
                const fimF = this.falas[i + 1]?.t ?? f.t + 10000;
                let s = 0;
                for (const v of vozDoAnfitriao) s += Math.max(0, Math.min(fimF, v.b) - Math.max(f.t, v.a));
                tempo.set(f.p, (tempo.get(f.p) || 0) + s);
            });
            const melhor = Array.from(tempo.entries()).sort((x, y) => y[1] - x[1])[0];
            if (melhor && melhor[1] > 0) {
                const nome = normalizar(this.nomeDe(melhor[0]));
                escolhidos = escolhidos.filter(p => p === melhor[0] || normalizar(this.nomeDe(p)) === nome);
            }
        }
        this.excluidos = new Set(escolhidos);
    }

    private presente(p: string, t: number): boolean {
        return (this.presencas.get(p) || []).some(x => x.a <= t && (x.b === null || x.b >= t));
    }

    /** Quem fala no som da chamada à hora t (ms), ou null se não se souber. */
    public oradorRemoto(t: number): string | null {
        const remotos = Array.from(this.presencas.keys()).filter(p => !this.excluidos.has(p) && this.presente(p, t));
        if (remotos.length === 1) return this.nomeDe(remotos[0]);
        let ultimo: string | null = null;
        for (const f of this.falas) {
            if (f.t > t) break;
            if (!this.excluidos.has(f.p)) ultimo = f.p;
        }
        if (ultimo) return this.nomeDe(ultimo);
        const seguinte = this.falas.find(f => f.t > t && f.t - t < 30000 && !this.excluidos.has(f.p));
        if (seguinte) return this.nomeDe(seguinte.p);
        return null;
    }

    /** As trocas de orador no som da chamada entre `de` e `ate` (ms). */
    public trocas(de: number, ate: number): Array<{ t: number; nome: string }> {
        const momentos = new Set<number>();
        this.falas.forEach(f => { if (f.t > de && f.t < ate) momentos.add(f.t); });
        this.presencas.forEach(l => l.forEach(x => {
            if (x.a > de && x.a < ate) momentos.add(x.a);
            if (x.b !== null && x.b > de && x.b < ate) momentos.add(x.b + 1);
        }));
        const out: Array<{ t: number; nome: string }> = [];
        let atual = this.oradorRemoto(de);
        for (const t of Array.from(momentos).sort((x, y) => x - y)) {
            const nome = this.oradorRemoto(t);
            if (nome && nome !== atual) { out.push({ t, nome }); atual = nome; }
        }
        return out;
    }

    /** Quem esteve na chamada, com o papel e as horas de entrada e saída. */
    public lista(): Presenca[] {
        const porNome = new Map<string, Presenca>();
        this.presencas.forEach((l, p) => {
            const nome = this.nomeDe(p);
            const chave = this.nomes.has(p) ? normalizar(nome) : `#${p}`;
            const papel: Presenca['papel'] = this.excluidos.has(p) ? 'Anfitrião' : this.anfitrioes.has(p) ? 'Equipa' : 'Convidado';
            const entrou = Math.min(...l.map(x => x.a));
            const saiu = l.some(x => x.b === null) ? (this.fim ?? null) : Math.max(...l.map(x => x.b as number));
            const antes = porNome.get(chave);
            if (!antes) { porNome.set(chave, { nome, papel, entrou, saiu }); return; }
            antes.entrou = Math.min(antes.entrou, entrou);
            antes.saiu = antes.saiu === null || saiu === null ? (saiu ?? antes.saiu) : Math.max(antes.saiu, saiu);
            if (papel === 'Anfitrião' || (papel === 'Equipa' && antes.papel === 'Convidado')) antes.papel = papel;
        });
        return Array.from(porNome.values()).sort((x, y) => x.entrou - y.entrou);
    }
}

// ─── Transcrição ─────────────────────────────────────────────────────────────

export interface Contexto {
    empresa: string | null;
    titulo: string | null;
    nomes: string[];
}

export type Transcritor = (audio: Buffer, nomeFicheiro: string, prompt: string, palavras: string[]) => Promise<{ texto: string; confianca: number | null }>;

const esperar = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * gpt-transcribe (o modelo atual da OpenAI para gravações). Se a conta não o
 * tiver, ou recusar o pedido, passa ao seguinte da lista. A confiança é a
 * média das probabilidades das palavras (logprobs), quando o modelo as dá.
 */
export const transcreverOpenAI: Transcritor = async (audio, nomeFicheiro, prompt, palavras) => {
    const chave = process.env.OPENAI_API_KEY;
    if (!chave) throw new Error('OPENAI_API_KEY não configurada');
    const tipo = /\.wav$/i.test(nomeFicheiro) ? 'audio/wav' : /\.(mp4|m4a)$/i.test(nomeFicheiro) ? 'audio/mp4' : /\.ogg$/i.test(nomeFicheiro) ? 'audio/ogg' : 'audio/webm';
    let ultimoErro = '';
    for (const modelo of MODELOS) {
        for (let tentativa = 1; tentativa <= 3; tentativa++) {
            const fd = new FormData();
            fd.append('file', new Blob([new Uint8Array(audio)], { type: tipo }), nomeFicheiro);
            fd.append('model', modelo);
            fd.append('response_format', 'json');
            if (prompt) fd.append('prompt', prompt);
            if (modelo === 'gpt-transcribe') {
                fd.append('languages[]', 'pt');
                palavras.slice(0, 20).forEach(p => fd.append('keywords[]', p));
            } else {
                fd.append('language', 'pt');
            }
            if (modelo !== 'whisper-1') fd.append('include[]', 'logprobs');
            let r: Response;
            try {
                r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${chave}` },
                    body: fd,
                    signal: AbortSignal.timeout(120000),
                });
            } catch (e: any) {
                ultimoErro = e?.message || String(e);
                await esperar(1500 * tentativa);
                continue;
            }
            if (r.ok) {
                const j: any = await r.json();
                const lp: any[] = Array.isArray(j?.logprobs) ? j.logprobs : [];
                const confianca = lp.length ? lp.reduce((s, x) => s + (Number(x.logprob) || 0), 0) / lp.length : null;
                return { texto: String(j?.text || '').trim(), confianca };
            }
            ultimoErro = `${modelo}: ${r.status} ${(await r.text().catch(() => '')).slice(0, 200)}`;
            if (r.status === 429 || r.status >= 500) { await esperar(2000 * tentativa); continue; }
            console.warn(`[Transcrição] ${ultimoErro} — a passar ao modelo seguinte.`);
            break; // este modelo não serve para este pedido: o seguinte
        }
    }
    throw new Error(`Transcrição falhou (${ultimoErro})`);
};

function promptPara(ctx: Contexto, anterior: string): string {
    const base = [
        `Reunião de trabalho${ctx.empresa ? ` da empresa ${ctx.empresa}` : ''}${ctx.titulo ? ` sobre "${ctx.titulo}"` : ''}.`,
        'Fala-se português de Portugal ou de Angola; escreve-se com a ortografia de Portugal.',
        ctx.nomes.length ? `Participantes: ${ctx.nomes.join(', ')}.` : '',
    ].filter(Boolean).join(' ');
    const resto = anterior ? ` ${anterior.slice(-400)}` : '';
    return (base + resto).slice(0, 900);
}

const ehAlucinacao = (t: string) => ALUCINACOES.some(r => r.test(t.trim()));

/** Uma confiança média abaixo disto: o texto fica marcado como pouco claro. */
const CONFIANCA_MINIMA = -0.9;

export interface ResultadoParte {
    parte: ParteGravada;
    falas: Fala[];
    voz: Array<{ a: number; b: number }>;   // ms absolutos com voz (para o eco e para quem grava)
    duracao: number;                         // ms
}

/**
 * Transcreve uma parte. `pedacosDe` decide onde cortar e de quem é cada
 * pedaço (para o som da chamada depende do Jitsi; para um microfone é sempre
 * a mesma pessoa). Os pedaços vão por ordem, cada um com o fim do anterior
 * como contexto.
 */
export async function transcreverParte(
    parte: ParteGravada,
    buffer: Buffer,
    ctx: Contexto,
    pedacosDe: (voz: Intervalo[], db: Float32Array, duracao: number) => Pedaco[],
    transcrever: Transcritor = transcreverOpenAI,
): Promise<ResultadoParte> {
    const ext = /\.(mp4|m4a|ogg|webm|wav|mp3)$/i.exec(parte.caminho)?.[1].toLowerCase() || 'webm';
    const palavras = Array.from(new Set([...(ctx.empresa ? [ctx.empresa] : []), ...ctx.nomes])).filter(p => p.length >= 3);
    const pcm = await descodificar(buffer, ext);

    // Sem descodificação: a parte inteira, como antes.
    if (!pcm) {
        const r = await transcrever(buffer, `parte.${ext}`, promptPara(ctx, ''), palavras);
        const texto = r.texto.trim();
        const falas: Fala[] = texto && !ehAlucinacao(texto)
            ? [{ t: parte.inicio, fim: parte.inicio + 1000, nome: parte.nome, tipo: parte.tipo, texto, incerto: r.confianca !== null && r.confianca < CONFIANCA_MINIMA }]
            : [];
        return { parte, falas, voz: [], duracao: 0 };
    }

    const db = energia(pcm);
    const duracao = db.length * Q_SEG;
    const voz = detetarVoz(db);
    const pedacos = pedacosDe(voz, db, duracao);
    const falas: Fala[] = [];
    let anterior = '';
    for (const p of pedacos) {
        const r = await transcrever(wav(pcm, p.a, p.b), 'fala.wav', promptPara(ctx, anterior), palavras);
        const texto = r.texto.trim();
        if (!texto || ehAlucinacao(texto)) continue;
        anterior = texto;
        falas.push({
            t: parte.inicio + Math.round(p.a * 1000),
            fim: parte.inicio + Math.round(p.b * 1000),
            nome: p.nome,
            tipo: parte.tipo,
            texto,
            incerto: r.confianca !== null && r.confianca < CONFIANCA_MINIMA,
        });
    }
    return {
        parte,
        falas,
        voz: voz.map(v => ({ a: parte.inicio + v.a * 1000, b: parte.inicio + v.b * 1000 })),
        duracao: duracao * 1000,
    };
}

/** Várias tarefas ao mesmo tempo, mas no máximo `n` de cada vez. */
export async function emParalelo<T, R>(itens: T[], n: number, f: (x: T) => Promise<R | null>): Promise<R[]> {
    const fila = [...itens];
    const feitos: R[] = [];
    await Promise.all(Array.from({ length: Math.min(n, fila.length) }, async () => {
        while (fila.length) {
            const r = await f(fila.shift() as T);
            if (r) feitos.push(r);
        }
    }));
    return feitos;
}

/**
 * Eco: a voz de quem está do outro lado sai da coluna do anfitrião e entra no
 * microfone dele. Uma fala do microfone parecida com uma da chamada à mesma
 * hora sai.
 */
export function tirarEco(falas: Fala[]): Fala[] {
    const daSala = falas.filter(f => f.tipo === 'sala');
    if (!daSala.length) return falas;
    const palavras = (t: string) => new Set(normalizar(t).match(/[a-z0-9]{3,}/g) || []);
    const parecido = (a: string, b: string) => {
        const A = palavras(a), B = palavras(b);
        if (!A.size || !B.size) return false;
        let comuns = 0;
        A.forEach(p => { if (B.has(p)) comuns++; });
        return comuns / Math.min(A.size, B.size) >= 0.6;
    };
    return falas.filter(f => f.tipo !== 'host' || !daSala.some(x => Math.abs(x.t - f.t) < 10000 && parecido(x.texto, f.texto)));
}

/** A mesma pessoa a falar seguido (pausa curta) fica num só parágrafo. */
export function juntarSeguidas(falas: Fala[]): Fala[] {
    const ord = [...falas].sort((a, b) => a.t - b.t);
    const out: Fala[] = [];
    for (const f of ord) {
        const u = out[out.length - 1];
        if (u && u.nome === f.nome && f.t - u.fim < 3000 && (u.texto.length + f.texto.length) < 1200) {
            u.texto = `${u.texto} ${f.texto}`;
            u.fim = Math.max(u.fim, f.fim);
            u.incerto = u.incerto || f.incerto;
        } else {
            out.push({ ...f });
        }
    }
    return out;
}

/** A hora de uma fala no fuso da empresa, para a transcrição: 10:02:13. */
export function horaNoFuso(t: number, fuso: string): string {
    return new Date(t).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: fuso });
}
