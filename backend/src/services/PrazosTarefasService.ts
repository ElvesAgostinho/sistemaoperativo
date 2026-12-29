/**
 * Os prazos e os responsáveis das tarefas de uma ata, decididos pelo sistema
 * e não pela IA.
 *
 * A IA ouve a frase ("até sexta-feira", "daqui a quinze dias") e propõe uma
 * data; aqui a data calcula-se a partir do dia da reunião, no fuso da
 * empresa. Quando a frase é clara, a conta do sistema é a que vale; quando é
 * vaga ("na próxima semana"), fica uma data provável marcada "a confirmar".
 *
 * O responsável tem de ser uma pessoa da reunião ou da empresa: "o Rui"
 * passa a "Rui Teixeira" se só houver um Rui; havendo dois, fica como foi
 * dito e marcado "a confirmar".
 */

export interface Prazo { data: string; exata: boolean }   // data em AAAA-MM-DD

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const NUMEROS: Record<string, number> = {
    um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
    onze: 11, doze: 12, treze: 13, catorze: 14, quinze: 15, vinte: 20, trinta: 30,
};

const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();

// As contas fazem-se em dias de calendário (UTC ao meio-dia), sem horas nem fusos pelo meio.
const deISO = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d, 12)); };
const paraISO = (d: Date) => d.toISOString().slice(0, 10);
const somarDias = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const ultimoDiaDoMes = (a: number, m: number) => new Date(Date.UTC(a, m + 1, 0, 12));
const numero = (s: string): number | null => (/^\d+$/.test(s) ? Number(s) : NUMEROS[s] ?? null);

function somarDiasUteis(d: Date, n: number): Date {
    let r = d;
    while (n > 0) {
        r = somarDias(r, 1);
        const dia = r.getUTCDay();
        if (dia !== 0 && dia !== 6) n--;
    }
    return r;
}

function somarMeses(d: Date, n: number): Date {
    const a = d.getUTCFullYear(), m = d.getUTCMonth() + n;
    const ultimo = ultimoDiaDoMes(a, m).getUTCDate();
    return new Date(Date.UTC(a, m, Math.min(d.getUTCDate(), ultimo), 12));
}

/** A data válida a/m/d, ou null (31 de fevereiro não existe). */
function dataSe(a: number, m: number, d: number): Date | null {
    const r = new Date(Date.UTC(a, m - 1, d, 12));
    return r.getUTCMonth() === m - 1 && r.getUTCDate() === d ? r : null;
}

/**
 * A data de um prazo dito na reunião, a partir do dia da reunião
 * (AAAA-MM-DD, no fuso da empresa). null se a frase não disser uma data.
 */
export function resolverPrazo(expressao: string | null | undefined, diaReuniao: string): Prazo | null {
    if (!expressao || !/^\d{4}-\d{2}-\d{2}$/.test(diaReuniao)) return null;
    const e = normalizar(expressao);
    const hoje = deISO(diaReuniao);
    const ano = hoje.getUTCFullYear();
    const exata = (d: Date) => ({ data: paraISO(d), exata: true });
    const provavel = (d: Date) => ({ data: paraISO(d), exata: false });
    const NUM = '(\\d+|' + Object.keys(NUMEROS).join('|') + ')';

    if (/proxima reuniao/.test(e)) return null;
    if (/depois de amanha/.test(e)) return exata(somarDias(hoje, 2));
    if (/\bamanha\b/.test(e)) return exata(somarDias(hoje, 1));
    if (/\bhoje\b|(fim|final) do dia/.test(e)) return exata(hoje);

    let m = new RegExp(`${NUM} dias? uteis`).exec(e);
    if (m && numero(m[1])) return exata(somarDiasUteis(hoje, numero(m[1]) as number));

    m = new RegExp(`(?:daqui a|dentro de|em|no prazo de|ate) ${NUM} (dias?|semanas?|mes(?:es)?|horas?)`).exec(e)
        || new RegExp(`^${NUM} (dias?|semanas?|mes(?:es)?|horas?)$`).exec(e);
    if (m && numero(m[1])) {
        const n = numero(m[1]) as number;
        if (m[2].startsWith('dia')) return exata(somarDias(hoje, n));
        if (m[2].startsWith('semana')) return exata(somarDias(hoje, 7 * n));
        if (m[2].startsWith('hora')) return exata(somarDias(hoje, Math.ceil(n / 24)));
        return exata(somarMeses(hoje, n));
    }
    if (/(daqui a|dentro de) (uma )?semana\b/.test(e)) return exata(somarDias(hoje, 7));
    if (/(daqui a|dentro de) (um )?mes\b/.test(e)) return exata(somarMeses(hoje, 1));

    // 15/03, 15-03-2027, 15.3.27
    m = /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/.exec(e);
    if (m) {
        const a = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : ano;
        let d = dataSe(a, Number(m[2]), Number(m[1]));
        if (d && !m[3] && d < hoje) d = dataSe(a + 1, Number(m[2]), Number(m[1]));
        if (d) return exata(d);
    }

    // 15 de março (de 2027)
    m = new RegExp(`\\b(\\d{1,2}) de (${MESES.join('|')})(?: de (\\d{4}))?`).exec(e);
    if (m) {
        const mes = MESES.indexOf(m[2]) + 1;
        const a = m[3] ? Number(m[3]) : ano;
        let d = dataSe(a, mes, Number(m[1]));
        if (d && !m[3] && d < hoje) d = dataSe(a + 1, mes, Number(m[1]));
        if (d) return exata(d);
    }

    // dia 15
    m = /\bdia (\d{1,2})\b/.exec(e);
    if (m) {
        const dia = Number(m[1]);
        let d = dataSe(ano, hoje.getUTCMonth() + 1, dia);
        if (!d || d < hoje) {
            const seguinte = somarMeses(new Date(Date.UTC(ano, hoje.getUTCMonth(), 1, 12)), 1);
            d = dataSe(seguinte.getUTCFullYear(), seguinte.getUTCMonth() + 1, dia);
        }
        if (d) return exata(d);
    }

    // Dias da semana: "até sexta-feira" é a próxima sexta (a desta semana, se
    // ainda não passou); "sexta da próxima semana" é a da semana seguinte.
    m = new RegExp(`\\b(${DIAS.join('|')})(?:-feira| feira)?\\b`).exec(e);
    if (m && !/fim de semana/.test(e)) {
        const alvo = DIAS.indexOf(m[1]);
        const hojeDia = hoje.getUTCDay();
        if (/(proxima semana|semana que vem|semana seguinte)/.test(e)) {
            const segundaSeguinte = somarDias(hoje, ((8 - hojeDia) % 7) || 7);
            return exata(somarDias(segundaSeguinte, (alvo + 6) % 7));
        }
        const faltam = ((alvo - hojeDia + 7) % 7) || 7;
        return exata(somarDias(hoje, faltam));
    }

    const sextaDestaSemana = () => {
        const dia = hoje.getUTCDay();
        if (dia === 6) return somarDias(hoje, 6);
        if (dia === 0) return somarDias(hoje, 5);
        return somarDias(hoje, 5 - dia);
    };
    if (/(fim|final) da semana|fim desta semana/.test(e)) return exata(sextaDestaSemana());
    if (/esta semana|nesta semana/.test(e)) return provavel(sextaDestaSemana());
    if (/(proxima semana|semana que vem)/.test(e)) {
        const segundaSeguinte = somarDias(hoje, ((8 - hoje.getUTCDay()) % 7) || 7);
        return provavel(somarDias(segundaSeguinte, 4));
    }
    if (/(fim|final) do mes|fim deste mes/.test(e)) return exata(ultimoDiaDoMes(ano, hoje.getUTCMonth()));
    if (/(fim|final) do (proximo mes|mes que vem)/.test(e)) return exata(ultimoDiaDoMes(ano, hoje.getUTCMonth() + 1));
    if (/este mes|neste mes/.test(e)) return provavel(ultimoDiaDoMes(ano, hoje.getUTCMonth()));
    if (/(proximo mes|mes que vem)/.test(e)) return provavel(ultimoDiaDoMes(ano, hoje.getUTCMonth() + 1));
    if (/(fim|final) do ano/.test(e)) return exata(dataSe(ano, 12, 31) as Date);

    // "em março", "até abril": o fim desse mês, a confirmar.
    m = new RegExp(`\\b(${MESES.join('|')})\\b`).exec(e);
    if (m) {
        const mes = MESES.indexOf(m[1]);
        let d = ultimoDiaDoMes(ano, mes);
        if (d < hoje) d = ultimoDiaDoMes(ano + 1, mes);
        return provavel(d);
    }
    return null;
}

/** Uma data proposta pela IA, se for credível (do dia da reunião até 3 anos depois). */
export function dataCredivel(iso: string | null | undefined, diaReuniao: string): string | null {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const [a, m, d] = iso.split('-').map(Number);
    const data = dataSe(a, m, d);
    if (!data) return null;
    const hoje = deISO(diaReuniao);
    return data >= hoje && data <= somarDias(hoje, 3 * 366) ? iso : null;
}

export interface Pessoa { nome: string; perfil_id: string | null; papel: string }
export interface Responsavel { nome: string; perfil_id: string | null; certo: boolean }

/**
 * A pessoa da lista a quem foi dada a tarefa. Aceita o nome completo, só o
 * primeiro nome, ou só o apelido, desde que aponte para uma pessoa só.
 */
export function resolverResponsavel(dito: string | null | undefined, pessoas: Pessoa[]): Responsavel {
    const nome = String(dito || '').trim();
    if (!nome || /^(nao definido|ninguem|todos|participantes da chamada|participante)$/i.test(normalizar(nome))) {
        return { nome: 'Não definido', perfil_id: null, certo: false };
    }
    const alvo = normalizar(nome);
    const exata = pessoas.filter(p => normalizar(p.nome) === alvo);
    if (exata.length === 1) return { nome: exata[0].nome, perfil_id: exata[0].perfil_id, certo: true };

    const palavras = alvo.split(' ').filter(w => w.length >= 2);
    const contem = pessoas.filter(p => {
        const nomeP = normalizar(p.nome).split(' ');
        return palavras.length > 0 && palavras.every(w => nomeP.includes(w));
    });
    if (contem.length === 1) return { nome: contem[0].nome, perfil_id: contem[0].perfil_id, certo: true };
    return { nome, perfil_id: null, certo: false };
}

/**
 * As pessoas que podem ficar com tarefas: quem esteve na reunião e quem
 * trabalha na empresa (utilizadores do BusinessOS), sem repetidos. Uma pessoa
 * da reunião com o nome de um utilizador fica ligada a ele.
 */
export function juntarPessoas(daReuniao: Array<{ nome: string; papel: string }>, utilizadores: Array<{ id: string; nome: string | null }>): Pessoa[] {
    const porNome = new Map<string, Pessoa>();
    for (const u of utilizadores) {
        const nome = String(u.nome || '').trim();
        if (nome) porNome.set(normalizar(nome), { nome, perfil_id: u.id, papel: 'Equipa' });
    }
    for (const p of daReuniao) {
        const nome = String(p.nome || '').trim();
        if (!nome || nome === 'Participante' || nome === 'Participantes da chamada') continue;
        const chave = normalizar(nome);
        const antes = porNome.get(chave);
        porNome.set(chave, { nome: antes?.nome || nome, perfil_id: antes?.perfil_id || null, papel: p.papel });
    }
    return Array.from(porNome.values());
}

/** "15/01/2027", para os sítios que mostram o prazo como texto. */
export const prazoEmTexto = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : 'Sem prazo');
