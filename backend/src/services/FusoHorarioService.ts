/**
 * O fuso horário de cada empresa: é por ele que se escrevem as horas da ata e
 * se calculam os prazos das tarefas ("até sexta-feira").
 *
 * Fica nas definições da empresa (configuracoes_sistema, COMPANY_TIMEZONE).
 * Sem escolha feita, deduz-se do telefone ou da morada da empresa (+351 ou
 * Portugal → Lisboa; +244, Angola ou Luanda → Luanda). Sem pistas, Luanda,
 * que era o que se usava antes de haver esta escolha.
 */
export const FUSOS_SUPORTADOS = ['Europe/Lisbon', 'Atlantic/Azores', 'Atlantic/Madeira', 'Africa/Luanda', 'Africa/Maputo', 'Atlantic/Cape_Verde', 'Africa/Bissau', 'Africa/Sao_Tome'];
const POR_OMISSAO = 'Africa/Luanda';

export function fusoValido(fuso: unknown): fuso is string {
    if (typeof fuso !== 'string' || !fuso) return false;
    try {
        new Intl.DateTimeFormat('pt-PT', { timeZone: fuso });
        return true;
    } catch {
        return false;
    }
}

export function deduzirFuso(telefone: string, morada: string): string {
    const tel = String(telefone || '').replace(/[\s().-]/g, '');
    const mor = String(morada || '').toLowerCase();
    if (/^(\+|00)?351/.test(tel) || /portugal|lisboa|porto\b/.test(mor)) return 'Europe/Lisbon';
    if (/^(\+|00)?244/.test(tel) || /angola|luanda/.test(mor)) return 'Africa/Luanda';
    if (/^(\+|00)?258/.test(tel) || /mo[cç]ambique|maputo/.test(mor)) return 'Africa/Maputo';
    if (/^(\+|00)?238/.test(tel) || /cabo verde|praia\b/.test(mor)) return 'Atlantic/Cape_Verde';
    return POR_OMISSAO;
}

export async function fusoDaEmpresa(empresaId: string | null | undefined): Promise<string> {
    if (!empresaId) return POR_OMISSAO;
    try {
        const { supabase } = require('../lib/supabaseClient');
        const { data } = await supabase
            .from('configuracoes_sistema')
            .select('chave, valor')
            .eq('empresa_id', empresaId)
            .in('chave', ['COMPANY_TIMEZONE', 'COMPANY_PHONE', 'COMPANY_ADDRESS']);
        const c: Record<string, string> = {};
        (data || []).forEach((r: any) => { c[r.chave] = r.valor || ''; });
        if (fusoValido(c.COMPANY_TIMEZONE)) return c.COMPANY_TIMEZONE;
        return deduzirFuso(c.COMPANY_PHONE, c.COMPANY_ADDRESS);
    } catch {
        return POR_OMISSAO;
    }
}

/** A data (AAAA-MM-DD) de um instante, no fuso indicado. */
export function dataNoFuso(t: number | Date, fuso: string): string {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(t));
    const v = (k: string) => p.find(x => x.type === k)?.value || '';
    return `${v('year')}-${v('month')}-${v('day')}`;
}
