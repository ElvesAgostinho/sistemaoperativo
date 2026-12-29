-- Migração: atas de reunião profissionais.
--
-- 1. Quem entra, quem sai e quem fala em cada chamada, enviado pelo nosso
--    Jitsi (meet.topconsultores.pt). É com isto que a ata põe o nome certo
--    em cada fala, e a lista de presenças com as horas de entrada e saída.
-- 2. A ata numerada por empresa e por ano (Ata n.º 3/2027), com a estrutura
--    formal guardada, e ligada ao documento arquivado no módulo Documentos.
-- 3. Tarefas com o responsável ligado a um utilizador da empresa e o prazo
--    como data a sério (antes era só texto).
--
-- O fuso horário de cada empresa fica nas definições da empresa
-- (configuracoes_sistema, chave COMPANY_TIMEZONE); não precisa de coluna.
--
-- Rode este ficheiro manualmente no SQL Editor do Supabase. Pode correr-se
-- mais do que uma vez sem estragar nada.

-- ─── 1. Eventos do Jitsi ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.reunioes_eventos_jitsi (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sala text NOT NULL,                              -- nome da sala no Jitsi (reunioes.jitsi_room_name)
    reuniao_id uuid REFERENCES public.reunioes(id) ON DELETE CASCADE,
    tipo text NOT NULL,                              -- 'entrou' | 'saiu' | 'fala' | 'nome' | 'fim'
    participante text,                               -- identificador da pessoa nesta chamada
    nome text,                                       -- o nome que a pessoa tem no Jitsi
    anfitriao boolean NOT NULL DEFAULT false,        -- entrou com o link de anfitrião (do BusinessOS)
    silencio boolean NOT NULL DEFAULT false,
    em timestamp with time zone NOT NULL,            -- hora do servidor do Jitsi
    chave text NOT NULL,                             -- sala|hora|tipo|participante: um lote reenviado não duplica
    criado_em timestamp with time zone DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS reunioes_eventos_jitsi_chave_idx ON public.reunioes_eventos_jitsi (chave);
CREATE INDEX IF NOT EXISTS reunioes_eventos_jitsi_sala_em_idx ON public.reunioes_eventos_jitsi (sala, em);
CREATE INDEX IF NOT EXISTS reunioes_eventos_jitsi_reuniao_idx ON public.reunioes_eventos_jitsi (reuniao_id);

-- Sem políticas: só o backend (service role) lê e escreve aqui.
ALTER TABLE public.reunioes_eventos_jitsi ENABLE ROW LEVEL SECURITY;

-- ─── 2. A ata ────────────────────────────────────────────────────────────────
ALTER TABLE public.reunioes ADD COLUMN IF NOT EXISTS ata_numero integer;
ALTER TABLE public.reunioes ADD COLUMN IF NOT EXISTS ata_ano integer;
ALTER TABLE public.reunioes ADD COLUMN IF NOT EXISTS ata jsonb;                    -- ordem de trabalhos, deliberações, encerramento…
ALTER TABLE public.reunioes ADD COLUMN IF NOT EXISTS presencas jsonb;              -- quem esteve, papel, entrada e saída
ALTER TABLE public.reunioes ADD COLUMN IF NOT EXISTS inicio_real timestamp with time zone;
ALTER TABLE public.reunioes ADD COLUMN IF NOT EXISTS fim_real timestamp with time zone;
ALTER TABLE public.reunioes ADD COLUMN IF NOT EXISTS ata_documento_id uuid;        -- o PDF arquivado em Documentos

CREATE UNIQUE INDEX IF NOT EXISTS reunioes_ata_numero_unico
    ON public.reunioes (empresa_id, ata_ano, ata_numero)
    WHERE ata_numero IS NOT NULL;

-- Dá à reunião o número de ata seguinte do ano, uma única vez (se já tiver
-- número, devolve o que tem). O bloqueio evita duas atas com o mesmo número
-- quando duas reuniões terminam ao mesmo tempo.
CREATE OR REPLACE FUNCTION public.reunioes_numerar_ata(p_reuniao uuid, p_ano integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_empresa uuid;
    v_numero integer;
BEGIN
    SELECT empresa_id, ata_numero INTO v_empresa, v_numero FROM public.reunioes WHERE id = p_reuniao FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF v_numero IS NOT NULL THEN RETURN v_numero; END IF;

    PERFORM pg_advisory_xact_lock(hashtext('ata:' || coalesce(v_empresa::text, '-') || ':' || p_ano::text));

    SELECT coalesce(max(ata_numero), 0) + 1 INTO v_numero
      FROM public.reunioes
     WHERE empresa_id IS NOT DISTINCT FROM v_empresa AND ata_ano = p_ano;

    UPDATE public.reunioes SET ata_numero = v_numero, ata_ano = p_ano WHERE id = p_reuniao;
    RETURN v_numero;
END;
$$;

REVOKE ALL ON FUNCTION public.reunioes_numerar_ata(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reunioes_numerar_ata(uuid, integer) TO service_role;

-- ─── 3. Tarefas ──────────────────────────────────────────────────────────────
ALTER TABLE public.reunioes_tarefas ADD COLUMN IF NOT EXISTS prazo_data date;
ALTER TABLE public.reunioes_tarefas ADD COLUMN IF NOT EXISTS responsavel_id uuid REFERENCES public.perfis(id) ON DELETE SET NULL;
ALTER TABLE public.reunioes_tarefas ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'Pendente';      -- 'Pendente' | 'Em curso' | 'Concluída'
ALTER TABLE public.reunioes_tarefas ADD COLUMN IF NOT EXISTS a_confirmar boolean NOT NULL DEFAULT false;   -- a IA não teve a certeza do responsável ou do prazo
ALTER TABLE public.reunioes_tarefas ADD COLUMN IF NOT EXISTS citacao text;                                 -- a frase da reunião de onde saiu a tarefa
ALTER TABLE public.reunioes_tarefas ADD COLUMN IF NOT EXISTS atualizado_em timestamp with time zone DEFAULT now();
-- 'ia' = tirada da conversa pela IA; 'manual' = criada à mão (as antigas ficam
-- como manuais). Ao refazer a ata, só saem as da IA que ninguém corrigiu.
ALTER TABLE public.reunioes_tarefas ADD COLUMN IF NOT EXISTS origem text NOT NULL DEFAULT 'manual';
ALTER TABLE public.reunioes_tarefas ADD COLUMN IF NOT EXISTS editada_em timestamp with time zone;

CREATE INDEX IF NOT EXISTS reunioes_tarefas_responsavel_idx ON public.reunioes_tarefas (responsavel_id) WHERE responsavel_id IS NOT NULL;
