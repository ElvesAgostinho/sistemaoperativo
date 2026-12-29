import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Printer, Plus, Pencil, Trash2, Check, X, ChevronDown, ChevronUp } from 'lucide-react';
import './AtaReuniao.css';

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
}

export interface TarefaAta {
    id: string | number;
    descricao: string;
    responsavel: string;
    prazo: string;
}

interface Props {
    reuniao: ReuniaoAta;
    tarefas: TarefaAta[];
    setTarefas: (t: TarefaAta[]) => void;
    onVoltar: () => void;
}

const api = (url: string, options: any = {}) => fetch(`${import.meta.env.VITE_API_URL}${url}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}), Authorization: `Bearer ${localStorage.getItem('os_auth_token')}` },
});

const lista = (v?: string): string[] => {
    try { const p = JSON.parse(v || '[]'); return Array.isArray(p) ? p.map(String).filter(s => s.trim()) : []; } catch { return []; }
};

// O prazo guarda-se como texto ("30/01/2027", ou o que a IA ouviu). O
// calendário do navegador trabalha em AAAA-MM-DD.
const paraISO = (prazo: string) => {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(prazo || '').trim());
    return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};
const deISO = (iso: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};
const semValor = (v: string, vazio: string) => !v || v.trim() === '' || v === vazio;

type Rascunho = { descricao: string; responsavel: string; prazoISO: string; prazoTexto: string };
const rascunhoDe = (t?: TarefaAta): Rascunho => ({
    descricao: t?.descricao || '',
    responsavel: t && !semValor(t.responsavel, 'Não definido') ? t.responsavel : '',
    prazoISO: t ? paraISO(t.prazo) : '',
    // Um prazo que não é data ("na próxima reunião") fica como estava, se não se mexer no calendário.
    prazoTexto: t && !paraISO(t.prazo) && !semValor(t.prazo, 'Sem prazo') ? t.prazo : '',
});

/**
 * A ata da reunião, como uma folha: resumo, pontos, recomendações e as tarefas
 * (com responsável e prazo) no mesmo documento, pronta a imprimir e a ler ao
 * grupo. As tarefas que se combinaram na conversa já vêm criadas pela IA;
 * aqui corrigem-se, apagam-se ou juntam-se outras.
 */
export default function AtaReuniao({ reuniao, tarefas, setTarefas, onVoltar }: Props) {
    const [verTranscricao, setVerTranscricao] = useState(false);
    const [editarId, setEditarId] = useState<string | number | 'nova' | null>(null);
    const [rascunho, setRascunho] = useState<Rascunho>(rascunhoDe());
    const [aGuardar, setAGuardar] = useState(false);

    const data = new Date(reuniao.data_hora);
    const dataLonga = data.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const hora = data.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });

    const falas = useMemo(() => String(reuniao.transcricao_raw || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        // "[10:02:13] [Nome]: texto" (com a hora, desde que a transcrição usa o
        // registo do Jitsi) ou "[Nome]: texto" (atas mais antigas).
        const m = /^(?:\[(\d{2}:\d{2}(?::\d{2})?)\]\s*)?\[([^\]]+)\]:\s*(.*)$/.exec(l);
        return m ? { hora: m[1] || '', quem: m[2], texto: m[3] } : { hora: '', quem: '', texto: l };
    }), [reuniao.transcricao_raw]);
    const intervenientes = Array.from(new Set(falas.map(f => f.quem).filter(Boolean)));
    const convidados = String(reuniao.emails_convidados || '').split(',').map(s => s.trim()).filter(Boolean);

    const paragrafos = String(reuniao.resumo_ia || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
    const seccoes: Array<{ titulo: string; itens: string[] }> = [
        { titulo: 'Pontos relevantes', itens: lista(reuniao.pontos_altos) },
        { titulo: 'Pontos de atenção', itens: lista(reuniao.pontos_baixos) },
        { titulo: 'Recomendações', itens: lista(reuniao.recomendacoes) },
    ].filter(s => s.itens.length > 0);
    const numTarefas = seccoes.length + 2;

    const comecarEdicao = (t?: TarefaAta) => {
        setRascunho(rascunhoDe(t));
        setEditarId(t ? t.id : 'nova');
    };

    const guardar = async () => {
        if (!rascunho.descricao.trim()) return;
        const corpo = {
            descricao: rascunho.descricao.trim(),
            responsavel: rascunho.responsavel.trim(),
            prazo: rascunho.prazoISO ? deISO(rascunho.prazoISO) : rascunho.prazoTexto.trim(),
        };
        setAGuardar(true);
        try {
            const nova = editarId === 'nova';
            const r = await api(nova ? `/api/reunioes/${reuniao.id}/tarefas` : `/api/reunioes/${reuniao.id}/tarefas/${editarId}`, {
                method: nova ? 'POST' : 'PUT',
                body: JSON.stringify(corpo),
            });
            const d = await r.json();
            if (!d.success) { alert('Não foi possível guardar a tarefa: ' + (d.error || 'erro desconhecido.')); return; }
            setTarefas(nova ? [...tarefas, d.tarefa] : tarefas.map(t => (t.id === editarId ? d.tarefa : t)));
            setEditarId(null);
        } catch {
            alert('Erro de rede ao guardar a tarefa.');
        } finally {
            setAGuardar(false);
        }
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

    const linhaEdicao = (n: number) => (
        <tr className="ata-linha-edicao">
            <td className="ata-n">{n}</td>
            <td colSpan={4}>
                <div className="ata-form">
                    <input
                        autoFocus
                        value={rascunho.descricao}
                        onChange={e => setRascunho({ ...rascunho, descricao: e.target.value })}
                        onKeyDown={e => { if (e.key === 'Enter') guardar(); if (e.key === 'Escape') setEditarId(null); }}
                        placeholder="O que há a fazer"
                        className="ata-form-descricao"
                    />
                    <input
                        value={rascunho.responsavel}
                        onChange={e => setRascunho({ ...rascunho, responsavel: e.target.value })}
                        onKeyDown={e => { if (e.key === 'Enter') guardar(); if (e.key === 'Escape') setEditarId(null); }}
                        placeholder="Responsável"
                    />
                    <input
                        type="date"
                        value={rascunho.prazoISO}
                        onChange={e => setRascunho({ ...rascunho, prazoISO: e.target.value, prazoTexto: '' })}
                        title={rascunho.prazoTexto ? `Prazo atual: ${rascunho.prazoTexto}` : 'Prazo'}
                    />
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

    const documento = (impressao: boolean) => (
        <article className="ata-doc">
            <header className="ata-topo">
                <span className="ata-etiqueta">Ata de reunião</span>
                <span className="ata-ref">{data.toLocaleDateString('pt-PT')}</span>
            </header>

            <h1 className="ata-titulo">{reuniao.titulo}</h1>

            <dl className="ata-ficha">
                <div><dt>Data</dt><dd className="ata-capitalizar">{dataLonga}</dd></div>
                <div><dt>Hora</dt><dd>{hora}</dd></div>
                {intervenientes.length > 0 && <div><dt>Intervenientes</dt><dd>{intervenientes.join(', ')}</dd></div>}
                {convidados.length > 0 && <div className="ata-ficha-larga"><dt>Convidados</dt><dd>{convidados.join(', ')}</dd></div>}
            </dl>

            <section className="ata-seccao">
                <h2><span className="ata-num">1.</span> Resumo</h2>
                {paragrafos.length > 0
                    ? paragrafos.map((p, i) => <p key={i}>{p}</p>)
                    : <p className="ata-vazio">Sem resumo — não foi captado áudio suficiente nesta reunião.</p>}
            </section>

            {seccoes.map((s, i) => (
                <section className="ata-seccao" key={s.titulo}>
                    <h2><span className="ata-num">{i + 2}.</span> {s.titulo}</h2>
                    <ul className="ata-lista">
                        {s.itens.map((item, j) => <li key={j}>{item}</li>)}
                    </ul>
                </section>
            ))}

            <section className="ata-seccao">
                <h2><span className="ata-num">{numTarefas}.</span> Tarefas e prazos</h2>
                {tarefas.length === 0 && editarId !== 'nova' ? (
                    <p className="ata-vazio">Não ficaram tarefas combinadas nesta reunião.</p>
                ) : (
                    <table className="ata-tabela">
                        <thead>
                            <tr>
                                <th className="ata-n">N.º</th>
                                <th>Tarefa</th>
                                <th>Responsável</th>
                                <th>Prazo</th>
                                {!impressao && <th className="ata-col-acoes" aria-label="Ações" />}
                            </tr>
                        </thead>
                        <tbody>
                            {tarefas.map((t, i) => (!impressao && editarId === t.id) ? (
                                <React.Fragment key={t.id}>{linhaEdicao(i + 1)}</React.Fragment>
                            ) : (
                                <tr key={t.id}>
                                    <td className="ata-n">{i + 1}</td>
                                    <td className="ata-descricao">{t.descricao}</td>
                                    <td>{semValor(t.responsavel, 'Não definido') ? <span className="ata-por-definir">Por definir</span> : t.responsavel}</td>
                                    <td className="ata-prazo">{semValor(t.prazo, 'Sem prazo') ? <span className="ata-por-definir">Sem prazo</span> : t.prazo}</td>
                                    {!impressao && (
                                        <td className="ata-col-acoes">
                                            <button type="button" className="ata-icone" title="Editar" onClick={() => comecarEdicao(t)} disabled={editarId !== null}><Pencil size={15} /></button>
                                            <button type="button" className="ata-icone ata-icone-apagar" title="Apagar" onClick={() => apagar(t)} disabled={editarId !== null}><Trash2 size={15} /></button>
                                        </td>
                                    )}
                                </tr>
                            ))}
                            {!impressao && editarId === 'nova' && linhaEdicao(tarefas.length + 1)}
                        </tbody>
                    </table>
                )}
                {!impressao && (
                    <div className="ata-tarefas-rodape">
                        {editarId === null && (
                            <button type="button" className="ata-btn ata-btn-texto" onClick={() => comecarEdicao()}>
                                <Plus size={16} /> Adicionar tarefa
                            </button>
                        )}
                        <span className="ata-nota">As tarefas combinadas na conversa são criadas automaticamente. Pode corrigi-las ou juntar outras.</span>
                    </div>
                )}
            </section>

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
                <span>Ata gerada pelo BusinessOS a partir da gravação da reunião.</span>
                <span>{reuniao.titulo} · {data.toLocaleDateString('pt-PT')}</span>
            </footer>
        </article>
    );

    return (
        <div className="ata-vista">
            <div className="ata-barra">
                <button type="button" className="ata-btn ata-btn-texto" onClick={onVoltar}>
                    <ArrowLeft size={17} /> Reuniões
                </button>
                <button type="button" className="ata-btn ata-btn-primario" onClick={() => window.print()}>
                    <Printer size={16} /> Imprimir
                </button>
            </div>

            <div className="ata-mesa">
                <div className="ata-folha">{documento(false)}</div>
            </div>

            {/* A cópia que vai para a impressora: só a folha, sem botões. */}
            {createPortal(<div className="ata-impressao">{documento(true)}</div>, document.body)}
        </div>
    );
}
