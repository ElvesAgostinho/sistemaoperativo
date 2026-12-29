import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Printer, Plus, Pencil, Trash2, Check, X, ChevronDown, ChevronUp, FileDown, FolderOpen } from 'lucide-react';
import { irPara } from '../../lib/navegacao';
import './AtaReuniao.css';

export interface PontoAta { titulo: string; discussao: string; deliberacoes: string[] }

/** A ata estruturada (versão 2), como a escreve o backend (AtaReuniaoService). */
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
    fuso?: string;
}

export interface PresencaAta { nome: string; papel: 'Anfitrião' | 'Equipa' | 'Convidado' | string; entrou?: number | null; saiu?: number | null }

export interface ReuniaoAta {
    id: string;
    titulo: string;
    data_hora: string;
    emails_convidados?: string;
    transcricao_raw?: string;
    resumo_ia?: string;
    pontos_altos?: string;
    pontos_baixos?: string;
    recomendacoes?: string;
    ata?: AtaEstruturada | null;
    ata_numero?: number | null;
    ata_ano?: number | null;
    presencas?: PresencaAta[] | null;
    inicio_real?: string | null;
    fim_real?: string | null;
    ata_documento_id?: string | null;
}

export interface TarefaAta {
    id: string | number;
    descricao: string;
    responsavel: string;
    prazo: string;
    prazo_data?: string | null;
    responsavel_id?: string | null;
    estado?: string | null;
    a_confirmar?: boolean | null;
    citacao?: string | null;
}

export interface PessoaAta { nome: string; perfil_id: string | null; papel: string }

interface Props {
    reuniao: ReuniaoAta;
    tarefas: TarefaAta[];
    setTarefas: (t: TarefaAta[]) => void;
    pessoas?: PessoaAta[];
    fuso?: string;
    onVoltar: () => void;
    onPdf?: () => void;
    pdfAGerar?: boolean;
}

const ESTADOS = ['Pendente', 'Em curso', 'Concluída'];

const api = (url: string, options: RequestInit = {}) => fetch(`${import.meta.env.VITE_API_URL}${url}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}), Authorization: `Bearer ${localStorage.getItem('os_auth_token')}` },
});

const lista = (v?: string): string[] => {
    try { const p = JSON.parse(v || '[]'); return Array.isArray(p) ? p.map(String).filter(s => s.trim()) : []; } catch { return []; }
};

const paraISO = (prazo: string) => {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(prazo || '').trim());
    return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};
const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const semValor = (v: string | null | undefined, vazio: string) => !v || v.trim() === '' || v === vazio;
const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();

type Rascunho = { descricao: string; responsavel: string; prazoISO: string; prazoTexto: string; estado: string };
const rascunhoDe = (t?: TarefaAta): Rascunho => ({
    descricao: t?.descricao || '',
    responsavel: t && !semValor(t.responsavel, 'Não definido') ? t.responsavel : '',
    prazoISO: t ? (t.prazo_data || paraISO(t.prazo)) : '',
    // Um prazo que não é data ("na próxima reunião") fica como estava, se não se mexer no calendário.
    prazoTexto: t && !t.prazo_data && !paraISO(t.prazo) && !semValor(t.prazo, 'Sem prazo') ? t.prazo : '',
    estado: t?.estado || 'Pendente',
});

/**
 * A ata da reunião, como uma folha: numerada, com presenças, ordem de
 * trabalhos, o que se discutiu e deliberou em cada ponto, o plano de ação
 * (quem faz o quê e até quando) e o encerramento. As tarefas combinadas na
 * conversa já vêm criadas, com o responsável e a data; aqui corrigem-se,
 * acompanham-se (pendente, em curso, concluída) ou juntam-se outras.
 *
 * Atas antigas (sem a estrutura nova) mostram o resumo e os pontos que têm.
 */
export default function AtaReuniao({ reuniao, tarefas, setTarefas, pessoas = [], fuso, onVoltar, onPdf, pdfAGerar }: Props) {
    const [verTranscricao, setVerTranscricao] = useState(false);
    const [editarId, setEditarId] = useState<string | number | 'nova' | null>(null);
    const [rascunho, setRascunho] = useState<Rascunho>(rascunhoDe());
    const [aGuardar, setAGuardar] = useState(false);

    const ata = reuniao.ata && reuniao.ata.versao === 2 ? reuniao.ata : null;
    const zona = fuso || ata?.fuso || undefined;
    const inicio = new Date(reuniao.inicio_real || reuniao.data_hora);
    const fim = reuniao.fim_real ? new Date(reuniao.fim_real) : null;
    const hora = (d: Date) => d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zona });
    const dataLonga = inicio.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: zona });
    const dataNumerica = inicio.toLocaleDateString('pt-PT', { timeZone: zona });
    const hoje = new Date().toLocaleDateString('en-CA', { timeZone: zona });
    const numero = reuniao.ata_numero ? `${reuniao.ata_numero}/${reuniao.ata_ano || inicio.getFullYear()}` : null;
    const presencas = Array.isArray(reuniao.presencas) ? reuniao.presencas : [];
    const presidente = presencas.find(p => p.papel === 'Anfitrião')?.nome || null;

    const falas = useMemo(() => String(reuniao.transcricao_raw || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        // "[10:02:13] [Nome]: texto" (com a hora, desde que a transcrição usa o
        // registo do Jitsi) ou "[Nome]: texto" (atas mais antigas).
        const m = /^(?:\[(\d{2}:\d{2}(?::\d{2})?)\]\s*)?\[([^\]]+)\]:\s*(.*)$/.exec(l);
        return m ? { hora: m[1] || '', quem: m[2], texto: m[3] } : { hora: '', quem: '', texto: l };
    }), [reuniao.transcricao_raw]);
    const intervenientes = Array.from(new Set(falas.map(f => f.quem).filter(Boolean)));
    const convidados = String(reuniao.emails_convidados || '').split(',').map(s => s.trim()).filter(Boolean);

    const resumo = ata ? ata.resumo : String(reuniao.resumo_ia || '');
    const paragrafos = (t: string) => String(t || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);

    const comecarEdicao = (t?: TarefaAta) => {
        setRascunho(rascunhoDe(t));
        setEditarId(t ? t.id : 'nova');
    };

    const gravar = async (id: string | number | 'nova', corpo: Record<string, unknown>) => {
        const nova = id === 'nova';
        const r = await api(nova ? `/api/reunioes/${reuniao.id}/tarefas` : `/api/reunioes/${reuniao.id}/tarefas/${id}`, {
            method: nova ? 'POST' : 'PUT',
            body: JSON.stringify(corpo),
        });
        const d = await r.json();
        if (!d.success) { alert('Não foi possível guardar a tarefa: ' + (d.error || 'erro desconhecido.')); return null; }
        setTarefas(nova ? [...tarefas, d.tarefa] : tarefas.map(t => (t.id === id ? d.tarefa : t)));
        return d.tarefa as TarefaAta;
    };

    const guardar = async () => {
        if (!rascunho.descricao.trim() || editarId === null) return;
        // Uma pessoa da lista vai pelo id (fica ligada ao utilizador); outro nome vai como foi escrito.
        const nome = rascunho.responsavel.trim();
        const pessoa = pessoas.find(p => p.perfil_id && normalizar(p.nome) === normalizar(nome));
        const corpo: Record<string, unknown> = {
            descricao: rascunho.descricao.trim(),
            ...(pessoa ? { responsavel_id: pessoa.perfil_id } : { responsavel: nome }),
            estado: rascunho.estado,
        };
        if (rascunho.prazoISO) corpo.prazo_data = rascunho.prazoISO;
        else if (!rascunho.prazoTexto) corpo.prazo_data = null;
        setAGuardar(true);
        try {
            if (await gravar(editarId, corpo)) setEditarId(null);
        } catch {
            alert('Erro de rede ao guardar a tarefa.');
        } finally {
            setAGuardar(false);
        }
    };

    const mudarEstado = async (t: TarefaAta, estado: string) => {
        try { await gravar(t.id, { estado }); } catch { alert('Erro de rede ao guardar a tarefa.'); }
    };

    const apagar = async (t: TarefaAta) => {
        if (!window.confirm(`Apagar a tarefa "${t.descricao}"?`)) return;
        try {
            const r = await api(`/api/reunioes/${reuniao.id}/tarefas/${t.id}`, { method: 'DELETE' });
            const d = await r.json();
            if (!d.success) { alert('Não foi possível apagar a tarefa: ' + (d.error || 'erro desconhecido.')); return; }
            setTarefas(tarefas.filter(x => x.id !== t.id));
        } catch {
            alert('Erro de rede ao apagar a tarefa.');
        }
    };

    const teclas = (e: React.KeyboardEvent) => { if (e.key === 'Enter') guardar(); if (e.key === 'Escape') setEditarId(null); };

    const linhaEdicao = (n: number) => (
        <tr className="ata-linha-edicao">
            <td className="ata-n">{n}</td>
            <td colSpan={5}>
                <div className="ata-form">
                    <input
                        autoFocus
                        value={rascunho.descricao}
                        onChange={e => setRascunho({ ...rascunho, descricao: e.target.value })}
                        onKeyDown={teclas}
                        placeholder="O que há a fazer (ex.: Enviar a proposta ao cliente)"
                        className="ata-form-descricao"
                    />
                    <input
                        list={`ata-pessoas-${reuniao.id}`}
                        value={rascunho.responsavel}
                        onChange={e => setRascunho({ ...rascunho, responsavel: e.target.value })}
                        onKeyDown={teclas}
                        placeholder="Responsável"
                    />
                    <datalist id={`ata-pessoas-${reuniao.id}`}>
                        {pessoas.map(p => <option key={p.nome} value={p.nome}>{p.papel === 'Anfitrião' ? 'Presidência' : p.papel === 'Equipa' ? 'Equipa' : 'Convidado'}</option>)}
                    </datalist>
                    <input
                        type="date"
                        value={rascunho.prazoISO}
                        onChange={e => setRascunho({ ...rascunho, prazoISO: e.target.value, prazoTexto: '' })}
                        title={rascunho.prazoTexto ? `Prazo atual: ${rascunho.prazoTexto}` : 'Prazo'}
                        aria-label="Prazo"
                    />
                    <select value={rascunho.estado} onChange={e => setRascunho({ ...rascunho, estado: e.target.value })} aria-label="Estado">
                        {ESTADOS.map(s => <option key={s}>{s}</option>)}
                    </select>
                    <div className="ata-form-botoes">
                        <button type="button" className="ata-btn ata-btn-primario" onClick={guardar} disabled={aGuardar || !rascunho.descricao.trim()}>
                            <Check size={15} /> {aGuardar ? 'A guardar...' : 'Guardar'}
                        </button>
                        <button type="button" className="ata-btn ata-btn-texto" onClick={() => setEditarId(null)} disabled={aGuardar}>
                            <X size={15} /> Cancelar
                        </button>
                    </div>
                </div>
                {rascunho.prazoTexto && !rascunho.prazoISO && (
                    <div className="ata-form-nota">Prazo atual: “{rascunho.prazoTexto}”. Escolha uma data no calendário para o substituir.</div>
                )}
            </td>
        </tr>
    );

    const prazoDe = (t: TarefaAta) => {
        if (t.prazo_data) return dataCurta(t.prazo_data);
        return semValor(t.prazo, 'Sem prazo') ? null : t.prazo;
    };

    // ─── As secções, numeradas pela ordem em que aparecem ───────────────────
    type Seccao = { chave: string; titulo: string; corpo: React.ReactNode };

    const tabelaPresencas = (
        <table className="ata-tabela ata-tabela-presencas">
            <thead><tr><th>Nome</th><th>Qualidade</th><th>Entrada</th><th>Saída</th></tr></thead>
            <tbody>
                {presencas.map(p => (
                    <tr key={p.nome}>
                        <td>{p.nome}</td>
                        <td>{p.papel === 'Anfitrião' ? 'Presidência' : p.papel === 'Equipa' ? 'Equipa da empresa' : 'Convidado'}</td>
                        <td className="ata-prazo">{p.entrou ? hora(new Date(p.entrou)) : '—'}</td>
                        <td className="ata-prazo">{p.saiu ? hora(new Date(p.saiu)) : '—'}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );

    const planoDeAcao = (impressao: boolean) => (
        <>
            {tarefas.length === 0 && editarId !== 'nova' ? (
                <p className="ata-vazio">Não ficaram ações atribuídas nesta reunião.</p>
            ) : (
                <table className="ata-tabela">
                    <thead>
                        <tr>
                            <th className="ata-n">N.º</th>
                            <th>Ação</th>
                            <th>Responsável</th>
                            <th>Prazo</th>
                            {!impressao && <th>Estado</th>}
                            {!impressao && <th className="ata-col-acoes" aria-label="Ações" />}
                        </tr>
                    </thead>
                    <tbody>
                        {tarefas.map((t, i) => {
                            if (!impressao && editarId === t.id) return <React.Fragment key={t.id}>{linhaEdicao(i + 1)}</React.Fragment>;
                            const prazo = prazoDe(t);
                            const estado = t.estado || 'Pendente';
                            const atrasada = !!t.prazo_data && t.prazo_data < hoje && estado !== 'Concluída';
                            return (
                                <tr key={t.id} className={estado === 'Concluída' && !impressao ? 'ata-tarefa-feita' : undefined}>
                                    <td className="ata-n">{i + 1}</td>
                                    <td className="ata-descricao">
                                        {t.descricao}{impressao && t.a_confirmar ? ' *' : ''}
                                        {!impressao && t.citacao && <span className="ata-citacao" title="O que se disse na reunião">“{t.citacao}”</span>}
                                    </td>
                                    <td>
                                        {semValor(t.responsavel, 'Não definido') ? <span className="ata-por-definir">Por definir</span> : t.responsavel}
                                    </td>
                                    <td className="ata-prazo">
                                        {prazo || <span className="ata-por-definir">Sem prazo</span>}
                                        {!impressao && atrasada && <span className="ata-selo ata-selo-atraso">Em atraso</span>}
                                    </td>
                                    {!impressao && (
                                        <td>
                                            <select className={`ata-estado ata-estado-${estado === 'Concluída' ? 'feita' : estado === 'Em curso' ? 'curso' : 'pendente'}`} value={estado} onChange={e => mudarEstado(t, e.target.value)} disabled={editarId !== null} aria-label="Estado da tarefa">
                                                {ESTADOS.map(s => <option key={s}>{s}</option>)}
                                            </select>
                                            {t.a_confirmar && <span className="ata-selo" title="O responsável ou o prazo foram deduzidos da conversa. Edite a tarefa para os confirmar.">A confirmar</span>}
                                        </td>
                                    )}
                                    {!impressao && (
                                        <td className="ata-col-acoes">
                                            <button type="button" className="ata-icone" title="Editar" onClick={() => comecarEdicao(t)} disabled={editarId !== null}><Pencil size={15} /></button>
                                            <button type="button" className="ata-icone ata-icone-apagar" title="Apagar" onClick={() => apagar(t)} disabled={editarId !== null}><Trash2 size={15} /></button>
                                        </td>
                                    )}
                                </tr>
                            );
                        })}
                        {!impressao && editarId === 'nova' && linhaEdicao(tarefas.length + 1)}
                    </tbody>
                </table>
            )}
            {impressao && tarefas.some(t => t.a_confirmar) && (
                <p className="ata-nota">* Responsável ou prazo deduzido da conversa: a confirmar com os intervenientes.</p>
            )}
            {!impressao && (
                <div className="ata-tarefas-rodape">
                    {editarId === null && (
                        <button type="button" className="ata-btn ata-btn-texto" onClick={() => comecarEdicao()}>
                            <Plus size={16} /> Adicionar ação
                        </button>
                    )}
                    <span className="ata-nota">As ações combinadas na conversa são criadas com o responsável e a data. Corrija o que estiver “a confirmar”.</span>
                </div>
            )}
        </>
    );

    const marcas = (itens: string[]) => <ul className="ata-lista">{itens.map((item, j) => <li key={j}>{item}</li>)}</ul>;

    const seccoes = (impressao: boolean): Seccao[] => {
        const s: Seccao[] = [];
        if (presencas.length) s.push({ chave: 'presencas', titulo: 'Presenças', corpo: tabelaPresencas });
        if (ata) {
            if (ata.ordem_trabalhos.length) s.push({
                chave: 'ordem', titulo: 'Ordem de trabalhos',
                corpo: <ol className="ata-ordem">{ata.ordem_trabalhos.map((p, i) => <li key={i}><span className="ata-ponto-n">Ponto {i + 1}.</span> {p.titulo}</li>)}</ol>,
            });
            if (resumo) s.push({ chave: 'sumario', titulo: 'Sumário', corpo: paragrafos(resumo).map((p, i) => <p key={i}>{p}</p>) });
            if (ata.ordem_trabalhos.length) s.push({
                chave: 'desenvolvimento', titulo: 'Desenvolvimento dos trabalhos',
                corpo: ata.ordem_trabalhos.map((p, i) => (
                    <div className="ata-ponto" key={i}>
                        <h3>Ponto {i + 1}. {p.titulo}</h3>
                        {paragrafos(p.discussao).map((x, j) => <p key={j}>{x}</p>)}
                        {p.deliberacoes.length > 0 && (
                            <div className="ata-deliberacoes">
                                <span className="ata-deliberacoes-titulo">{p.deliberacoes.length === 1 ? 'Deliberação' : 'Deliberações'}</span>
                                {marcas(p.deliberacoes)}
                            </div>
                        )}
                    </div>
                )),
            });
        } else {
            s.push({
                chave: 'resumo', titulo: 'Resumo',
                corpo: paragrafos(resumo).length
                    ? paragrafos(resumo).map((p, i) => <p key={i}>{p}</p>)
                    : <p className="ata-vazio">Sem resumo — não foi captado áudio suficiente nesta reunião.</p>,
            });
        }
        s.push({ chave: 'plano', titulo: 'Plano de ação', corpo: planoDeAcao(impressao) });

        const outros: Array<[string, string, string[]]> = ata
            ? [['relevantes', 'Pontos relevantes', ata.pontos_relevantes], ['atencao', 'Pontos de atenção', ata.pontos_atencao], ['recomendacoes', 'Recomendações', ata.recomendacoes], ['pendentes', 'Assuntos pendentes', ata.assuntos_pendentes]]
            : [['relevantes', 'Pontos relevantes', lista(reuniao.pontos_altos)], ['atencao', 'Pontos de atenção', lista(reuniao.pontos_baixos)], ['recomendacoes', 'Recomendações', lista(reuniao.recomendacoes)]];
        for (const [chave, titulo, itens] of outros) if (itens.length) s.push({ chave, titulo, corpo: marcas(itens) });

        const pr = ata?.proxima_reuniao;
        if (pr?.combinada) {
            const quando = pr.data ? `${dataCurta(pr.data)}${pr.hora ? `, às ${pr.hora.replace(':', 'h')}` : ''}` : 'Data a combinar';
            s.push({ chave: 'proxima', titulo: 'Próxima reunião', corpo: <p>{quando}.{pr.nota ? ` ${pr.nota}` : ''}</p> });
        }
        return s;
    };

    const documento = (impressao: boolean) => (
        <article className="ata-doc">
            <header className="ata-topo">
                <span className="ata-etiqueta">{numero ? `Ata n.º ${numero}` : 'Ata de reunião'}</span>
                <span className="ata-ref">{dataNumerica}</span>
            </header>

            <h1 className="ata-titulo">{ata?.titulo || reuniao.titulo}</h1>

            <dl className="ata-ficha">
                <div><dt>Data</dt><dd className="ata-capitalizar">{dataLonga}</dd></div>
                <div><dt>Hora</dt><dd>{fim ? `${hora(inicio)} – ${hora(fim)}` : hora(inicio)}</dd></div>
                <div><dt>Local</dt><dd>Videoconferência</dd></div>
                {presidente && <div><dt>Presidência</dt><dd>{presidente}</dd></div>}
                {!presencas.length && intervenientes.length > 0 && <div className="ata-ficha-larga"><dt>Intervenientes</dt><dd>{intervenientes.join(', ')}</dd></div>}
                {!presencas.length && convidados.length > 0 && <div className="ata-ficha-larga"><dt>Convidados</dt><dd>{convidados.join(', ')}</dd></div>}
            </dl>

            {seccoes(impressao).map((s, i) => (
                <section className="ata-seccao" key={s.chave}>
                    <h2><span className="ata-num">{i + 1}.</span> {s.titulo}</h2>
                    {s.corpo}
                </section>
            ))}

            {ata && (
                <section className="ata-seccao ata-encerramento">
                    <h2>Encerramento</h2>
                    <p>Nada mais havendo a tratar, {fim ? `foi encerrada a reunião pelas ${hora(fim).replace(':', 'h')}` : 'foi encerrada a reunião'}, da qual se lavrou a presente ata que, depois de lida e aprovada, vai ser assinada.</p>
                    <div className="ata-assinaturas">
                        <div><span className="ata-assinatura-linha" />{presidente ? 'A Presidência' : 'O Responsável'}{presidente && <strong>{presidente}</strong>}</div>
                        <div><span className="ata-assinatura-linha" />O Secretariado</div>
                    </div>
                </section>
            )}

            {falas.length > 0 && (!impressao || verTranscricao) && (
                <section className="ata-seccao ata-seccao-transcricao">
                    {!impressao && (
                        <button type="button" className="ata-transcricao-botao" onClick={() => setVerTranscricao(v => !v)}>
                            {verTranscricao ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                            {verTranscricao ? 'Esconder a transcrição' : 'Ver a transcrição completa'}
                            <span className="ata-nota"> · {falas.length} {falas.length === 1 ? 'fala' : 'falas'}</span>
                        </button>
                    )}
                    {verTranscricao && (
                        <>
                            {impressao && <h2>Anexo — Transcrição</h2>}
                            <div className="ata-transcricao">
                                {falas.map((f, i) => (
                                    <div className="ata-fala" key={i}>
                                        <span className="ata-fala-quem">{f.quem}{f.hora && <span className="ata-fala-hora">{f.hora}</span>}</span>
                                        <span>{f.texto}</span>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </section>
            )}

            <footer className="ata-rodape">
                <span>Ata redigida pelo BusinessOS a partir da gravação da reunião.</span>
                <span>{numero ? `Ata n.º ${numero} · ` : ''}{dataNumerica}</span>
            </footer>
        </article>
    );

    return (
        <div className="ata-vista">
            <div className="ata-barra">
                <button type="button" className="ata-btn ata-btn-texto" onClick={onVoltar}>
                    <ArrowLeft size={17} /> Reuniões
                </button>
                <div className="ata-barra-acoes">
                    {reuniao.ata_documento_id && (
                        <button type="button" className="ata-btn ata-btn-texto" onClick={() => irPara('documentos', { doc: String(reuniao.ata_documento_id) })} title="Abrir a ata no módulo de Documentos">
                            <FolderOpen size={16} /> Nos Documentos
                        </button>
                    )}
                    {onPdf && (
                        <button type="button" className="ata-btn ata-btn-contorno" onClick={onPdf} disabled={pdfAGerar}>
                            <FileDown size={16} /> {pdfAGerar ? 'A gerar...' : 'PDF'}
                        </button>
                    )}
                    <button type="button" className="ata-btn ata-btn-primario" onClick={() => window.print()}>
                        <Printer size={16} /> Imprimir
                    </button>
                </div>
            </div>

            <div className="ata-mesa">
                <div className="ata-folha">{documento(false)}</div>
            </div>

            {/* A cópia que vai para a impressora: só a folha, sem botões. */}
            {createPortal(<div className="ata-impressao">{documento(true)}</div>, document.body)}
        </div>
    );
}
