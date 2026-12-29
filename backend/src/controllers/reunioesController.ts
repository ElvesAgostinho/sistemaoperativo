import { Request, Response } from 'express';
import { getSupabase } from '../lib/supabaseClient';
import { EmailService } from '../services/EmailService';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { ReuniaoService } from '../services/ReuniaoService';
import { JitsiService } from '../services/JitsiService';
import { AtaReuniaoService } from '../services/AtaReuniaoService';
import { AtaArquivoService } from '../services/AtaArquivoService';
import { dataNoFuso, fusoDaEmpresa } from '../services/FusoHorarioService';
import { prazoEmTexto, resolverPrazo, resolverResponsavel } from '../services/PrazosTarefasService';

const ESTADOS_TAREFA = ['Pendente', 'Em curso', 'Concluída'];

const quem = (req: Request) => {
    const u = (req as any).user;
    return u?.id ? { id: String(u.id), role: String(u.role || ''), empresa_id: String(u.empresa_id || '') } : null;
};

/** "2027-01-15" válida, ou null. */
const dataValida = (v: unknown): string | null => {
    const s = String(v ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const d = new Date(`${s}T12:00:00Z`);
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : null;
};

/**
 * Quem fica com a tarefa: um utilizador da empresa (pelo id) ou um nome
 * escrito à mão. Um nome que corresponde a uma só pessoa da reunião ou da
 * empresa fica ligado a ela, com o nome completo.
 */
async function responsavelDaTarefa(body: any, reuniao: any): Promise<{ responsavel: string; responsavel_id: string | null } | { erro: string }> {
    const pessoas = await AtaReuniaoService.pessoasDaReuniao(reuniao);
    const id = String(body.responsavel_id || '').trim();
    if (id) {
        const p = pessoas.find(x => x.perfil_id === id);
        if (!p) return { erro: 'Essa pessoa não pertence à empresa.' };
        return { responsavel: p.nome, responsavel_id: id };
    }
    const r = resolverResponsavel(body.responsavel, pessoas);
    return { responsavel: r.nome, responsavel_id: r.certo ? r.perfil_id : null };
}

/** O prazo: uma data (AAAA-MM-DD) ou, de clientes antigos, um texto como "15/01/2027" ou "sexta-feira". */
async function prazoDaTarefa(body: any, reuniao: any): Promise<{ prazo: string; prazo_data: string | null } | { erro: string } | null> {
    if (body.prazo_data !== undefined) {
        if (body.prazo_data === null || String(body.prazo_data).trim() === '') return { prazo: 'Sem prazo', prazo_data: null };
        const d = dataValida(body.prazo_data);
        if (!d) return { erro: 'A data do prazo não é válida.' };
        return { prazo: prazoEmTexto(d), prazo_data: d };
    }
    if (body.prazo === undefined) return null;
    const texto = String(body.prazo || '').trim();
    if (!texto || texto === 'Sem prazo') return { prazo: 'Sem prazo', prazo_data: null };
    const fuso = await fusoDaEmpresa(reuniao.empresa_id);
    const p = resolverPrazo(texto, dataNoFuso(new Date(reuniao.inicio_real || reuniao.data_hora), fuso));
    return p?.exata ? { prazo: prazoEmTexto(p.data), prazo_data: p.data } : { prazo: texto, prazo_data: null };
}

export const listarReunioes = async (req: Request, res: Response) => {
    try {
        const supabase = getSupabase(req);
        const empresa_id = (req as any).user?.empresa_id;
        const { data: reunioes, error } = await supabase.from('reunioes').select('*').eq('empresa_id', empresa_id).order('data_hora', { ascending: false });
        if (error) throw error;
        res.json({ success: true, reunioes });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

export const detalhesReuniao = async (req: Request, res: Response) => {
    try {
        const id = req.params.id;
        const supabase = getSupabase(req);
        const empresa_id = (req as any).user?.empresa_id;
        const { data: reuniao, error: rErr } = await supabase.from('reunioes').select('*').eq('id', id).eq('empresa_id', empresa_id).single();
        if (rErr || !reuniao) return res.status(404).json({ error: 'Reunião não encontrada' });

        const { data: tarefas } = await supabase.from('reunioes_tarefas').select('*').eq('reuniao_id', id).order('criado_em', { ascending: true });

        // Quem abre a reunião dentro do sistema é anfitrião: leva o token que
        // lhe dá direito a abrir a sala no nosso Jitsi (ver JitsiService).
        const daily_url = reuniao.estado !== 'Concluida' ? JitsiService.linkAnfitriao(reuniao.link_jitsi) : null;

        // Para o editor das tarefas: as pessoas a quem se pode atribuir e o
        // fuso da empresa (os prazos são dias no fuso dela).
        const [pessoas, fuso] = await Promise.all([AtaReuniaoService.pessoasDaReuniao(reuniao), fusoDaEmpresa(reuniao.empresa_id)]);

        res.json({ success: true, reuniao: { ...reuniao, daily_url }, tarefas: tarefas || [], pessoas, fuso });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

export const criarReuniao = async (req: Request, res: Response) => {
    try {
        const { titulo, data_hora, emails_convidados } = req.body;
        if (!titulo || !data_hora) {
            return res.status(400).json({ success: false, error: 'Título e data são obrigatórios' });
        }

        const supabase = getSupabase(req);
        const empresa_id = (req as any).user?.empresa_id;
        const { id: novaReuniaoId, linkJitsi } = await ReuniaoService.criarReuniaoRegistro(
            { empresa_id, titulo, data_hora, emails_convidados }, supabase
        );

        if (!process.env.FRONTEND_PUBLIC_URL) {
            console.warn('[reunioesController] FRONTEND_PUBLIC_URL não definida — os links de convite enviados por email vão ficar quebrados.');
        }
        const linkConvite = `${process.env.FRONTEND_PUBLIC_URL || ''}/reuniao/${novaReuniaoId}`;

        if (emails_convidados) {
            const listaEmails = emails_convidados.split(',').map((e: string) => e.trim()).filter((e: string) => e);
            for (const email of listaEmails) {
                const assunto = `Convite para Reunião: ${titulo}`;
                const corpo = `<div style="font-family:Arial,sans-serif">
                    <h2>Olá!</h2>
                    <p>Foi convidado(a) para a reunião <strong>${titulo}</strong>.</p>
                    <p><strong>Data/Hora:</strong> ${new Date(data_hora).toLocaleString('pt-PT')}</p>
                    <p><strong>Link da Reunião:</strong> <a href="${linkConvite}">${linkConvite}</a></p>
                    <br/>
                    <p>Atentamente,<br/>A sua equipa do BusinessOS</p>
                </div>`;

                await EmailService.enviarEmailPersonalizado(email, assunto, corpo, empresa_id, supabase).catch(e => {
                    console.error(`Falha ao enviar email para ${email}`, e);
                });
            }
        }

        res.json({ success: true, id: novaReuniaoId, link_jitsi: linkJitsi, link_convite: linkConvite });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

export const processarTranscricao = async (req: Request, res: Response) => {
    try {
        const id = req.params.id;
        const supabase = getSupabase(req);
        const empresa_id = (req as any).user?.empresa_id;

        // Confirma que esta reunião pertence mesmo à empresa de quem está a
        // pedir — sem isto, qualquer utilizador autenticado conseguia processar
        // e receber de volta a transcrição/resumo confidencial de uma reunião
        // de OUTRA empresa só por adivinhar o id.
        const { data: reuniaoDona } = await supabase.from('reunioes').select('id, link_jitsi').eq('id', id).eq('empresa_id', empresa_id).maybeSingle();
        if (!reuniaoDona) return res.status(404).json({ success: false, error: 'Reunião não encontrada' });

        // A reunião acabou: a sala fecha para todos (a chamada está noutro
        // separador e continuava aberta).
        await JitsiService.terminarSala(reuniaoDona.link_jitsi);

        // Fonte principal: as partes gravadas (microfone do anfitrião, som da
        // chamada, microfone dos convidados), com o nome de quem falou — ver
        // ReuniaoService.gerarAtaAPartirDeGravacoes. Se não houver nenhuma (ex:
        // falha de upload em todos os participantes), cai para os fragmentos de
        // legendas ao vivo do browser (webkitSpeechRecognition), como acontecia
        // antes desta gravação existir — nunca fica sem ata nenhuma se havia
        // alguma coisa captada.
        const gravada = await ReuniaoService.gerarAtaAPartirDeGravacoes(id, supabase);
        let transcricao = gravada?.texto || null;

        if (!transcricao) {
            const { data: fragmentos } = await supabase
                .from('reunioes_transcricoes')
                .select('participante_nome, fragmento, criado_em')
                .eq('reuniao_id', id)
                .order('criado_em', { ascending: true });

            const transcricaoFragmentos = (fragmentos || [])
                .map(f => `[${f.participante_nome}]: ${f.fragmento}`)
                .join('\n')
                .trim();
            transcricao = transcricaoFragmentos || 'Reunião sem transcrição disponível (nenhum áudio foi captado).';
        }

        await supabase.from('reunioes').update({ transcricao_raw: transcricao, estado: 'Concluida' }).eq('id', id).eq('empresa_id', empresa_id);

        // Quem esteve e a que horas (colunas da migração das atas; sem ela, a
        // ata faz-se na mesma, só sem a lista de presenças).
        if (gravada) {
            const { error: eP } = await supabase.from('reunioes').update({
                presencas: gravada.presencas,
                inicio_real: new Date(gravada.inicio).toISOString(),
                fim_real: new Date(gravada.fim).toISOString(),
            }).eq('id', id).eq('empresa_id', empresa_id);
            if (eP) console.warn('[Reuniões] Presenças não gravadas:', eP.message);
        }

        // A ata (gpt-5.5, português de Portugal), as tarefas com responsável e
        // data, e o número da ata. Depois, o PDF vai para os Documentos.
        const resultado = await AtaReuniaoService.gerar(id, transcricao, supabase);
        void AtaArquivoService.arquivar(id, 'Ata gerada a partir da gravação da reunião', quem(req));

        res.json({ success: true, ...resultado });
    } catch (error: any) {
        console.error('Erro ao processar transcrição:', error);
        res.status(500).json({ success: false, error: error.message });
    }
};

export const apagarReuniao = async (req: Request, res: Response) => {
    try {
        const id = req.params.id;
        const supabase = getSupabase(req);
        const empresa_id = (req as any).user?.empresa_id;

        let query = supabase.from('reunioes').delete().eq('id', id);
        if (empresa_id) query = query.eq('empresa_id', empresa_id);
        const { error } = await query;
        if (error) throw error;

        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

export const gerarAtaPdf = async (req: Request, res: Response) => {
    try {
        const id = req.params.id;
        const supabase = getSupabase(req);
        const empresa_id = (req as any).user?.empresa_id;

        const { data: reuniao } = await supabase.from('reunioes').select('id, resumo_ia, ata, ata_documento_id').eq('id', id).eq('empresa_id', empresa_id).maybeSingle();
        if (!reuniao) return res.status(404).json({ error: 'Reunião não encontrada' });

        const feito = await AtaArquivoService.pdf(id);
        if (!feito) return res.status(404).json({ error: 'Reunião não encontrada' });

        // Serve pelo mesmo caminho estático "/tmp" já usado por Proforma/Recibos
        // (o frontend faz window.open(pdf_path)); o nome leva uma parte
        // aleatória, para não se adivinhar.
        const fileName = `Ata_${id}_${crypto.randomBytes(8).toString('hex')}.pdf`;
        const dir = path.join(__dirname, '..', '..', 'tmp');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, fileName), feito.buffer);

        // Uma ata que ainda não está nos Documentos (ex: a empresa ligou o
        // módulo depois) entra agora.
        if (!reuniao.ata_documento_id && (reuniao.resumo_ia || reuniao.ata)) void AtaArquivoService.arquivar(id, 'Arquivo da ata', quem(req));

        res.json({ success: true, pdf_path: '/tmp/' + fileName });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

export const adicionarTarefa = async (req: Request, res: Response) => {
    try {
        const id = req.params.id;
        const descricao = String(req.body.descricao || '').trim();
        if (!descricao) {
            return res.status(400).json({ success: false, error: 'A descrição da tarefa é obrigatória.' });
        }

        const supabase = getSupabase(req);
        const empresa_id = (req as any).user?.empresa_id;

        // Confirma que a reunião é mesmo desta empresa antes de lhe associar
        // uma tarefa nova.
        const { data: reuniao } = await supabase.from('reunioes').select('id, empresa_id, data_hora, inicio_real, presencas').eq('id', id).eq('empresa_id', empresa_id).maybeSingle();
        if (!reuniao) return res.status(404).json({ success: false, error: 'Reunião não encontrada' });

        const resp = await responsavelDaTarefa(req.body, reuniao);
        if ('erro' in resp) return res.status(400).json({ success: false, error: resp.erro });
        const prazo = (await prazoDaTarefa(req.body, reuniao)) || { prazo: 'Sem prazo', prazo_data: null };
        if ('erro' in prazo) return res.status(400).json({ success: false, error: prazo.erro });
        const estado = req.body.estado === undefined ? 'Pendente' : String(req.body.estado);
        if (!ESTADOS_TAREFA.includes(estado)) return res.status(400).json({ success: false, error: 'Estado da tarefa inválido.' });

        const { data: novaTarefa, error } = await supabase.from('reunioes_tarefas').insert({
            empresa_id, reuniao_id: id, descricao, ...resp, ...prazo, estado, origem: 'manual', a_confirmar: false,
        }).select('*').single();
        if (error) throw error;

        AtaArquivoService.agendar(id, 'Plano de ação atualizado', quem(req));
        res.json({ success: true, tarefa: novaTarefa });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

/**
 * Corrige uma tarefa da ata (a que a IA tirou da conversa, ou uma criada à
 * mão). Uma tarefa corrigida fica: refazer a ata já não a substitui.
 */
export const editarTarefa = async (req: Request, res: Response) => {
    try {
        const { id, tarefaId } = req.params;
        const supabase = getSupabase(req);
        const empresa_id = (req as any).user?.empresa_id;

        const { data: reuniao } = await supabase.from('reunioes').select('id, empresa_id, data_hora, inicio_real, presencas').eq('id', id).eq('empresa_id', empresa_id).maybeSingle();
        if (!reuniao) return res.status(404).json({ success: false, error: 'Reunião não encontrada' });

        const mudar: Record<string, any> = {};
        if (req.body.descricao !== undefined) {
            const d = String(req.body.descricao || '').trim();
            if (!d) return res.status(400).json({ success: false, error: 'A descrição da tarefa é obrigatória.' });
            mudar.descricao = d;
        }
        if (req.body.responsavel !== undefined || req.body.responsavel_id !== undefined) {
            const resp = await responsavelDaTarefa(req.body, reuniao);
            if ('erro' in resp) return res.status(400).json({ success: false, error: resp.erro });
            Object.assign(mudar, resp);
        }
        const prazo = await prazoDaTarefa(req.body, reuniao);
        if (prazo && 'erro' in prazo) return res.status(400).json({ success: false, error: prazo.erro });
        if (prazo) Object.assign(mudar, prazo);
        if (req.body.estado !== undefined) {
            const estado = String(req.body.estado);
            if (!ESTADOS_TAREFA.includes(estado)) return res.status(400).json({ success: false, error: 'Estado da tarefa inválido.' });
            mudar.estado = estado;
        }
        // Quem corrige o responsável ou o prazo confirma-os.
        if (req.body.a_confirmar !== undefined) mudar.a_confirmar = !!req.body.a_confirmar;
        else if ('responsavel' in mudar || 'prazo' in mudar) mudar.a_confirmar = false;
        if (!Object.keys(mudar).length) return res.status(400).json({ success: false, error: 'Nada para alterar.' });

        const agora = new Date().toISOString();
        const { data: tarefa, error } = await supabase.from('reunioes_tarefas')
            .update({ ...mudar, empresa_id, editada_em: agora, atualizado_em: agora })
            .eq('id', tarefaId).eq('reuniao_id', id)
            .select('*').maybeSingle();
        if (error) throw error;
        if (!tarefa) return res.status(404).json({ success: false, error: 'Tarefa não encontrada' });

        // O estado (pendente, em curso, concluída) acompanha-se aqui; a ata
        // regista o plano de ação, e só esse vai para os Documentos.
        if (['descricao', 'responsavel', 'prazo', 'a_confirmar'].some(k => k in mudar)) AtaArquivoService.agendar(id, 'Plano de ação atualizado', quem(req));
        res.json({ success: true, tarefa });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

export const apagarTarefa = async (req: Request, res: Response) => {
    try {
        const { id, tarefaId } = req.params;
        const supabase = getSupabase(req);
        const empresa_id = (req as any).user?.empresa_id;

        const { data: reuniaoDona } = await supabase.from('reunioes').select('id').eq('id', id).eq('empresa_id', empresa_id).maybeSingle();
        if (!reuniaoDona) return res.status(404).json({ success: false, error: 'Reunião não encontrada' });

        const { error } = await supabase.from('reunioes_tarefas').delete().eq('id', tarefaId).eq('reuniao_id', id);
        if (error) throw error;

        AtaArquivoService.agendar(id, 'Plano de ação atualizado', quem(req));
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};
