import { SupabaseClient } from '@supabase/supabase-js';
import OpenAI from 'openai';
import { AIGatewayService } from './AIGatewayService';
import { dataNoFuso, fusoDaEmpresa } from './FusoHorarioService';
import { dataCredivel, juntarPessoas, Pessoa, prazoEmTexto, resolverPrazo, resolverResponsavel } from './PrazosTarefasService';
import type { Presenca } from './TranscricaoReuniaoService';

/**
 * A ata de uma reunião, como a redige o secretariado de uma grande empresa:
 * numerada (Ata n.º 3/2027), com presenças, ordem de trabalhos, o que se
 * discutiu e deliberou em cada ponto, o plano de ação (quem faz o quê e até
 * quando), assuntos pendentes e encerramento. Em português de Portugal.
 *
 * O texto é escrito pelo gpt-5.5 a partir da transcrição (com os nomes de
 * quem falou — ver TranscricaoReuniaoService). Os prazos e os responsáveis
 * das tarefas não ficam ao critério da IA: calculam-se aqui, a partir do dia
 * da reunião no fuso da empresa (PrazosTarefasService).
 */

export interface PontoAta { titulo: string; discussao: string; deliberacoes: string[] }

export interface AtaEstruturada {
    versao: 2;
    titulo: string;
    resumo: string;
    ordem_trabalhos: PontoAta[];
    assuntos_pendentes: string[];
    proxima_reuniao: { combinada: boolean; data: string | null; hora: string | null; nota: string | null };
    pontos_relevantes: string[];
    pontos_atencao: string[];
    recomendacoes: string[];
    modelo: string;
    gerada_em: string;
    fuso: string;
}

export interface TarefaRedigida {
    descricao: string; responsavel: string; responsavel_id: string | null; prazo: string; prazo_data: string | null;
    a_confirmar: boolean; citacao: string | null; prazo_expressao: string | null;
}

interface TarefaIA {
    descricao: string;
    responsavel: string | null;
    prazo_expressao: string | null;
    prazo_data: string | null;
    citacao: string;
    certeza: 'alta' | 'baixa';
}

const MODELOS = ['gpt-5.5', 'gpt-5.4'];
const texto = { type: 'string' } as const;
const textoOuNulo = { type: ['string', 'null'] } as const;
const listaDeTextos = { type: 'array', items: texto } as const;

const ESQUEMA = {
    type: 'object',
    additionalProperties: false,
    required: ['titulo', 'resumo', 'ordem_trabalhos', 'tarefas', 'assuntos_pendentes', 'proxima_reuniao', 'pontos_relevantes', 'pontos_atencao', 'recomendacoes'],
    properties: {
        titulo: texto,
        resumo: texto,
        ordem_trabalhos: {
            type: 'array',
            items: {
                type: 'object', additionalProperties: false,
                required: ['titulo', 'discussao', 'deliberacoes'],
                properties: { titulo: texto, discussao: texto, deliberacoes: listaDeTextos },
            },
        },
        tarefas: {
            type: 'array',
            items: {
                type: 'object', additionalProperties: false,
                required: ['descricao', 'responsavel', 'prazo_expressao', 'prazo_data', 'citacao', 'certeza'],
                properties: {
                    descricao: texto, responsavel: textoOuNulo, prazo_expressao: textoOuNulo, prazo_data: textoOuNulo,
                    citacao: texto, certeza: { type: 'string', enum: ['alta', 'baixa'] },
                },
            },
        },
        assuntos_pendentes: listaDeTextos,
        proxima_reuniao: {
            type: 'object', additionalProperties: false,
            required: ['combinada', 'data', 'hora', 'nota'],
            properties: { combinada: { type: 'boolean' }, data: textoOuNulo, hora: textoOuNulo, nota: textoOuNulo },
        },
        pontos_relevantes: listaDeTextos,
        pontos_atencao: listaDeTextos,
        recomendacoes: listaDeTextos,
    },
};

const INSTRUCOES = `És o secretário de reuniões do BusinessOS. Redige a ata de uma reunião de trabalho a partir da transcrição, como a redigiria o secretariado de uma grande empresa portuguesa.

LÍNGUA
- Português europeu, norma de Portugal, registo formal e impessoal, ortografia do Acordo Ortográfico como se usa em Portugal (ação, direção, ótimo, facto, contacto, receção).
- Nunca uses formas do Brasil: nada de "você", "a gente", gerúndio de ação em curso ("está fazendo" → "está a fazer"), "time" (equipa), "usuário" (utilizador), "registro" (registo), "contato" (contacto), "planilha" (folha de cálculo), "celular" (telemóvel), "tela" (ecrã), "arquivo" (ficheiro), "cadastro" (registo), "equipe" (equipa), "parabenizar" (felicitar).
- Estilo de ata: terceira pessoa e pretérito perfeito ("Rui Teixeira informou que…", "Marta Faria propôs…", "Após discussão, foi deliberado…").

FIDELIDADE
- Escreve só o que foi dito. Não inventes números, nomes, datas nem decisões. O que ficou em aberto diz-se que ficou em aberto.
- As falas marcadas com "(?)" ouviram-se mal: usa-as com cautela e nunca lhes atribuas decisões nem tarefas firmes.
- "Participantes da chamada" quer dizer que não se sabe qual das pessoas do outro lado falou: escreve "foi referido que…", sem atribuir a ninguém.
- Usa os nomes completos, tal como estão na lista de pessoas.
- No texto da ata (discussão, deliberações, pendentes), os prazos e as datas escrevem-se como data ("até 15/01/2027"), calculada com o calendário, e não como "amanhã" ou "daqui a quinze dias".

CAMPOS
- titulo: título formal e curto da reunião (podes partir do título da marcação).
- resumo: sumário executivo, 1 a 3 parágrafos curtos, texto simples sem markdown, separados por uma linha em branco.
- ordem_trabalhos: os assuntos tratados, pela ordem em que foram tratados, agrupados em pontos (normalmente 2 a 6; um só, se a reunião foi curta). Para cada ponto: "titulo" curto; "discussao" com 1 a 3 parágrafos no estilo de ata, a dizer quem apresentou o quê e as posições de cada pessoa; "deliberacoes" com o que ficou decidido ou aprovado nesse ponto, em frases completas (lista vazia se nada se decidiu).
- tarefas: TODAS as ações que alguém ficou de fazer.
  · descricao: começa por um verbo no infinitivo ("Enviar a proposta revista ao cliente").
  · responsavel: o nome completo, exatamente como está na lista de pessoas, de quem ficou com a tarefa (quem se ofereceu, ou a quem foi pedido e aceitou). Alguém fora da lista: o nome como foi dito. null se não ficou claro.
  · prazo_expressao: as palavras exatas do prazo, como foram ditas ("até sexta-feira", "daqui a quinze dias", "até ao fim do mês"); null se não se falou de prazo.
  · prazo_data: a data do prazo em AAAA-MM-DD, calculada com o calendário dado a partir do dia da reunião; null se não houve prazo.
  · citacao: a frase da transcrição de onde saiu a tarefa, copiada tal como está (curta).
  · certeza: "alta" se o responsável e o prazo foram ditos com clareza; "baixa" se tiveste de deduzir alguma coisa.
- assuntos_pendentes: o que ficou por decidir ou para outra reunião.
- proxima_reuniao: se ficou marcada, combinada=true com a data (AAAA-MM-DD), a hora (HH:MM) e uma nota; senão combinada=false e o resto null.
- pontos_relevantes: os factos, números e conclusões mais importantes que se disseram.
- pontos_atencao: riscos, problemas e alertas levantados.
- recomendacoes: só o que foi aconselhado na própria reunião.

Se a transcrição for curta ou sem conteúdo de trabalho, faz uma ata curta e honesta.`;

const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** Dez semanas de calendário a partir da semana da reunião, para a IA contar os dias. */
function calendario(dia: string): string {
    const [a, m, d] = dia.split('-').map(Number);
    const base = new Date(Date.UTC(a, m - 1, d, 12));
    const segunda = new Date(base.getTime() - ((base.getUTCDay() + 6) % 7) * 86400000);
    const linhas: string[] = [];
    for (let s = 0; s < 10; s++) {
        const dias: string[] = [];
        for (let k = 0; k < 7; k++) {
            const x = new Date(segunda.getTime() + (s * 7 + k) * 86400000);
            const iso = x.toISOString().slice(0, 10);
            dias.push(`${DIAS_SEMANA[x.getUTCDay()]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}${iso === dia ? ' (DIA DA REUNIÃO)' : ''}`);
        }
        linhas.push(dias.join(', '));
    }
    return linhas.join('\n');
}

const listaLimpa = (v: unknown): string[] => (Array.isArray(v) ? v.map(x => String(x ?? '').trim()).filter(Boolean) : []);
const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();
const horaCurta = (t: number, fuso: string) => new Date(t).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: fuso });

/** Uma gravação que falhou por falta da migração das atas: tenta-se outra vez só com as colunas antigas. */
async function comReserva<T>(novo: () => PromiseLike<{ data?: T; error: any }>, antigo: () => PromiseLike<{ data?: T; error: any }>, oQue: string): Promise<T | null> {
    const r = await novo();
    if (!r.error) return (r.data ?? null) as T | null;
    console.warn(`[Ata] ${oQue} sem as colunas novas (${r.error.message}); a gravar no formato antigo.`);
    const r2 = await antigo();
    if (r2.error) { console.error(`[Ata] ${oQue} falhou:`, r2.error.message); return null; }
    return (r2.data ?? null) as T | null;
}

export class AtaReuniaoService {
    private static async chamarIA(mensagens: any[]): Promise<{ json: any; modelo: string }> {
        if (process.env.OPENAI_API_KEY) {
            const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
            for (const modelo of MODELOS) {
                try {
                    const r = await openai.chat.completions.create({
                        model: modelo,
                        reasoning_effort: 'medium',
                        messages: mensagens,
                        response_format: { type: 'json_schema', json_schema: { name: 'ata_reuniao', strict: true, schema: ESQUEMA } },
                    } as any, { timeout: 300000 });
                    const conteudo = r.choices[0]?.message?.content;
                    if (conteudo) return { json: JSON.parse(conteudo), modelo };
                } catch (e: any) {
                    console.warn(`[Ata] ${modelo} falhou: ${e?.status || ''} ${e?.message || e}`);
                }
            }
        }
        // Reserva: o gateway (ou a OpenAI) com JSON simples.
        const r = await AIGatewayService.chamarComFallback({
            messages: [...mensagens, { role: 'system', content: `Responde só com um objeto JSON com os campos: ${ESQUEMA.required.join(', ')}.` }],
            response_format: { type: 'json_object' },
        }, 'gpt-4o');
        return { json: JSON.parse(r.choices[0].message?.content || '{}'), modelo: 'reserva' };
    }

    /** As pessoas da empresa que podem receber tarefas (utilizadores ativos). */
    public static async utilizadoresDaEmpresa(empresaId: string | null | undefined): Promise<Array<{ id: string; nome: string | null }>> {
        if (!empresaId) return [];
        const { supabase: admin } = require('../lib/supabaseClient');
        const { data } = await admin.from('perfis').select('id, nome, ativo, role').eq('empresa_id', empresaId).limit(300);
        return (data || []).filter((p: any) => p.ativo !== false && p.role !== 'pending' && String(p.nome || '').trim()).map((p: any) => ({ id: p.id, nome: p.nome }));
    }

    /** Quem esteve na reunião mais as pessoas da empresa, para escolher responsáveis. */
    public static async pessoasDaReuniao(reuniao: any): Promise<Pessoa[]> {
        const presencas: Presenca[] = Array.isArray(reuniao?.presencas) ? reuniao.presencas : [];
        return juntarPessoas(presencas.map(p => ({ nome: p.nome, papel: p.papel })), await AtaReuniaoService.utilizadoresDaEmpresa(reuniao?.empresa_id));
    }

    /**
     * Redige a ata (sem gravar nada): a IA escreve o texto; o responsável e a
     * data de cada tarefa decidem-se aqui, a partir do dia da reunião no fuso
     * da empresa.
     */
    public static async redigir(p: {
        titulo: string; empresa: string | null; inicio: number; fim: number | null; fuso: string;
        presencas: Presenca[]; pessoas: Pessoa[]; transcricao: string;
    }): Promise<{ ata: AtaEstruturada; tarefas: TarefaRedigida[] }> {
        const { inicio, fim, fuso, presencas, pessoas } = p;
        const dia = dataNoFuso(inicio, fuso);
        const dataLonga = new Date(inicio).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: fuso });
        const naReuniao = presencas.map(x => `- ${x.nome} — ${x.papel === 'Anfitrião' ? 'anfitrião(ã) da reunião' : x.papel === 'Equipa' ? 'da equipa da empresa' : 'convidado(a)'}${x.entrou ? `, entrou às ${horaCurta(x.entrou, fuso)}` : ''}${x.saiu ? `, saiu às ${horaCurta(x.saiu, fuso)}` : ''}`);
        const outros = pessoas.filter(x => !presencas.some(y => normalizar(y.nome) === normalizar(x.nome))).map(x => x.nome).slice(0, 60);

        const contexto = [
            p.empresa ? `Empresa: ${p.empresa}` : '',
            `Título da marcação: ${p.titulo || 'Reunião'}`,
            `Data da reunião: ${dataLonga} (${dia})`,
            `Hora de início: ${horaCurta(inicio, fuso)}${fim ? ` · Hora de fim: ${horaCurta(fim, fuso)}` : ''}`,
            naReuniao.length ? `Pessoas na reunião:\n${naReuniao.join('\n')}` : 'Pessoas na reunião: sem registo; usa os nomes da transcrição.',
            outros.length ? `Outras pessoas da empresa (podem ficar com tarefas sem terem estado na reunião): ${outros.join(', ')}` : '',
            `Calendário, para calcular os prazos:\n${calendario(dia)}`,
        ].filter(Boolean).join('\n\n');

        const { json, modelo } = await AtaReuniaoService.chamarIA([
            { role: 'system', content: INSTRUCOES },
            { role: 'user', content: `${contexto}\n\nTRANSCRIÇÃO (cada linha: [hora] [quem falou]: o que disse)\n${p.transcricao}` },
        ]);

        const ata: AtaEstruturada = {
            versao: 2,
            titulo: String(json.titulo || p.titulo || 'Reunião').trim(),
            resumo: String(json.resumo || '').trim(),
            ordem_trabalhos: (Array.isArray(json.ordem_trabalhos) ? json.ordem_trabalhos : [])
                .map((x: any) => ({ titulo: String(x?.titulo || '').trim(), discussao: String(x?.discussao || '').trim(), deliberacoes: listaLimpa(x?.deliberacoes) }))
                .filter((x: PontoAta) => x.titulo || x.discussao),
            assuntos_pendentes: listaLimpa(json.assuntos_pendentes),
            proxima_reuniao: {
                combinada: !!json.proxima_reuniao?.combinada,
                data: dataCredivel(json.proxima_reuniao?.data, dia),
                hora: /^\d{2}:\d{2}$/.test(String(json.proxima_reuniao?.hora || '')) ? json.proxima_reuniao.hora : null,
                nota: json.proxima_reuniao?.nota ? String(json.proxima_reuniao.nota).trim() : null,
            },
            pontos_relevantes: listaLimpa(json.pontos_relevantes ?? json.pontos_altos),
            pontos_atencao: listaLimpa(json.pontos_atencao ?? json.pontos_baixos),
            recomendacoes: listaLimpa(json.recomendacoes),
            modelo,
            gerada_em: new Date().toISOString(),
            fuso,
        };

        // As tarefas: responsável e prazo decididos pelo sistema.
        const tarefasIA: TarefaIA[] = (Array.isArray(json.tarefas) ? json.tarefas : []).filter((t: any) => t && String(t.descricao || '').trim());
        const tarefas = tarefasIA.map(t => {
            const resp = resolverResponsavel(t.responsavel, pessoas);
            let prazo = resolverPrazo(t.prazo_expressao, dia);
            const daIA = dataCredivel(t.prazo_data, dia);
            if (prazo && daIA && prazo.data !== daIA) console.info(`[Ata] Prazo "${t.prazo_expressao}": a IA disse ${daIA}, o calendário dá ${prazo.data}.`);
            if (!prazo && daIA) prazo = { data: daIA, exata: false };
            return {
                descricao: String(t.descricao).trim(),
                responsavel: resp.nome,
                responsavel_id: resp.perfil_id,
                prazo: prazo ? prazoEmTexto(prazo.data) : 'Sem prazo',
                prazo_data: prazo?.data || null,
                a_confirmar: !resp.certo || (!!t.prazo_expressao && !prazo?.exata) || t.certeza === 'baixa',
                citacao: String(t.citacao || '').trim().slice(0, 500) || null,
                prazo_expressao: t.prazo_expressao || null,
            };
        });
        return { ata, tarefas };
    }

    /**
     * Gera (ou refaz) a ata. Ao refazer, as tarefas que a IA tinha tirado e
     * ninguém corrigiu dão lugar às novas; as criadas ou corrigidas à mão
     * ficam. O número da ata dá-se uma vez e não muda.
     */
    public static async gerar(reuniaoId: string, transcricao: string, db: SupabaseClient) {
        const { supabase: admin } = require('../lib/supabaseClient');
        const { data: reuniao } = await admin.from('reunioes').select('*').eq('id', reuniaoId).maybeSingle();
        if (!reuniao) throw new Error('Reunião não encontrada');

        const fuso = await fusoDaEmpresa(reuniao.empresa_id);
        const { ReuniaoService } = require('./ReuniaoService');
        const inicio = reuniao.inicio_real ? new Date(reuniao.inicio_real).getTime() : new Date(reuniao.data_hora).getTime();
        const dia = dataNoFuso(inicio, fuso);
        const { ata, tarefas: redigidas } = await AtaReuniaoService.redigir({
            titulo: reuniao.titulo,
            empresa: await ReuniaoService.nomeDaEmpresa(reuniao.empresa_id),
            inicio,
            fim: reuniao.fim_real ? new Date(reuniao.fim_real).getTime() : null,
            fuso,
            presencas: Array.isArray(reuniao.presencas) ? reuniao.presencas : [],
            pessoas: await AtaReuniaoService.pessoasDaReuniao(reuniao),
            transcricao,
        });
        const novas = redigidas.map(({ prazo_expressao: _e, ...t }) => ({ ...t, empresa_id: reuniao.empresa_id, reuniao_id: reuniaoId, origem: 'ia', estado: 'Pendente' }));

        // Refazer a ata não duplica nem apaga o que alguém corrigiu.
        const { error: eApagar } = await db.from('reunioes_tarefas').delete().eq('reuniao_id', reuniaoId).eq('origem', 'ia').is('editada_em', null);
        if (eApagar) console.warn('[Ata] Tarefas antigas da IA não apagadas:', eApagar.message);
        const { data: ficam } = await db.from('reunioes_tarefas').select('descricao').eq('reuniao_id', reuniaoId);
        const jaHa = new Set((ficam || []).map((t: any) => normalizar(String(t.descricao || ''))));
        const aInserir = novas.filter(t => !jaHa.has(normalizar(t.descricao)));
        if (aInserir.length) {
            await comReserva(
                () => db.from('reunioes_tarefas').insert(aInserir).select('*'),
                () => db.from('reunioes_tarefas').insert(aInserir.map(t => ({ empresa_id: t.empresa_id, reuniao_id: t.reuniao_id, descricao: t.descricao, responsavel: t.responsavel, prazo: t.prazo }))).select('*'),
                'Tarefas',
            );
        }

        // O número da ata, uma vez por reunião.
        let numero: number | null = reuniao.ata_numero ?? null;
        const ano = Number(dia.slice(0, 4));
        if (numero === null) {
            const { data: n, error: eN } = await admin.rpc('reunioes_numerar_ata', { p_reuniao: reuniaoId, p_ano: ano });
            if (eN) console.warn('[Ata] Sem número de ata:', eN.message);
            else numero = n ?? null;
        }

        const comum = {
            resumo_ia: ata.resumo,
            pontos_altos: JSON.stringify(ata.pontos_relevantes),
            pontos_baixos: JSON.stringify(ata.pontos_atencao),
            recomendacoes: JSON.stringify(ata.recomendacoes),
        };
        await comReserva(
            () => db.from('reunioes').update({ ...comum, ata }).eq('id', reuniaoId),
            () => db.from('reunioes').update(comum).eq('id', reuniaoId),
            'Ata',
        );

        const { data: tarefas } = await db.from('reunioes_tarefas').select('*').eq('reuniao_id', reuniaoId).order('criado_em', { ascending: true });
        return {
            resumo: ata.resumo,
            pontos_altos: ata.pontos_relevantes,
            pontos_baixos: ata.pontos_atencao,
            recomendacoes: ata.recomendacoes,
            tarefas: tarefas || [],
            ata,
            ata_numero: numero,
            ata_ano: numero ? (reuniao.ata_ano ?? ano) : null,
        };
    }
}
