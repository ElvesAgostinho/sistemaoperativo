import { Request, Response } from 'express';
import { supabase } from '../lib/supabaseClient';
import { JitsiService } from '../services/JitsiService';

/**
 * Recebe do nosso Jitsi, em lotes, quem entra, quem sai e quem fala em cada
 * sala (infra/jitsi/mod_businessos_eventos.lua). A ata usa-os para pôr o nome
 * certo em cada fala e para a lista de presenças — ver ReuniaoService.
 *
 * Público, mas só aceita o que vem assinado pelo Jitsi. Se não conseguir
 * gravar, responde erro: o Jitsi guarda os eventos e volta a tentar.
 */
const TIPOS = new Set(['entrou', 'saiu', 'fala', 'nome', 'fim']);
const SALA_VALIDA = /^[a-z0-9][a-z0-9._-]{0,199}$/;
const DEZ_MINUTOS = 10 * 60 * 1000;

const texto = (v: unknown, max: number): string | null => {
    if (typeof v !== 'string') return null;
    const t = v.trim().slice(0, max);
    return t || null;
};

export const receberEventosJitsi = async (req: Request, res: Response) => {
    if (!JitsiService.assinaturaValida((req as any).rawBody, req.headers['x-businessos-assinatura'])) {
        return res.status(401).json({ success: false });
    }

    const { enviado_em, eventos } = req.body || {};
    if (typeof enviado_em !== 'number' || Math.abs(Date.now() - enviado_em) > DEZ_MINUTOS) {
        return res.status(400).json({ success: false, error: 'Lote fora de horas.' });
    }
    if (!Array.isArray(eventos) || eventos.length > 1000) {
        return res.status(400).json({ success: false, error: 'Lote inválido.' });
    }

    const linhas = eventos
        .filter((e: any) => e && SALA_VALIDA.test(String(e.sala)) && TIPOS.has(e.tipo) && Number.isFinite(e.t))
        .map((e: any) => {
            const participante = texto(e.participante, 100);
            return {
                sala: String(e.sala),
                tipo: e.tipo as string,
                participante,
                nome: texto(e.nome, 200),
                anfitriao: e.anfitriao === true,
                silencio: e.silencio === true,
                em: new Date(e.t).toISOString(),
                chave: `${e.sala}|${e.t}|${e.tipo}|${participante || ''}`,
                reuniao_id: null as string | null,
            };
        });
    if (!linhas.length) return res.json({ success: true, gravados: 0 });

    try {
        // A que reunião pertence cada sala.
        const salas = Array.from(new Set(linhas.map(l => l.sala)));
        const { data: reunioes } = await supabase.from('reunioes').select('id, jitsi_room_name').in('jitsi_room_name', salas);
        const porSala = new Map<string, string>();
        (reunioes || []).forEach((r: any) => porSala.set(String(r.jitsi_room_name).toLowerCase(), r.id));
        linhas.forEach(l => { l.reuniao_id = porSala.get(l.sala) || null; });

        const { error } = await supabase
            .from('reunioes_eventos_jitsi')
            .upsert(linhas, { onConflict: 'chave', ignoreDuplicates: true });
        if (error) throw error;

        res.json({ success: true, gravados: linhas.length });
    } catch (e: any) {
        console.error('[Jitsi] Eventos não gravados:', e?.message || e);
        res.status(503).json({ success: false });
    }
};
