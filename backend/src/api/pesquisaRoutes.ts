import { Router, Response } from 'express';
import { getSupabase, supabase } from '../lib/supabaseClient';
import { AuthRequest } from '../middleware/authMiddleware';
import { PermissaoService } from '../services/PermissaoService';
import { DocumentosService } from '../services/DocumentosService';

/**
 * Pesquisa da barra de topo: clientes, negócios, conversas, colaboradores,
 * documentos, reuniões e produtos, numa só caixa.
 *
 * Cada grupo só entra se a pessoa abre esse módulo, e segue as mesmas regras
 * da lista do próprio módulo (ex.: um agente só vê as conversas que são dele
 * ou que ainda não são de ninguém; um documento confidencial só aparece a quem
 * tem acesso). A pesquisa não pode ser uma porta das traseiras.
 */

const router = Router();
const POR_GRUPO = 5;

export interface ResultadoPesquisa {
    tipo: 'cliente' | 'negocio' | 'conversa' | 'colaborador' | 'documento' | 'reuniao' | 'produto';
    id: string;
    titulo: string;
    detalhe: string;
    modulo: string;
    alvo: Record<string, string>;
}

/** Tira o que parte o filtro do PostgREST (vírgulas, parênteses, curingas). */
export const limparTermo = (q: string) => q.replace(/[%,()*\\"'`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

const juntar = (...partes: (string | null | undefined)[]) => partes.map(p => (p ?? '').toString().trim()).filter(Boolean).join(' · ');

const dataCurta = (iso?: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Africa/Luanda' });
};

router.get('/', async (req: AuthRequest, res: Response) => {
    const termo = limparTermo(String(req.query.q || ''));
    if (termo.length < 2) return res.json({ success: true, resultados: [] });
    const empresaId = req.user?.empresa_id;
    if (!empresaId) return res.json({ success: true, resultados: [] });

    let modulos: string[] = [];
    try {
        modulos = (await PermissaoService.efectivas(req.user!.id)).modulos;
    } catch (e: any) {
        console.error('[Pesquisa] Permissões:', e?.message || e);
        return res.status(500).json({ error: 'Não foi possível verificar as suas permissões.' });
    }

    const db = getSupabase(req);
    const like = `%${termo}%`;
    const digitos = termo.replace(/\D/g, '');
    const role = req.user!.role;
    const tarefas: Promise<ResultadoPesquisa[]>[] = [];

    if (modulos.includes('crm')) {
        tarefas.push((async () => {
            const filtros = [`nome.ilike.${like}`, `empresa.ilike.${like}`, `email.ilike.${like}`];
            if (digitos.length >= 3) filtros.push(`telefone.ilike.%${digitos}%`);
            const { data, error } = await db.from('clientes').select('id, nome, empresa, telefone')
                .eq('empresa_id', empresaId).or(filtros.join(',')).order('nome').limit(POR_GRUPO);
            if (error) throw error;
            return (data || []).map((c: any) => ({
                tipo: 'cliente' as const, id: String(c.id), titulo: c.nome || c.telefone || 'Sem nome',
                detalhe: juntar(c.empresa, c.telefone), modulo: 'crm', alvo: { cliente: String(c.id) },
            }));
        })());
        tarefas.push((async () => {
            const { data, error } = await db.from('negocios').select('id, titulo, fase, cliente_id, clientes(nome)')
                .eq('empresa_id', empresaId).ilike('titulo', like).order('criado_em', { ascending: false }).limit(POR_GRUPO);
            if (error) throw error;
            return (data || []).map((n: any) => ({
                tipo: 'negocio' as const, id: String(n.id), titulo: n.titulo,
                detalhe: juntar(n.fase, n.clientes?.nome), modulo: 'crm',
                alvo: (n.cliente_id ? { cliente: String(n.cliente_id) } : { vista: 'pipeline' }) as Record<string, string>,
            }));
        })());
    }

    if (modulos.includes('wa')) {
        tarefas.push((async () => {
            const filtros = [`contact_name.ilike.${like}`];
            if (digitos.length >= 3) filtros.push(`phone_number.ilike.%${digitos}%`);
            // A mesma regra da lista de conversas: quem não supervisiona só vê as suas e as que estão na fila.
            // As duas condições vão num só filtro (nome/número) E (dono): dois .or() seguidos não são fiáveis.
            const supervisiona = role === 'admin' || role === 'supervisor' || role === 'superadmin';
            const filtro = supervisiona
                ? filtros.join(',')
                : `and(or(${filtros.join(',')}),or(assigned_to.eq.${req.user!.id},assigned_to.is.null))`;
            const { data, error } = await db.from('wa_conversations').select('id, contact_name, phone_number, last_message_at')
                .eq('empresa_id', empresaId).neq('status', 'archived').not('phone_number', 'ilike', '%@lid%').or(filtro)
                .order('last_message_at', { ascending: false }).limit(POR_GRUPO);
            if (error) throw error;
            return (data || []).map((c: any) => {
                const numero = String(c.phone_number || '').split('@')[0];
                return {
                    tipo: 'conversa' as const, id: String(c.id), titulo: c.contact_name || numero || 'Contacto',
                    detalhe: juntar(c.contact_name ? numero : '', dataCurta(c.last_message_at)), modulo: 'wa',
                    alvo: { conversa: String(c.id) },
                };
            });
        })());
    }

    if (modulos.includes('hr')) {
        tarefas.push((async () => {
            const { data, error } = await db.from('colaboradores').select('id, nome, cargo, departamento')
                .eq('empresa_id', empresaId).or(`nome.ilike.${like},cargo.ilike.${like},departamento.ilike.${like}`)
                .order('nome').limit(POR_GRUPO);
            if (error) throw error;
            return (data || []).map((c: any) => ({
                tipo: 'colaborador' as const, id: String(c.id), titulo: c.nome,
                detalhe: juntar(c.cargo, c.departamento), modulo: 'hr', alvo: { colaborador: String(c.id) },
            }));
        })());
    }

    if (modulos.includes('documentos')) {
        tarefas.push((async () => {
            if (!(await DocumentosService.empresaTemModulo(String(empresaId)))) return [];
            const areas = await DocumentosService.areasPermitidas(String(empresaId), req.user!.id, role);
            let q = supabase.from('documentos').select('id, titulo, codigo, area, entidade_nome, confidencialidade, responsavel_id, criado_por')
                .eq('empresa_id', empresaId).neq('estado', 'descartado').neq('ciclo', 'DELETED')
                .or(`titulo.ilike.${like},codigo.ilike.${like},entidade_nome.ilike.${like},nome_ficheiro.ilike.${like}`)
                .order('criado_em', { ascending: false }).limit(30);
            if (areas) q = q.in('area', areas);
            const { data, error } = await q;
            if (error) throw error;
            const visiveis = await DocumentosService.filtrarVisiveis(data || [], { id: req.user!.id, role });
            return visiveis.slice(0, POR_GRUPO).map((d: any) => ({
                tipo: 'documento' as const, id: String(d.id), titulo: d.titulo || d.codigo || 'Documento',
                detalhe: juntar(d.codigo, d.area, d.entidade_nome), modulo: 'documentos', alvo: { doc: String(d.id) },
            }));
        })());
    }

    if (modulos.includes('reunioes')) {
        tarefas.push((async () => {
            const { data, error } = await db.from('reunioes').select('id, titulo, data_hora, estado')
                .eq('empresa_id', empresaId).ilike('titulo', like).order('data_hora', { ascending: false }).limit(POR_GRUPO);
            if (error) throw error;
            return (data || []).map((r: any) => ({
                tipo: 'reuniao' as const, id: String(r.id), titulo: r.titulo,
                detalhe: juntar(dataCurta(r.data_hora), r.estado === 'Concluida' ? 'Concluída' : r.estado), modulo: 'reunioes',
                alvo: { reuniao: String(r.id) },
            }));
        })());
    }

    if (modulos.includes('contabilidade')) {
        tarefas.push((async () => {
            const { data, error } = await db.from('produtos').select('id, nome, preco_venda')
                .eq('empresa_id', empresaId).ilike('nome', like).order('nome').limit(POR_GRUPO);
            if (error) throw error;
            return (data || []).map((p: any) => ({
                tipo: 'produto' as const, id: String(p.id), titulo: p.nome,
                detalhe: p.preco_venda != null ? `${Number(p.preco_venda).toLocaleString('pt-PT')} Kz` : '', modulo: 'contabilidade',
                alvo: { vista: 'produtos' },
            }));
        })());
    }

    // Um grupo que falhe (ex.: tabela que esta empresa ainda não tem) não estraga os outros.
    const grupos = await Promise.allSettled(tarefas);
    const resultados: ResultadoPesquisa[] = [];
    for (const g of grupos) {
        if (g.status === 'fulfilled') resultados.push(...g.value);
        else console.warn('[Pesquisa] Grupo falhou:', (g.reason as any)?.message || g.reason);
    }
    res.json({ success: true, resultados });
});

export default router;
