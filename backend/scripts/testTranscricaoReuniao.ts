/**
 * Testes da transcrição de reuniões: onde há voz, onde cortar quando o orador
 * muda, quem fala no som da chamada (pelo registo do Jitsi), presenças, eco.
 * Funções puras, com áudio sintético e pessoas fictícias — sem ffmpeg, sem
 * chamadas à OpenAI nem à base de dados.
 *
 * Uso: npx ts-node scripts/testTranscricaoReuniao.ts   (a partir de backend/)
 */
import {
    agrupar, detetarVoz, energia, EventoJitsi, Fala, juntarSeguidas, LinhaDoTempo, ondeCortar, tirarEco, wav, horaNoFuso,
} from '../src/services/TranscricaoReuniaoService';
import { dataNoFuso, deduzirFuso } from '../src/services/FusoHorarioService';

let passed = 0, failed = 0;
function test(nome: string, fn: () => void) {
    try { fn(); console.log(`  ✓ ${nome}`); passed++; }
    catch (e: any) { console.log(`  ✗ ${nome} — ${e.message}`); failed++; }
}
function assert(cond: boolean, msg: string) { if (!cond) throw new Error(msg); }
const perto = (a: number, b: number, tol = 0.1) => Math.abs(a - b) <= tol;

// Áudio sintético a 16 kHz: [segundos, dB] — "voz" é um tom a -20 dB, o
// silêncio é ruído baixinho a -70 dB.
function sintetizar(trocos: Array<[number, number]>): Int16Array {
    const total = trocos.reduce((s, [d]) => s + d, 0);
    const pcm = new Int16Array(Math.round(total * 16000));
    let i = 0;
    for (const [d, dbv] of trocos) {
        const amp = 32768 * Math.pow(10, dbv / 20) * Math.SQRT2;
        const n = Math.round(d * 16000);
        for (let k = 0; k < n; k++, i++) {
            pcm[i] = dbv > -60 ? Math.round(amp * Math.sin(2 * Math.PI * 220 * k / 16000)) : Math.round((Math.random() - 0.5) * 2 * amp);
        }
    }
    return pcm;
}

const SIL = -70, VOZ = -20;

console.log('=== Transcrição de reuniões ===\n');

console.log('Onde há voz');
const pcm = sintetizar([[1, SIL], [2, VOZ], [0.2, SIL], [1, VOZ], [1, SIL], [3, VOZ], [1, SIL]]);
const db = energia(pcm);
const voz = detetarVoz(db);
test('pausa curta (0,2 s) não parte a fala', () => {
    assert(voz.length === 2, `esperava 2 regiões, deu ${voz.length}: ${JSON.stringify(voz)}`);
});
test('as regiões começam e acabam onde está a voz (com margem de 0,15 s)', () => {
    assert(perto(voz[0].a, 0.85) && perto(voz[0].b, 4.35), JSON.stringify(voz[0]));
    assert(perto(voz[1].a, 5.05) && perto(voz[1].b, 8.35), JSON.stringify(voz[1]));
});
test('um toque de 0,1 s não conta como voz', () => {
    const v = detetarVoz(energia(sintetizar([[1, SIL], [0.1, VOZ], [1, SIL], [1, VOZ], [1, SIL]])));
    assert(v.length === 1 && perto(v[0].a, 2.1 - 0.15), JSON.stringify(v));
});
test('gravação toda em silêncio: nenhuma fala', () => {
    assert(detetarVoz(energia(sintetizar([[5, SIL]]))).length === 0, 'devia ser vazio');
});
test('WAV com cabeçalho certo e o tamanho do bocado pedido', () => {
    const w = wav(pcm, 1, 2);
    assert(w.toString('ascii', 0, 4) === 'RIFF' && w.toString('ascii', 8, 12) === 'WAVE', 'cabeçalho');
    assert(w.length === 44 + 16000 * 2, `tamanho ${w.length}`);
});

console.log('\nOnde cortar quando o orador muda');
test('o Jitsi deu pela troca 0,7 s depois: corta no silêncio antes da nova fala', () => {
    const c = ondeCortar(5.9, voz, db, 9.2);
    assert(c >= 4.35 && c <= 5.05, `cortou em ${c}`);
});
test('sem silêncio por perto (falaram por cima): corta no ponto mais calmo, sem sair do intervalo', () => {
    const p2 = sintetizar([[1, SIL], [3, VOZ], [0.1, -45], [3, VOZ], [1, SIL]]);
    const d2 = energia(p2);
    const c = ondeCortar(4.6, detetarVoz(d2), d2, 8.1);
    assert(c >= 3.9 && c <= 4.2, `cortou em ${c}`);
});

console.log('\nQuem fala no som da chamada');
const T0 = Date.UTC(2027, 0, 12, 9, 0, 0);
const ev = (s: number, tipo: string, participante: string | null, nome: string | null, anfitriao = false, silencio = false): EventoJitsi =>
    ({ em: T0 + s * 1000, tipo, participante, nome, anfitriao, silencio });
const eventos: EventoJitsi[] = [
    ev(0, 'entrou', 'h1', 'Ana Domingos', true),
    ev(2, 'entrou', 'g1', 'Rui Teixeira'),
    ev(3, 'entrou', 'g2', null),
    ev(4, 'nome', 'g2', 'Marta Faria'),
    ev(10, 'fala', 'g1', 'Rui Teixeira'),
    ev(20, 'fala', 'h1', 'Ana Domingos', true),
    ev(30, 'fala', 'g2', 'Marta Faria'),
    ev(40, 'fala', 'g2', 'Marta Faria', false, true),
    ev(50, 'fala', 'g1', 'Rui Teixeira'),
    ev(70, 'saiu', 'g2', 'Marta Faria'),
    ev(90, 'saiu', 'g1', 'Rui Teixeira'),
    ev(95, 'saiu', 'h1', 'Ana Domingos', true),
    ev(96, 'fim', null, null),
];
const linha = new LinhaDoTempo(eventos);
linha.definirQuemGrava('Ana Domingos', []);
test('enquanto a anfitriã é a oradora, a chamada continua com quem falou antes do outro lado', () => {
    assert(linha.oradorRemoto(T0 + 25000) === 'Rui Teixeira', String(linha.oradorRemoto(T0 + 25000)));
});
test('troca para a Marta aos 30 s (nome escrito depois de entrar)', () => {
    assert(linha.oradorRemoto(T0 + 31000) === 'Marta Faria', String(linha.oradorRemoto(T0 + 31000)));
});
test('"orador em silêncio" não muda o orador', () => {
    assert(linha.oradorRemoto(T0 + 45000) === 'Marta Faria', String(linha.oradorRemoto(T0 + 45000)));
});
test('só um do outro lado na chamada: é sempre ele', () => {
    assert(linha.oradorRemoto(T0 + 80000) === 'Rui Teixeira', String(linha.oradorRemoto(T0 + 80000)));
});
test('antes de alguém falar, fica quem fala a seguir', () => {
    assert(linha.oradorRemoto(T0 + 5000) === 'Rui Teixeira', String(linha.oradorRemoto(T0 + 5000)));
});
test('as trocas de orador entre 0 e 60 s', () => {
    const t = linha.trocas(T0 + 5000, T0 + 60000).map(x => `${(x.t - T0) / 1000}:${x.nome}`);
    assert(JSON.stringify(t) === JSON.stringify(['30:Marta Faria', '50:Rui Teixeira']), JSON.stringify(t));
});
test('presenças com papel, entrada e saída', () => {
    const p = linha.lista();
    assert(p.length === 3, `esperava 3, deu ${p.length}`);
    assert(p[0].nome === 'Ana Domingos' && p[0].papel === 'Anfitrião' && p[0].saiu === T0 + 95000, JSON.stringify(p[0]));
    assert(p[2].nome === 'Marta Faria' && p[2].papel === 'Convidado' && p[2].entrou === T0 + 3000 && p[2].saiu === T0 + 70000, JSON.stringify(p[2]));
});
test('dois colegas com link de anfitrião: só sai das contas quem grava (pelo nome)', () => {
    const l2 = new LinhaDoTempo([
        ev(0, 'entrou', 'h1', 'Ana Domingos', true),
        ev(1, 'entrou', 'h2', 'Paulo Reis', true),
        ev(2, 'entrou', 'g1', 'Rui Teixeira'),
        ev(10, 'fala', 'h2', 'Paulo Reis', true),
        ev(20, 'fala', 'g1', 'Rui Teixeira'),
    ]);
    l2.definirQuemGrava('Ana Domingos', []);
    assert(l2.oradorRemoto(T0 + 15000) === 'Paulo Reis', String(l2.oradorRemoto(T0 + 15000)));
    const papeis = l2.lista().map(p => `${p.nome}:${p.papel}`);
    assert(papeis.includes('Paulo Reis:Equipa') && papeis.includes('Ana Domingos:Anfitrião'), JSON.stringify(papeis));
});
test('dois com link de anfitrião e nomes que não batem: decide a voz no microfone', () => {
    const l3 = new LinhaDoTempo([
        ev(0, 'entrou', 'h1', 'Ana', true),
        ev(1, 'entrou', 'h2', 'Paulo', true),
        ev(2, 'entrou', 'g1', 'Rui'),
        ev(10, 'fala', 'h1', 'Ana', true),
        ev(20, 'fala', 'h2', 'Paulo', true),
        ev(30, 'fala', 'g1', 'Rui'),
    ]);
    l3.definirQuemGrava('Ana Domingos (BusinessOS)', [{ a: T0 + 11000, b: T0 + 19000 }]);
    assert(l3.oradorRemoto(T0 + 25000) === 'Paulo', String(l3.oradorRemoto(T0 + 25000)));
});
test('reunião sem registo do Jitsi', () => {
    const l4 = new LinhaDoTempo([]);
    assert(l4.vazia && l4.oradorRemoto(T0) === null && l4.lista().length === 0, 'devia estar vazia');
});

console.log('\nPedaços para transcrever');
test('a voz parte-se no corte e cada lado fica com o seu nome', () => {
    const p = agrupar([{ a: 1, b: 9 }], [{ em: 5, nome: 'Marta Faria' }], 'Rui Teixeira', new Float32Array(500).fill(-20));
    assert(p.length === 2 && p[0].nome === 'Rui Teixeira' && p[1].nome === 'Marta Faria' && p[1].a === 5, JSON.stringify(p));
});
test('o mesmo orador fica junto; pausa longa depois de já ter falado parte', () => {
    const p = agrupar([{ a: 0, b: 7 }, { a: 7.5, b: 9 }, { a: 12, b: 14 }], [], 'Rui', new Float32Array(1000).fill(-20));
    assert(p.length === 2 && p[0].b === 9 && p[1].a === 12, JSON.stringify(p));
});
test('fala de 70 s seguidos parte-se em pedaços de ~28 s', () => {
    const d = new Float32Array(4000).fill(-20);
    const p = agrupar([{ a: 0, b: 70 }], [], 'Rui', d);
    assert(p.length === 3 && p.every(x => x.b - x.a <= 30), JSON.stringify(p));
    assert(p[0].a === 0 && p[2].b === 70 && p[0].b === p[1].a, 'sem buracos');
});

console.log('\nEco e parágrafos');
const f = (s: number, nome: string, tipo: any, texto: string): Fala => ({ t: T0 + s * 1000, fim: T0 + s * 1000 + 2000, nome, tipo, texto, incerto: false });
test('fala da chamada que entrou no microfone da anfitriã sai', () => {
    const r = tirarEco([f(10, 'Rui Teixeira', 'sala', 'Envio a proposta revista até sexta-feira'), f(11, 'Ana Domingos', 'host', 'envio a proposta revista até sexta feira')]);
    assert(r.length === 1 && r[0].tipo === 'sala', JSON.stringify(r));
});
test('a mesma pessoa a falar seguido fica num parágrafo; outra pessoa não', () => {
    const r = juntarSeguidas([f(0, 'Rui', 'sala', 'Bom dia.'), f(3, 'Rui', 'sala', 'Vamos começar.'), f(6, 'Ana', 'host', 'Bom dia, Rui.')]);
    assert(r.length === 2 && r[0].texto === 'Bom dia. Vamos começar.', JSON.stringify(r));
});

console.log('\nFuso horário');
test('dedução pelo telefone e pela morada', () => {
    assert(deduzirFuso('+351 912 345 678', '') === 'Europe/Lisbon', 'PT');
    assert(deduzirFuso('', 'Rua Direita, Luanda') === 'Africa/Luanda', 'AO');
    assert(deduzirFuso('', '') === 'Africa/Luanda', 'omissão');
});
test('hora e data no fuso da empresa', () => {
    const t = Date.UTC(2027, 0, 12, 23, 30, 0);
    assert(horaNoFuso(t, 'Europe/Lisbon') === '23:30:00', horaNoFuso(t, 'Europe/Lisbon'));
    assert(horaNoFuso(t, 'Africa/Luanda') === '00:30:00', horaNoFuso(t, 'Africa/Luanda'));
    assert(dataNoFuso(t, 'Africa/Luanda') === '2027-01-13' && dataNoFuso(t, 'Europe/Lisbon') === '2027-01-12', 'data');
});

console.log(`\n${passed} passaram, ${failed} falharam`);
process.exit(failed ? 1 : 0);
