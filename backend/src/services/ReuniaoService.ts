import { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import fs from 'fs';
import { JitsiService } from './JitsiService';
import { AIGatewayService } from './AIGatewayService';
import { fusoDaEmpresa } from './FusoHorarioService';
import {
    agrupar, Contexto, emParalelo, EventoJitsi, Fala, horaNoFuso, Intervalo, juntarSeguidas, LinhaDoTempo, ondeCortar,
    Pedaco, ParteGravada, Presenca, ResultadoParte, tirarEco, TipoParte, transcreverParte, Transcritor,
} from './TranscricaoReuniaoService';

export interface TranscricaoReuniao {
    texto: string;
    falas: Fala[];
    presencas: Presenca[];
    inicio: number;
    fim: number;
    fuso: string;
}

interface CriarReuniaoInput {
    empresa_id?: string | number | null;
    titulo: string;
    data_hora: string;
    emails_convidados?: string;
}

export class ReuniaoService {
    /**
     * Cria o registo de uma reunião com sala no nosso Jitsi (ver JitsiService).
     * Ponto único de criação usado tanto pela rota REST (reunioesController) quanto
     * pela tool de IA (AIToolsService), para evitar que a fórmula de roomName/link
     * divirja entre os dois lugares.
     */
    public static async criarReuniaoRegistro(dados: CriarReuniaoInput, supabaseClient: SupabaseClient) {
        const nomeInterno = `businessos-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
        const { roomName, url } = JitsiService.criarSala(nomeInterno);

        const { data: info, error } = await supabaseClient.from('reunioes').insert({
            empresa_id: dados.empresa_id || null,
            titulo: dados.titulo,
            data_hora: dados.data_hora,
            link_jitsi: url,
            jitsi_room_name: roomName,
            emails_convidados: dados.emails_convidados || '',
            estado: 'Agendada'
        }).select('id').single();

        if (error) throw error;

        return { id: info.id as string, roomName, linkJitsi: url };
    }

    /**
     * A transcrição da reunião, com o nome de quem disse cada coisa e a hora —
     * ver TranscricaoReuniaoService para o como.
     *
     * - "sala" é o som da CHAMADA, gravado pelo anfitrião: tem as vozes de
     *   quem está do outro lado, e o nosso Jitsi diz quem falava a cada
     *   momento. Nos minutos em que existe, o microfone dos convidados fica de
     *   fora — seriam as mesmas falas, duas vezes.
     * - Faz-se sempre com TODAS as partes: se o processamento falhar a meio e
     *   se carregar outra vez em "Terminar", a ata sai inteira.
     *
     * Devolve null se não houver nenhuma parte com fala — quem chama cai para
     * os fragmentos de voz do browser.
     */
    public static async gerarAtaAPartirDeGravacoes(reuniaoId: string, _supabaseClient: SupabaseClient, deps: { transcrever?: Transcritor; ler?: (caminho: string) => Promise<Buffer | null>; eventos?: EventoJitsi[] } = {}): Promise<TranscricaoReuniao | null> {
        // O cliente de serviço: quem chama já confirmou que a reunião é da empresa.
        const { supabase: admin } = require('../lib/supabaseClient');
        const { data: gravacoes } = await admin
            .from('reunioes_gravacoes')
            .select('id, participante_nome, participante_tipo, ficheiro_path, criado_em')
            .eq('reuniao_id', reuniaoId);
        if (!gravacoes || gravacoes.length === 0) return null;

        const { data: reuniao } = await admin.from('reunioes').select('empresa_id, titulo, jitsi_room_name').eq('id', reuniaoId).maybeSingle();
        const fuso = await fusoDaEmpresa(reuniao?.empresa_id);
        const empresa = await ReuniaoService.nomeDaEmpresa(reuniao?.empresa_id);
        const lerEventos = async () => deps.eventos || await ReuniaoService.eventosJitsi(reuniaoId, reuniao?.jitsi_room_name);
        let linha = new LinhaDoTempo(await lerEventos());

        const ler = deps.ler || (async (caminho: string) => {
            if (String(caminho).startsWith('storage:')) {
                const { MediaUploadService } = require('./MediaUploadService');
                return MediaUploadService.descarregarDocumento(String(caminho).slice('storage:'.length));
            }
            return fs.existsSync(caminho) ? fs.readFileSync(caminho) : null;
        });

        const PARTE_MS = 4 * 60 * 1000;
        const partes: ParteGravada[] = gravacoes.map((g: any) => {
            const m = /_(\d{13})_(?:host|convidado|sala)\.[a-z0-9]+$/.exec(String(g.ficheiro_path));
            return {
                id: g.id,
                tipo: (['host', 'convidado', 'sala'].includes(g.participante_tipo) ? g.participante_tipo : 'convidado') as TipoParte,
                nome: String(g.participante_nome || 'Participante').trim() || 'Participante',
                inicio: m ? Number(m[1]) : new Date(g.criado_em).getTime() - PARTE_MS,
                caminho: String(g.ficheiro_path),
            };
        });

        // Sem registo do Jitsi: o som da chamada fica com o nome do convidado,
        // se só houver um, ou "Participantes da chamada".
        const nomesConvidados = Array.from(new Set(partes.filter(p => p.tipo === 'convidado').map(p => p.nome)));
        const nomeDaSala = nomesConvidados.length === 1 ? nomesConvidados[0] : 'Participantes da chamada';
        const quemGrava = partes.find(p => p.tipo === 'host' || p.tipo === 'sala')?.nome || null;

        const nomes = Array.from(new Set([
            ...partes.filter(p => p.tipo !== 'sala').map(p => p.nome),
            ...linha.lista().map(p => p.nome),
        ])).filter(n => n && n !== 'Participante').slice(0, 15);
        const ctx: Contexto = { empresa, titulo: reuniao?.titulo || null, nomes };

        type Cortador = (voz: Intervalo[], db: Float32Array, duracao: number) => Pedaco[];
        const tratar = (cortador: (p: ParteGravada) => Cortador) => async (p: ParteGravada): Promise<ResultadoParte | null> => {
            try {
                const buffer = await ler(p.caminho);
                if (!buffer || !buffer.length) return null;
                const r = await transcreverParte(p, buffer, ctx, cortador(p), deps.transcrever);
                await admin.from('reunioes_gravacoes').update({ transcrito: true }).eq('id', p.id);
                return r;
            } catch (e: any) {
                console.error(`[ReuniaoService] Falha ao transcrever a parte ${p.id}:`, e?.message || e);
                return null;
            }
        };
        const doMicrofone = (p: ParteGravada): Cortador => (voz, db) => agrupar(voz, [], p.nome, db);
        const daChamada = (p: ParteGravada): Cortador => (voz, db, duracao) => {
            if (linha.vazia) return agrupar(voz, [], nomeDaSala, db);
            const cortes = linha.trocas(p.inicio, p.inicio + duracao * 1000)
                .map(t => ({ em: ondeCortar((t.t - p.inicio) / 1000, voz, db, duracao), nome: t.nome }));
            return agrupar(voz, cortes, linha.oradorRemoto(p.inicio) || nomeDaSala, db);
        };

        // 1) O microfone do anfitrião — a voz dele também diz quem, no Jitsi, é ele.
        const doAnfitriao = await emParalelo(partes.filter(p => p.tipo === 'host'), 8, tratar(doMicrofone));
        // Lido outra vez: as últimas saídas chegam do Jitsi quando a sala fecha.
        linha = new LinhaDoTempo(await lerEventos());
        linha.definirQuemGrava(quemGrava, doAnfitriao.flatMap(r => r.voz));

        // 2) O som da chamada, cortado por quem falava.
        const daSala = await emParalelo(partes.filter(p => p.tipo === 'sala'), 8, tratar(daChamada));

        // 3) O microfone dos convidados, só para o que a chamada não apanhou.
        const cobertura = daSala.map(r => [r.parte.inicio - 3000, r.parte.inicio + (r.duracao || PARTE_MS) + 3000]);
        const coberto = (t: number) => cobertura.some(([a, b]) => t >= a && t <= b);
        const convidados = partes.filter(p => p.tipo === 'convidado' && !(coberto(p.inicio) && coberto(p.inicio + PARTE_MS)));
        const dosConvidados = (await emParalelo(convidados, 8, tratar(doMicrofone)))
            .map(r => ({ ...r, falas: r.falas.filter(f => !coberto(f.t)) }));

        const todas = [...doAnfitriao, ...daSala, ...dosConvidados];
        const falas = juntarSeguidas(tirarEco(todas.flatMap(r => r.falas)));
        if (falas.length === 0) return null;

        const texto = falas.map(f => `[${horaNoFuso(f.t, fuso)}] [${f.nome}]: ${f.texto}${f.incerto ? ' (?)' : ''}`).join('\n');

        // Quem esteve: pelo Jitsi; sem ele, pelas gravações (sem hora de saída).
        let presencas = linha.lista();
        if (!presencas.length) {
            const vistos = new Set<string>();
            presencas = partes
                .filter(p => p.tipo !== 'sala')
                .sort((a, b) => a.inicio - b.inicio)
                .filter(p => !vistos.has(p.nome) && !!vistos.add(p.nome))
                .map(p => ({ nome: p.nome, papel: (p.tipo === 'host' ? 'Anfitrião' : 'Convidado') as Presenca['papel'], entrou: p.inicio, saiu: null }));
        }

        // A hora de início e de fim: pelo Jitsi, se ele as tiver; senão, pelas gravações.
        const inicio = Math.min(...todas.map(r => r.parte.inicio), ...linha.lista().map(p => p.entrou));
        const saidas = linha.lista().map(p => p.saiu).filter((x): x is number => x !== null);
        const fim = saidas.length ? Math.max(...saidas) : Math.max(...todas.map(r => r.parte.inicio + (r.duracao || PARTE_MS)));

        return { texto, falas, presencas, inicio, fim, fuso };
    }

    /** O nome da empresa, como aparece nos documentos dela. */
    public static async nomeDaEmpresa(empresaId: string | null | undefined): Promise<string | null> {
        if (!empresaId) return null;
        const { supabase: admin } = require('../lib/supabaseClient');
        const { data: c } = await admin.from('configuracoes_sistema').select('valor').eq('empresa_id', empresaId).eq('chave', 'COMPANY_NAME').limit(1);
        const nome = String(c?.[0]?.valor || '').trim();
        if (nome) return nome;
        const { data: e } = await admin.from('empresas').select('nome').eq('id', empresaId).maybeSingle();
        return String(e?.nome || '').trim() || null;
    }

    /** O que o nosso Jitsi registou nesta sala (quem entrou, saiu e falou). */
    public static async eventosJitsi(reuniaoId: string, sala: string | null | undefined): Promise<EventoJitsi[]> {
        const { supabase: admin } = require('../lib/supabaseClient');
        const out: EventoJitsi[] = [];
        try {
            for (let de = 0; de < 50000; de += 1000) {
                let q = admin.from('reunioes_eventos_jitsi').select('em, tipo, participante, nome, anfitriao, silencio').order('em', { ascending: true }).range(de, de + 999);
                q = sala ? q.eq('sala', String(sala).toLowerCase()) : q.eq('reuniao_id', reuniaoId);
                const { data, error } = await q;
                if (error) throw error;
                (data || []).forEach((e: any) => out.push({ em: new Date(e.em).getTime(), tipo: e.tipo, participante: e.participante, nome: e.nome, anfitriao: !!e.anfitriao, silencio: !!e.silencio }));
                if (!data || data.length < 1000) break;
            }
        } catch (e: any) {
            console.error('[ReuniaoService] Sem o registo do Jitsi:', e?.message || e);
        }
        return out;
    }

    /**
     * Chamada a OpenAI que transforma uma transcrição (bruta) em resumo executivo +
     * pontos altos/baixos + recomendações + tarefas, e grava tudo em `reunioes`/
     * `reunioes_tarefas`. Agnóstica de onde veio a transcrição (gravações reais via
     * Whisper, ou o fallback de fragmentos de voz do browser) — chamada tanto pelo
     * botão manual "Terminar Reunião" quanto por qualquer futuro gatilho automático.
     */
    public static async gerarResumoIA(transcricao: string, reuniaoId: string, supabaseClient: SupabaseClient): Promise<{
        resumo: string;
        pontos_altos: string[];
        pontos_baixos: string[];
        recomendacoes: string[];
        tarefas: Array<{ descricao: string; responsavel?: string; prazo?: string }>;
    }> {
        // A empresa (as tarefas têm de a levar, senão a base de dados recusa-as)
        // e o dia da reunião (para "amanhã" ou "sexta-feira" virarem uma data).
        const { data: reuniao } = await supabaseClient.from('reunioes').select('empresa_id, data_hora').eq('id', reuniaoId).maybeSingle();
        const diaReuniao = new Date(reuniao?.data_hora || Date.now()).toLocaleDateString('pt-PT', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Africa/Luanda' });

        const systemPrompt = `
Você é o Agente IA de Reuniões do BusinessOS.
Recebeu a transcrição de uma reunião em vídeo.
Cada linha tem a hora e, entre parênteses retos, o nome de quem falou. "[Participantes da chamada]" são as outras pessoas na chamada (pode ser mais do que uma). "(?)" no fim de uma fala marca um trecho que se ouviu mal: não tire dele conclusões firmes.
A sua tarefa é:
A reunião foi em ${diaReuniao}.
1. Fazer um resumo executivo bem estruturado: 2 a 4 parágrafos curtos, em texto simples (sem markdown, sem asteriscos, sem títulos), separados por uma linha em branco.
2. Identificar os "pontos_altos": os pontos relevantes da reunião (os factos, números e conclusões mais importantes que se disseram).
3. Identificar os "pontos_baixos" (desafios, problemas, alertas).
4. Extrair as "recomendacoes" ou sugestões que foram explicitamente mencionadas ou debatidas pelas pessoas durante a reunião (não invente conselhos, reporte apenas o que foi aconselhado na reunião).
5. Extrair TODAS as tarefas combinadas na conversa — quem ficou de fazer o quê, e até quando:
   - "descricao": começa por um verbo e diz o que há a fazer (ex: "Enviar a proposta revista ao cliente").
   - "responsavel": o nome da pessoa que ficou com a tarefa, se foi dito; se não, 'Não definido'. Nunca "Participantes da chamada".
   - "prazo": em DD/MM/AAAA sempre que der para calcular a partir do dia da reunião ("amanhã", "sexta-feira", "até ao fim do mês"); se ninguém falou de prazo, 'Sem prazo'.

Responda EXATAMENTE neste formato JSON:
{
  "resumo": "Resumo executivo...",
  "pontos_altos": ["Ponto 1", "Ponto 2"],
  "pontos_baixos": ["Ponto 1"],
  "recomendacoes": ["Rec 1", "Rec 2"],
  "tarefas": [
    { "descricao": "Fazer X", "responsavel": "João", "prazo": "Amanhã" }
  ]
}
`;

        const response = await AIGatewayService.chamarComFallback({
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: `Transcrição da reunião:\n\n${transcricao}` }
            ],
            response_format: { type: "json_object" }
        });

        const outputMsg = response.choices[0].message?.content;
        if (!outputMsg) throw new Error("A IA não retornou um resumo válido.");

        const jsonOut = JSON.parse(outputMsg);

        await supabaseClient.from('reunioes').update({
            resumo_ia: jsonOut.resumo,
            pontos_altos: JSON.stringify(jsonOut.pontos_altos || []),
            pontos_baixos: JSON.stringify(jsonOut.pontos_baixos || []),
            recomendacoes: JSON.stringify(jsonOut.recomendacoes || [])
        }).eq('id', reuniaoId);

        const tarefasArr: any[] = (Array.isArray(jsonOut.tarefas) ? jsonOut.tarefas : []).filter((t: any) => t && String(t.descricao || '').trim());
        let tarefasGravadas: any[] = tarefasArr;
        if (tarefasArr.length) {
            // Com a empresa: sem ela a base de dados recusava-as (só passavam
            // para o superadmin), e as tarefas ditas na reunião desapareciam.
            // Devolve-as já gravadas, com o id — o ecrã precisa dele para editar.
            const { data, error } = await supabaseClient.from('reunioes_tarefas').insert(tarefasArr.map(t => ({
                empresa_id: reuniao?.empresa_id || null,
                reuniao_id: reuniaoId,
                descricao: String(t.descricao).trim(),
                responsavel: String(t.responsavel || '').trim() || 'Não definido',
                prazo: String(t.prazo || '').trim() || 'Sem prazo',
            }))).select('*');
            if (error) console.error('[ReuniaoService] Tarefas da reunião não gravadas:', error.message);
            else if (data) tarefasGravadas = data;
        }

        return {
            resumo: jsonOut.resumo,
            pontos_altos: jsonOut.pontos_altos || [],
            pontos_baixos: jsonOut.pontos_baixos || [],
            recomendacoes: jsonOut.recomendacoes || [],
            tarefas: tarefasGravadas
        };
    }
}
