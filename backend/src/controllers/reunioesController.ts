import { Request, Response } from 'express';
import { getSupabase } from '../lib/supabaseClient';
import { EmailService } from '../services/EmailService';
import { ReuniaoService } from '../services/ReuniaoService';
import { PdfService } from '../services/PdfService';
import { JitsiService } from '../services/JitsiService';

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

        const { data: tarefas, error: tErr } = await supabase.from('reunioes_tarefas').select('*').eq('reuniao_id', id);

        // Quem abre a reunião dentro do sistema é anfitrião: leva o token que
        // lhe dá direito a abrir a sala no nosso Jitsi (ver JitsiService).
        const daily_url = reuniao.estado !== 'Concluida' ? JitsiService.linkAnfitriao(reuniao.link_jitsi) : null;

        res.json({ success: true, reuniao: { ...reuniao, daily_url }, tarefas: tarefas || [] });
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

        const resultado = await ReuniaoService.gerarResumoIA(transcricao, id, supabase);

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

        const { data: reuniao, error: rErr } = await supabase.from('reunioes').select('*').eq('id', id).eq('empresa_id', empresa_id).single();
        if (rErr || !reuniao) return res.status(404).json({ error: 'Reunião não encontrada' });

        const { data: tarefas } = await supabase.from('reunioes_tarefas').select('descricao, responsavel, prazo').eq('reuniao_id', id).eq('empresa_id', empresa_id);

        const parseJsonArray = (v: any): string[] => {
            if (Array.isArray(v)) return v;
            if (typeof v === 'string') { try { const p = JSON.parse(v); return Array.isArray(p) ? p : []; } catch { return []; } }
            return [];
        };

        const filePath = await PdfService.gerarAtaPdf({
            id: reuniao.id,
            titulo: reuniao.titulo,
            data_hora: reuniao.data_hora,
            resumo_ia: reuniao.resumo_ia,
            pontos_altos: parseJsonArray(reuniao.pontos_altos),
            pontos_baixos: parseJsonArray(reuniao.pontos_baixos),
            recomendacoes: parseJsonArray(reuniao.recomendacoes),
        }, tarefas || [], empresa_id);

        // Serve pelo mesmo caminho estático "/tmp" já usado por Proforma/Recibos —
        // o frontend faz window.open(pdf_path) sem precisar de repetir o token de
        // autenticação no pedido do próprio ficheiro.
        const fileName = filePath.split(/[\\/]/).pop();
        res.json({ success: true, pdf_path: '/tmp/' + fileName });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

export const adicionarTarefa = async (req: Request, res: Response) => {
    try {
        const id = req.params.id;
        const { descricao, responsavel, prazo } = req.body;

        if (!descricao) {
            return res.status(400).json({ success: false, error: 'A descrição da tarefa é obrigatória.' });
        }

        const supabase = getSupabase(req);
        const empresa_id = (req as any).user?.empresa_id;

        // Confirma que a reunião é mesmo desta empresa antes de lhe associar
        // uma tarefa nova.
        const { data: reuniaoDona } = await supabase.from('reunioes').select('id').eq('id', id).eq('empresa_id', empresa_id).maybeSingle();
        if (!reuniaoDona) return res.status(404).json({ success: false, error: 'Reunião não encontrada' });

        const { data: novaTarefa, error } = await supabase.from('reunioes_tarefas').insert({
            empresa_id, reuniao_id: id,
            descricao: String(descricao).trim(),
            responsavel: String(responsavel || '').trim() || 'Não definido',
            prazo: String(prazo || '').trim() || 'Sem prazo',
        }).select('*').single();
        if (error) throw error;

        res.json({ success: true, tarefa: novaTarefa });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};

/** Corrige uma tarefa da ata (a que a IA tirou da conversa, ou uma criada à mão). */
export const editarTarefa = async (req: Request, res: Response) => {
    try {
        const { id, tarefaId } = req.params;
        const supabase = getSupabase(req);
        const empresa_id = (req as any).user?.empresa_id;

        const { data: reuniaoDona } = await supabase.from('reunioes').select('id').eq('id', id).eq('empresa_id', empresa_id).maybeSingle();
        if (!reuniaoDona) return res.status(404).json({ success: false, error: 'Reunião não encontrada' });

        const mudar: Record<string, string> = {};
        if (req.body.descricao !== undefined) {
            const d = String(req.body.descricao || '').trim();
            if (!d) return res.status(400).json({ success: false, error: 'A descrição da tarefa é obrigatória.' });
            mudar.descricao = d;
        }
        if (req.body.responsavel !== undefined) mudar.responsavel = String(req.body.responsavel || '').trim() || 'Não definido';
        if (req.body.prazo !== undefined) mudar.prazo = String(req.body.prazo || '').trim() || 'Sem prazo';

        const { data: tarefa, error } = await supabase.from('reunioes_tarefas')
            .update({ ...mudar, empresa_id })
            .eq('id', tarefaId).eq('reuniao_id', id)
            .select('*').maybeSingle();
        if (error) throw error;
        if (!tarefa) return res.status(404).json({ success: false, error: 'Tarefa não encontrada' });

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

        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
};
