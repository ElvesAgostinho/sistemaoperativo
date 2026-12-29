import React, { useState, useEffect, useMemo } from 'react';
import { Video, Calendar, Clock, Link as LinkIcon, UserPlus, Play, FileText, Trash2, Download, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import MeetingRoom from './reunioes/MeetingRoom';
import AtaReuniao, { type TarefaAta, type PessoaAta, type ReuniaoAta } from './reunioes/AtaReuniao';
import './ReunioesApp.css';
import { useAlvo } from '../lib/navegacao';

interface Reuniao extends ReuniaoAta {
    link_jitsi: string;
    daily_url?: string | null;
    emails_convidados: string;
    estado: string;
}


const fetchWithAuth = async (url: string, options: any = {}) => {
    const token = localStorage.getItem('os_auth_token');
    return fetch(url, {
        ...options,
        headers: {
            ...options.headers,
            'Authorization': `Bearer ${token}`
        }
    });
};

export default function ReunioesApp({ initialMeetingId, userName }: { initialMeetingId?: string; userName?: string }) {
    const [view, setView] = useState<'list' | 'room' | 'summary'>('list');
    const [reunioes, setReunioes] = useState<Reuniao[]>([]);
    const [activeReuniao, setActiveReuniao] = useState<Reuniao | null>(null);
    const [tarefas, setTarefas] = useState<TarefaAta[]>([]);
    const [pessoas, setPessoas] = useState<PessoaAta[]>([]);
    const [fuso, setFuso] = useState<string | undefined>(undefined);
    const [colaboradores, setColaboradores] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [downloadingId, setDownloadingId] = useState<string | null>(null);

    // Filtro e paginação da lista de reuniões
    const [busca, setBusca] = useState('');
    const [filtroEstado, setFiltroEstado] = useState('Todas');
    const [pagina, setPagina] = useState(1);
    const PAGINA_TAMANHO = 8;

    // Form
    const [titulo, setTitulo] = useState('');
    const [dataHora, setDataHora] = useState('');
    const [emailsExternos, setEmailsExternos] = useState('');
    const [selectedInternos, setSelectedInternos] = useState<string[]>([]);

    useEffect(() => {
        fetchReunioes();
        fetchColaboradores();
    }, []);

    useEffect(() => {
        if (initialMeetingId) {
            joinMeeting(initialMeetingId);
        }
    }, [initialMeetingId]);

    useEffect(() => { setPagina(1); }, [busca, filtroEstado]);

    // Vindo da pesquisa da barra de topo. Uma reunião concluída abre na ata;
    // uma por fazer fica destacada na lista — abrir a chamada sem querer não.
    useAlvo('reunioes', alvo => { if (alvo.reuniao) abrirDaPesquisa(alvo.reuniao); });

    // A ata abre sempre com o que está gravado: a ata, as tarefas, as pessoas
    // a quem se podem atribuir e o fuso da empresa.
    function mostrarAta(data: { reuniao: Reuniao; tarefas?: TarefaAta[]; pessoas?: PessoaAta[]; fuso?: string }) {
        setActiveReuniao(data.reuniao);
        setTarefas(data.tarefas || []);
        setPessoas(data.pessoas || []);
        setFuso(data.fuso);
        setView('summary');
    }

    const abrirDaPesquisa = async (id: string) => {
        try {
            const res = await fetchWithAuth(`${import.meta.env.VITE_API_URL}/api/reunioes/${id}`);
            const data = await res.json();
            if (!data.success) return;
            if (data.reuniao.estado === 'Concluida') {
                mostrarAta(data);
            } else {
                setView('list');
                setFiltroEstado('Todas');
                setBusca(data.reuniao.titulo || '');
            }
        } catch (e) {
            console.error(e);
        }
    };

    const reunioesFiltradas = useMemo(() => {
        const termo = busca.trim().toLowerCase();
        return reunioes.filter(r => {
            const bateEstado = filtroEstado === 'Todas' || r.estado === filtroEstado;
            const bateBusca = !termo || r.titulo.toLowerCase().includes(termo);
            return bateEstado && bateBusca;
        });
    }, [reunioes, busca, filtroEstado]);

    const totalPaginas = Math.max(1, Math.ceil(reunioesFiltradas.length / PAGINA_TAMANHO));
    const paginaAtual = Math.min(pagina, totalPaginas);
    const reunioesPagina = reunioesFiltradas.slice((paginaAtual - 1) * PAGINA_TAMANHO, paginaAtual * PAGINA_TAMANHO);

    const fetchReunioes = async () => {
        try {
            const res = await fetchWithAuth(import.meta.env.VITE_API_URL + '/api/reunioes');
            const data = await res.json();
            if (data.success) {
                setReunioes(data.reunioes || []);
            }
        } catch (e) {
            console.error(e);
        }
    };

    const fetchColaboradores = async () => {
        try {
            const res = await fetchWithAuth(import.meta.env.VITE_API_URL + '/api/hr/employees');
            const data = await res.json();
            if (data.success) {
                setColaboradores(data.employees.filter((e: any) => e.email)); // Apenas os que têm email
            }
        } catch (e) {
            console.error("Erro ao buscar colaboradores", e);
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        const allEmails = [
            ...selectedInternos,
            ...emailsExternos.split(',').map(e => e.trim()).filter(e => e)
        ].join(', ');

        try {
            const res = await fetchWithAuth(import.meta.env.VITE_API_URL + '/api/reunioes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ titulo, data_hora: dataHora, emails_convidados: allEmails })
            });
            const data = await res.json();
            if (data.success) {
                setTitulo('');
                setDataHora('');
                setEmailsExternos('');
                setSelectedInternos([]);
                fetchReunioes();
                alert('Reunião agendada com sucesso! Os convites foram enviados por email.');
            } else {
                alert('Erro ao agendar reunião: ' + (data.error || 'Erro desconhecido'));
                console.error(data.error);
            }
        } catch (e: any) {
            alert('Erro de rede ao agendar reunião: ' + e.message);
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleCreateInstant = async () => {
        setLoading(true);
        const agora = new Date();
        const isoStr = agora.toISOString();

        try {
            const res = await fetchWithAuth(import.meta.env.VITE_API_URL + '/api/reunioes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    titulo: `Reunião Rápida - ${agora.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}`,
                    data_hora: isoStr,
                    emails_convidados: ''
                })
            });
            const data = await res.json();
            if (data.success) {
                fetchReunioes();
                joinMeeting(data.id);
            } else {
                alert('Erro ao criar reunião instantânea: ' + (data.error || 'Erro desconhecido'));
            }
        } catch (e: any) {
            console.error(e);
            alert('Erro de rede ao criar reunião instantânea: ' + e.message);
        } finally {
            setLoading(false);
        }
    };

    const joinMeeting = async (id: string) => {
        try {
            const res = await fetchWithAuth(`${import.meta.env.VITE_API_URL}/api/reunioes/${id}`);
            const data = await res.json();
            if (data.success) {
                setActiveReuniao(data.reuniao);
                if (data.reuniao.estado === 'Concluida') {
                    setTarefas(data.tarefas || []);
                    setPessoas(data.pessoas || []);
                    setFuso(data.fuso);
                    setView('summary');
                } else {
                    // Não arrancar o "Copilot a ouvir" aqui — só quando a videochamada
                    // Jitsi realmente começar (evento videoConferenceJoined, ver useEffect abaixo).
                    setView('room');
                }
            }
        } catch (e) {
            console.error(e);
        }
    };

    const endMeeting = async () => {
        if (!activeReuniao) return;

        setLoading(true);
        try {
            // A transcrição já não vai no body — o backend reconstrói a partir dos
            // fragmentos guardados por todos os participantes (host + convidados).
            const res = await fetchWithAuth(`${import.meta.env.VITE_API_URL}/api/reunioes/${activeReuniao.id}/process-transcript`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
            const data = await res.json();
            if (data.success) {
                // A ata completa (número, presenças, ordem de trabalhos, tarefas
                // com responsável e data) lê-se do servidor, tal como ficou gravada.
                const det = await fetchWithAuth(`${import.meta.env.VITE_API_URL}/api/reunioes/${activeReuniao.id}`).then(r => r.json()).catch(() => null);
                if (det?.success) {
                    mostrarAta(det);
                } else {
                    mostrarAta({
                        reuniao: { ...activeReuniao, resumo_ia: data.resumo, ata: data.ata || null, ata_numero: data.ata_numero ?? null, ata_ano: data.ata_ano ?? null, estado: 'Concluida' },
                        tarefas: data.tarefas || [],
                    });
                }
                fetchReunioes(); // Sincroniza a lista para que a label "Concluída" apareça
            } else {
                alert('Erro ao processar: ' + data.error);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteReuniao = async (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (!window.confirm('Tem a certeza que deseja apagar esta reunião de forma permanente? A ata e as tarefas associadas também serão apagadas.')) return;
        setDeletingId(id);
        try {
            const res = await fetchWithAuth(`${import.meta.env.VITE_API_URL}/api/reunioes/${id}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) {
                setReunioes(prev => prev.filter(r => r.id !== id));
            } else {
                alert('Erro ao apagar reunião: ' + (data.error || 'erro desconhecido.'));
            }
        } catch (e) {
            alert('Erro de rede ao apagar reunião.');
        } finally {
            setDeletingId(null);
        }
    };

    const handleDownloadAta = async (e: React.MouseEvent | null, id: string) => {
        e?.stopPropagation();
        setDownloadingId(id);
        try {
            const res = await fetchWithAuth(`${import.meta.env.VITE_API_URL}/api/reunioes/${id}/ata-pdf`);
            const data = await res.json();
            if (data.success) {
                window.open(import.meta.env.VITE_API_URL + data.pdf_path, '_blank');
            } else {
                alert('Erro ao gerar PDF da ata: ' + (data.error || 'erro desconhecido.'));
            }
        } catch (e) {
            alert('Erro de rede ao gerar PDF da ata.');
        } finally {
            setDownloadingId(null);
        }
    };

    if (view === 'room' && activeReuniao) {
        return (
            <MeetingRoom
                reuniaoId={activeReuniao.id}
                jitsiUrl={activeReuniao.daily_url || null}
                titulo={activeReuniao.titulo}
                participanteNome={userName || 'Anfitrião'}
                onEnd={endMeeting}
                endLoading={loading}
            />
        );
    }

    if (view === 'summary' && activeReuniao) {
        return (
            <AtaReuniao
                reuniao={activeReuniao}
                tarefas={tarefas}
                setTarefas={setTarefas}
                pessoas={pessoas}
                fuso={fuso}
                onVoltar={() => { setView('list'); fetchReunioes(); }}
                onPdf={() => handleDownloadAta(null, activeReuniao.id)}
                pdfAGerar={downloadingId === activeReuniao.id}
            />
        );
    }

    // List View
    return (
        <div className="reun-modern">
            <div className="reun-header">
                <div>
                    <h1><span className="reun-header-icon"><Video size={19} /></span> Reuniões Inteligentes</h1>
                    <p>Agende vídeo-chamadas e deixe a IA gerar a ata e as tarefas no final.</p>
                </div>
                <button onClick={handleCreateInstant} disabled={loading} className="reun-btn reun-btn-primary">
                    <Video size={18} /> Reunião Instantânea
                </button>
            </div>

            <div className="reun-layout">

                <div className="reun-panel">
                    <h3 className="reun-panel-title">Nova Reunião</h3>
                    <form onSubmit={handleCreate}>
                        <div className="reun-field">
                            <label>Título da Reunião</label>
                            <input type="text" value={titulo} onChange={e => setTitulo(e.target.value)} required placeholder="Ex: Sincronização Semanal" />
                        </div>
                        <div className="reun-field">
                            <label>Data e Hora</label>
                            <input type="datetime-local" value={dataHora} onChange={e => setDataHora(e.target.value)} required />
                        </div>
                        <div className="reun-field">
                            <label>Pessoas de Dentro (Equipa)</label>
                            <div className="reun-checklist">
                                {colaboradores.length === 0 ? (
                                    <span className="reun-checklist-empty">Nenhum colaborador com email registado.</span>
                                ) : (
                                    colaboradores.map(colab => (
                                        <label key={colab.id}>
                                            <input
                                                type="checkbox"
                                                checked={selectedInternos.includes(colab.email)}
                                                onChange={(e) => {
                                                    if (e.target.checked) {
                                                        setSelectedInternos([...selectedInternos, colab.email]);
                                                    } else {
                                                        setSelectedInternos(selectedInternos.filter(em => em !== colab.email));
                                                    }
                                                }}
                                            />
                                            {colab.nome} <span style={{ color: 'var(--reun-ink-faint)', fontSize: '11px' }}>({colab.email})</span>
                                        </label>
                                    ))
                                )}
                            </div>
                        </div>
                        <div className="reun-field" style={{ marginBottom: '20px' }}>
                            <label>Pessoas de Fora (Convidados Externos)</label>
                            <textarea value={emailsExternos} onChange={e => setEmailsExternos(e.target.value)} style={{ minHeight: '60px', resize: 'vertical' }} placeholder="joao@cliente.com, parceiro@mail.com" />
                            <p className="reun-field-hint">Separados por vírgula. Eles receberão um link mágico.</p>
                        </div>
                        <button type="submit" disabled={loading} className="reun-btn reun-btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                            {loading ? 'A Agendar...' : 'Agendar Reunião'}
                        </button>
                    </form>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {reunioes.length > 0 && (
                        <div className="reun-list-toolbar">
                            <div className="reun-search-input">
                                <Search size={15} color="var(--reun-ink-faint)" />
                                <input
                                    type="text"
                                    value={busca}
                                    onChange={e => setBusca(e.target.value)}
                                    placeholder="Procurar por título..."
                                />
                            </div>
                            <select className="reun-filter-select" value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)}>
                                <option value="Todas">Todos os estados</option>
                                <option value="Agendada">Agendada</option>
                                <option value="Em Curso">Em Curso</option>
                                <option value="Concluida">Concluída</option>
                            </select>
                        </div>
                    )}

                    {reunioes.length === 0 ? (
                        <div className="reun-empty-state">
                            <div className="reun-empty-state-icon"><Calendar size={24} /></div>
                            <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--reun-ink)', marginBottom: '6px' }}>Sem reuniões agendadas</h3>
                            <p style={{ margin: 0, fontSize: '13px' }}>Crie a sua primeira reunião no formulário ao lado.</p>
                        </div>
                    ) : reunioesFiltradas.length === 0 ? (
                        <div className="reun-empty-state">
                            <div className="reun-empty-state-icon"><Search size={24} /></div>
                            <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--reun-ink)', marginBottom: '6px' }}>Nenhuma reunião encontrada</h3>
                            <p style={{ margin: 0, fontSize: '13px' }}>Ajuste a pesquisa ou o filtro de estado.</p>
                        </div>
                    ) : (
                        reunioesPagina.map(r => (
                            <div key={r.id} className="reun-meeting-card">
                                <div>
                                    <div className="reun-meeting-title">
                                        {r.titulo}
                                        {r.estado === 'Concluida' && <span className="reun-badge reun-badge-good">{r.ata_numero ? `Ata n.º ${r.ata_numero}/${r.ata_ano || new Date(r.data_hora).getFullYear()}` : 'Concluída'}</span>}
                                        {r.estado === 'Agendada' && <span className="reun-badge reun-badge-info">Agendada</span>}
                                    </div>
                                    <div className="reun-meeting-meta">
                                        <span><Clock size={13} /> {new Date(r.data_hora).toLocaleString('pt-PT')}</span>
                                        <span title={r.emails_convidados}><UserPlus size={13} /> Convidados</span>
                                        <span style={{ cursor: 'pointer', color: 'var(--reun-accent)', fontWeight: 600 }} onClick={() => {
                                            // Copia o link de convite do BusinessOS (passa pelo ecrã de nome do
                                            // convidado), nunca o URL cru da sala Daily — que é privada e não
                                            // funciona sozinha sem um token mintado no momento da entrada.
                                            navigator.clipboard.writeText(`${window.location.origin}/reuniao/${r.id}`);
                                            alert("Link da reunião copiado!");
                                        }}><LinkIcon size={13} /> Copiar Link</span>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    {r.estado === 'Agendada' || r.estado === 'Em Curso' ? (
                                        <button onClick={() => joinMeeting(r.id)} className="reun-btn reun-btn-primary">
                                            <Play size={15} /> Entrar na Sala
                                        </button>
                                    ) : (
                                        <>
                                            <button onClick={() => joinMeeting(r.id)} className="reun-btn">
                                                <FileText size={15} /> Ver ata
                                            </button>
                                            <button onClick={(e) => handleDownloadAta(e, r.id)} disabled={downloadingId === r.id} className="reun-btn" title="Descarregar a ata em PDF">
                                                <Download size={15} />
                                            </button>
                                        </>
                                    )}
                                    <button
                                        onClick={(e) => handleDeleteReuniao(e, r.id)}
                                        disabled={deletingId === r.id}
                                        className="reun-btn"
                                        title="Apagar Reunião"
                                        style={{ color: '#dc2626', borderColor: '#fecaca' }}
                                    >
                                        <Trash2 size={15} />
                                    </button>
                                </div>
                            </div>
                        ))
                    )}

                    {reunioesFiltradas.length > PAGINA_TAMANHO && (
                        <div className="reun-pagination">
                            <span className="reun-pagination-info">
                                {(paginaAtual - 1) * PAGINA_TAMANHO + 1}–{Math.min(paginaAtual * PAGINA_TAMANHO, reunioesFiltradas.length)} de {reunioesFiltradas.length}
                            </span>
                            <div className="reun-pagination-controls">
                                <button className="reun-btn reun-btn-sm" disabled={paginaAtual <= 1} onClick={() => setPagina(p => p - 1)}>
                                    <ChevronLeft size={14} /> Anterior
                                </button>
                                <span className="reun-pagination-page">Página {paginaAtual} de {totalPaginas}</span>
                                <button className="reun-btn reun-btn-sm" disabled={paginaAtual >= totalPaginas} onClick={() => setPagina(p => p + 1)}>
                                    Seguinte <ChevronRight size={14} />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
