import { AtaPdfService, DadosAtaPdf, numeroDaAta } from './AtaPdfService';
import { dataNoFuso, fusoDaEmpresa } from './FusoHorarioService';

/**
 * Cada ata fica no módulo de Documentos (se a empresa o tiver), como um único
 * documento por reunião: quando a ata muda (refeita, tarefas corrigidas), o
 * PDF entra como nova versão do mesmo documento, com o histórico guardado.
 *
 * As alterações às tarefas juntam-se: o PDF arquiva-se 30 segundos depois da
 * última, para que corrigir cinco tarefas dê uma versão e não cinco.
 */

type Quem = { id: string; role?: string; empresa_id?: string } | null;

const ESPERA_MS = 30 * 1000;
const agendadas = new Map<string, NodeJS.Timeout>();

const admin = () => require('../lib/supabaseClient').supabase;

async function dadosDaEmpresa(empresaId: string): Promise<DadosAtaPdf['empresa']> {
    const { data } = await admin().from('configuracoes_sistema').select('chave, valor').eq('empresa_id', empresaId)
        .in('chave', ['COMPANY_NAME', 'COMPANY_NIF', 'COMPANY_ADDRESS', 'COMPANY_PHONE', 'COMPANY_LOGO_BASE64', 'COMPANY_LOGO_POSITION']);
    const c: Record<string, string> = Object.fromEntries((data || []).map((x: any) => [x.chave, String(x.valor || '')]));
    const { ReuniaoService } = require('./ReuniaoService');
    const nome = c.COMPANY_NAME?.trim() || (await ReuniaoService.nomeDaEmpresa(empresaId)) || 'Empresa';
    return { nome, nif: c.COMPANY_NIF?.trim(), morada: c.COMPANY_ADDRESS?.trim(), telefone: c.COMPANY_PHONE?.trim(), logo: c.COMPANY_LOGO_BASE64, posicaoLogo: c.COMPANY_LOGO_POSITION };
}

const ordemDasTarefas = (a: any, b: any) => String(a.criado_em || '').localeCompare(String(b.criado_em || ''));

export class AtaArquivoService {
    /** Os dados do PDF de uma reunião (lidos com a chave de serviço; quem chama já confirmou a empresa). */
    public static async dados(reuniaoId: string): Promise<DadosAtaPdf | null> {
        const { data: r } = await admin().from('reunioes').select('*').eq('id', reuniaoId).maybeSingle();
        if (!r) return null;
        const { data: tarefas } = await admin().from('reunioes_tarefas').select('*').eq('reuniao_id', reuniaoId);
        return {
            reuniao: r,
            tarefas: (tarefas || []).sort(ordemDasTarefas),
            empresa: await dadosDaEmpresa(r.empresa_id),
            fuso: r.ata?.fuso || await fusoDaEmpresa(r.empresa_id),
        };
    }

    public static async pdf(reuniaoId: string): Promise<{ buffer: Buffer; dados: DadosAtaPdf } | null> {
        const dados = await AtaArquivoService.dados(reuniaoId);
        if (!dados) return null;
        return { buffer: await AtaPdfService.gerar(dados), dados };
    }

    /**
     * Põe a ata nos Documentos: cria o documento na primeira vez e depois
     * acrescenta versões. Devolve o id do documento (ou null se a empresa não
     * tem o módulo, ou se não há ata para arquivar). Nunca lança.
     */
    public static async arquivar(reuniaoId: string, motivo: string, quem: Quem = null): Promise<string | null> {
        try {
            const feito = await AtaArquivoService.pdf(reuniaoId);
            if (!feito) return null;
            const { buffer, dados } = feito;
            const r = dados.reuniao as any;
            if (!r.empresa_id || (!r.resumo_ia && !r.ata && !dados.tarefas.length)) return null;

            const { DocumentosService } = require('./DocumentosService');
            if (!(await DocumentosService.empresaTemModulo(String(r.empresa_id)))) return null;

            const numero = numeroDaAta(r);
            const titulo = `${numero ? `Ata n.º ${numero}` : 'Ata'} — ${r.ata?.titulo || r.titulo || 'Reunião'}`;
            const dia = dataNoFuso(new Date(r.inicio_real || r.data_hora), dados.fuso);
            const nomeFicheiro = `Ata_${numero ? numero.replace('/', '-') : dia}_${String(r.titulo || 'reuniao').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60) || 'reuniao'}.pdf`;
            const resumo = (r.ata?.resumo || r.resumo_ia || '').slice(0, 300) || `Ata da reunião de ${dia.split('-').reverse().join('/')}.`;
            const entidade = { tipo: 'reuniao', id: r.id, nome: r.titulo || 'Reunião' };

            const existente = await AtaArquivoService.documentoDaReuniao(r);
            let documentoId: string;
            if (existente) {
                const { DocumentosGovernoService } = require('./DocumentosGovernoService');
                const utilizador = quem?.id ? { id: quem.id, role: quem.role || '', empresa_id: String(r.empresa_id) } : null;
                await DocumentosGovernoService.novaVersao(existente, buffer, nomeFicheiro, 'application/pdf', motivo, utilizador);
                await admin().from('documentos').update({ titulo, resumo, entidade_tipo: 'reuniao', entidade_id: String(r.id), entidade_nome: entidade.nome }).eq('id', existente.id);
                DocumentosService.reindexar(String(r.empresa_id), existente.id, buffer, 'application/pdf', nomeFicheiro)
                    .catch((e: any) => console.error('[Ata] Documento não reindexado:', e?.message));
                documentoId = existente.id;
            } else {
                const novo = await DocumentosService.receber({
                    empresaId: String(r.empresa_id), buffer, nomeFicheiro, mimeType: 'application/pdf',
                    origem: 'sistema', origemRef: String(r.id), origemDetalhe: 'Gerado pelo sistema (Reuniões)',
                    criadoPor: quem?.id,
                    preClassificado: { titulo, area: 'Operações', tipo: 'Ata', entidade, resumo },
                });
                documentoId = novo.id;
            }

            if (r.ata_documento_id !== documentoId) {
                const { error } = await admin().from('reunioes').update({ ata_documento_id: documentoId }).eq('id', r.id);
                if (error) console.warn('[Ata] Ligação ao documento não gravada:', error.message);
            }
            return documentoId;
        } catch (e: any) {
            console.error('[Ata] Não foi possível arquivar nos Documentos:', e?.message || e);
            return null;
        }
    }

    /** Arquiva daqui a 30 s; uma nova alteração entretanto adia (junta tudo numa versão). */
    public static agendar(reuniaoId: string, motivo: string, quem: Quem = null) {
        const antes = agendadas.get(reuniaoId);
        if (antes) clearTimeout(antes);
        agendadas.set(reuniaoId, setTimeout(() => {
            agendadas.delete(reuniaoId);
            AtaArquivoService.arquivar(reuniaoId, motivo, quem).catch(() => {});
        }, ESPERA_MS));
    }

    /** O documento desta reunião nos Documentos, se já existir e não tiver sido apagado. */
    private static async documentoDaReuniao(r: any): Promise<any | null> {
        const vivo = (d: any) => d && d.estado !== 'descartado' && d.ciclo !== 'DELETED' && d.empresa_id === r.empresa_id;
        if (r.ata_documento_id) {
            const { data } = await admin().from('documentos').select('*').eq('id', r.ata_documento_id).maybeSingle();
            if (vivo(data)) return data;
        }
        const { data: lista } = await admin().from('documentos').select('*')
            .eq('empresa_id', r.empresa_id).eq('origem_ref', String(r.id)).eq('tipo', 'Ata')
            .order('criado_em', { ascending: false }).limit(5);
        return (lista || []).find(vivo) || null;
    }

    /**
     * As atas de antes desta versão: numeram-se por ordem cronológica (por
     * empresa e por ano, no fuso de cada empresa) e entram nos Documentos.
     * Corre ao arrancar o servidor; o que já tem número fica como está.
     */
    public static async arquivarAntigas(): Promise<void> {
        const { data: antigas, error } = await admin().from('reunioes')
            .select('id, empresa_id, data_hora, inicio_real, resumo_ia, ata, ata_numero, ata_documento_id')
            .eq('estado', 'Concluida').is('ata_numero', null)
            .order('data_hora', { ascending: true }).limit(2000);
        if (error) { console.warn('[Ata] Atas antigas por numerar não lidas:', error.message); return; }
        const comAta = (antigas || []).filter((r: any) => String(r.resumo_ia || '').trim() || r.ata);
        if (!comAta.length) return;

        const fusos = new Map<string, string>();
        let numeradas = 0, arquivadas = 0;
        for (const r of comAta) {
            if (!fusos.has(r.empresa_id)) fusos.set(r.empresa_id, await fusoDaEmpresa(r.empresa_id));
            const ano = Number(dataNoFuso(new Date(r.inicio_real || r.data_hora), fusos.get(r.empresa_id)!).slice(0, 4));
            const { error: eN } = await admin().rpc('reunioes_numerar_ata', { p_reuniao: r.id, p_ano: ano });
            if (eN) { console.warn('[Ata] Ata antiga sem número:', eN.message); continue; }
            numeradas++;
            if (await AtaArquivoService.arquivar(r.id, 'Arquivo das atas anteriores')) arquivadas++;
        }
        console.log(`[Ata] Atas anteriores: ${numeradas} numeradas, ${arquivadas} arquivadas nos Documentos.`);
    }
}
