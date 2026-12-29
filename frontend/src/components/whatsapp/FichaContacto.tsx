import { useState, useEffect, useCallback } from 'react';
import {
  X, Mail, Building2, Tag, Plus, Check, Pencil, Loader2,
  MessageSquare, Briefcase, ExternalLink, StickyNote
} from 'lucide-react';
import { irPara } from '../../lib/navegacao';
import AvatarContacto from './AvatarContacto';

const API = import.meta.env.VITE_API_URL;
const authFetch = (url: string, options: any = {}) => {
  const token = localStorage.getItem('os_auth_token') || '';
  return fetch(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${token}` } });
};

interface Etiqueta { id: string; nome: string; cor: string }

const CORES_FASE: Record<string, string> = {
  'Nova Lead': '#5F6368', 'Em Negociação': '#B06000', 'Proposta Enviada': '#0B57D0',
  'Ganho': '#146C2E', 'Perdido': '#B3261E'
};

const dataCurta = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

/**
 * A ficha de quem está do outro lado da conversa.
 *
 * Quem escreve para o WhatsApp da empresa é um lead. Até agora o chat mostrava
 * um nome e um número e mais nada — não havia por onde lhe pegar sem ir ao CRM
 * e procurá-lo à mão. Aqui trabalha-se o lead sem sair da conversa: corrigir os
 * dados, pôr e tirar etiquetas, ver em que ponto está o negócio.
 */
export default function FichaContacto({
  conversaId, onFechar, onNomeMudado
}: { conversaId: string; onFechar: () => void; onNomeMudado?: (nome: string) => void }) {
  const [ficha, setFicha] = useState<any>(null);
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([]);
  const [aCarregar, setACarregar] = useState(true);
  const [aEditar, setAEditar] = useState(false);
  const [aGuardar, setAGuardar] = useState(false);
  const [form, setForm] = useState({ nome: '', email: '', empresa: '', notas: '' });
  const [novaEtiqueta, setNovaEtiqueta] = useState('');
  const [novaAberta, setNovaAberta] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    setACarregar(true);
    try {
      const [rF, rE] = await Promise.all([
        authFetch(`${API}/api/whatsapp/conversations/${conversaId}/contacto`),
        authFetch(`${API}/api/etiquetas`)
      ]);
      const dF = await rF.json();
      const dE = await rE.json();
      if (dF.success) {
        setFicha(dF);
        setForm({
          nome: dF.cliente?.nome || dF.conversa?.contact_name || '',
          email: dF.cliente?.email || '',
          empresa: dF.cliente?.empresa || '',
          notas: dF.cliente?.custom_fields?.notas || ''
        });
      } else setErro(dF.error || 'Não foi possível carregar a ficha.');
      if (dE.success) setEtiquetas(dE.etiquetas || []);
    } catch {
      setErro('Não foi possível falar com o servidor.');
    }
    setACarregar(false);
  }, [conversaId]);

  useEffect(() => { carregar(); }, [carregar]);

  const guardar = async () => {
    setAGuardar(true); setErro('');
    try {
      const r = await authFetch(`${API}/api/whatsapp/conversations/${conversaId}/contacto`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form)
      });
      const d = await r.json();
      if (!d.success) { setErro(d.error || 'Não foi possível guardar.'); return; }
      setAEditar(false);
      onNomeMudado?.(d.cliente?.nome || form.nome);
      await carregar();
    } finally {
      setAGuardar(false);
    }
  };

  const mesma = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const postas: string[] = ficha?.cliente?.tags || [];

  const alternarEtiqueta = async (nome: string) => {
    if (!ficha?.cliente?.id) {
      // Um lead que nunca entrou no CRM ganha ficha ao ser guardado; sem isso não
      // há onde pendurar a etiqueta.
      setErro('Guarde primeiro os dados do contacto para lhe poder pôr etiquetas.');
      setAEditar(true);
      return;
    }
    const ja = postas.some(t => mesma(t, nome));
    setFicha((f: any) => ({
      ...f,
      cliente: { ...f.cliente, tags: ja ? postas.filter(t => !mesma(t, nome)) : [...postas, nome] }
    }));
    const r = await authFetch(`${API}/api/etiquetas/contacto/${ficha.cliente.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ja ? { remover: [nome] } : { adicionar: [nome] })
    });
    const d = await r.json();
    if (!d.success) { setErro(d.error || 'Não foi possível mudar a etiqueta.'); await carregar(); return; }
    setFicha((f: any) => ({ ...f, cliente: { ...f.cliente, tags: d.tags } }));
  };

  const criarEtiqueta = async () => {
    const limpo = novaEtiqueta.trim();
    if (!limpo) return;
    const r = await authFetch(`${API}/api/etiquetas`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nome: limpo })
    });
    const d = await r.json();
    if (!d.success) { setErro(d.error || 'Não foi possível criar.'); return; }
    setNovaEtiqueta(''); setNovaAberta(false);
    const rE = await authFetch(`${API}/api/etiquetas`);
    const dE = await rE.json();
    if (dE.success) setEtiquetas(dE.etiquetas || []);
    await alternarEtiqueta(d.etiqueta.nome);
  };

  const campo: React.CSSProperties = {
    width: '100%', padding: '9px 12px', border: '1px solid var(--os-outline)', borderRadius: '8px',
    fontSize: '14px', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit', color: 'var(--os-text)'
  };
  const rotulo: React.CSSProperties = { fontSize: '12px', color: 'var(--os-text-2)', display: 'block', marginBottom: '4px' };
  const titulo: React.CSSProperties = { fontSize: '12px', fontWeight: 500, color: 'var(--os-text-2)', margin: '0 0 8px' };
  const bloco: React.CSSProperties = { marginTop: '24px' };
  const linha: React.CSSProperties = { display: 'flex', alignItems: 'flex-start', gap: '12px' };

  const nome = ficha?.cliente?.nome || ficha?.conversa?.contact_name || 'Sem nome';
  const telefone: string = ficha?.conversa?.phone_number || '';
  const clienteId = ficha?.cliente?.id;
  // Abre o CRM já na ficha deste cliente, e não na primeira página.
  const abrirNoCrm = () => irPara('crm', clienteId ? { cliente: String(clienteId) } : {});

  return (
    <aside aria-label="Ficha do contacto" style={{
      width: '300px', minWidth: '300px', flexShrink: 0,
      borderLeft: '1px solid var(--os-border-soft)', background: 'var(--os-surface)',
      display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden'
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
        padding: '12px 8px 0 20px', flexShrink: 0
      }}>
        <span style={{ fontSize: '14px', fontWeight: 500, color: 'var(--os-text-2)', whiteSpace: 'nowrap' }}>Ficha do contacto</span>
        <button onClick={onFechar} className="ficha-ib" title="Fechar a ficha" aria-label="Fechar a ficha">
          <X size={20} />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '4px 20px 24px', wordBreak: 'break-word' }}>
        {aCarregar ? (
          <div style={{ color: 'var(--os-text-2)', fontSize: '14px', paddingTop: '16px' }}>A carregar...</div>
        ) : (
          <>
            {erro && (
              <div style={{ padding: '10px 12px', background: '#FCE8E6', color: '#8C1D18', borderRadius: '8px', fontSize: '13px', margin: '8px 0 4px', lineHeight: 1.5 }}>
                {erro}
              </div>
            )}

            {/* ---------- Identificação ---------- */}
            {aEditar ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingTop: '12px' }}>
                <div>
                  <label style={rotulo}>Nome</label>
                  <input value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} style={campo} />
                </div>
                <div>
                  <label style={rotulo}>Email</label>
                  <input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="nome@empresa.ao" style={campo} />
                </div>
                <div>
                  <label style={rotulo}>Empresa</label>
                  <input value={form.empresa} onChange={e => setForm({ ...form, empresa: e.target.value })} style={campo} />
                </div>
                <div>
                  <label style={rotulo}>Notas</label>
                  <textarea value={form.notas} onChange={e => setForm({ ...form, notas: e.target.value })} rows={3}
                    placeholder="O que convém lembrar sobre este cliente"
                    style={{ ...campo, resize: 'vertical', lineHeight: 1.5 }} />
                </div>
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                  <button onClick={() => { setAEditar(false); setErro(''); }} className="ficha-texto">
                    Cancelar
                  </button>
                  <button onClick={guardar} disabled={aGuardar} className="ficha-cheio">
                    {aGuardar ? <Loader2 size={16} className="spin" /> : <Check size={16} />} Guardar
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div style={{ textAlign: 'center', paddingTop: '8px' }}>
                  <AvatarContacto nome={nome} telefone={telefone} tamanho={72} />
                  <div style={{ fontSize: '18px', color: 'var(--os-text)', marginTop: '12px' }}>{nome}</div>
                  <div style={{ fontSize: '13px', color: 'var(--os-text-2)', marginTop: '2px' }}>{telefone || '—'}</div>
                  {!ficha?.cliente && (
                    <span style={{ display: 'inline-block', marginTop: '10px', padding: '4px 10px', borderRadius: '8px', background: '#FEF7E0', color: '#7A4100', fontSize: '12px', fontWeight: 500 }}>
                      Ainda não está no CRM
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '20px', fontSize: '14px', color: 'var(--os-text)' }}>
                  <div style={{ ...linha, color: ficha?.cliente?.email ? 'var(--os-text)' : 'var(--os-text-3)' }}>
                    <Mail size={18} color="#444746" style={{ flexShrink: 0 }} />
                    <span style={{ minWidth: 0 }}>{ficha?.cliente?.email || 'Sem email'}</span>
                  </div>
                  <div style={{ ...linha, color: ficha?.cliente?.empresa ? 'var(--os-text)' : 'var(--os-text-3)' }}>
                    <Building2 size={18} color="#444746" style={{ flexShrink: 0 }} />
                    <span style={{ minWidth: 0 }}>{ficha?.cliente?.empresa || 'Sem empresa'}</span>
                  </div>
                </div>
                <button onClick={() => setAEditar(true)} className="ficha-texto" style={{ marginTop: '8px', marginLeft: '-12px' }}>
                  <Pencil size={16} /> Editar dados
                </button>
              </>
            )}

            {/* ---------- Etiquetas ---------- */}
            <div style={bloco}>
              <div style={titulo}>Etiquetas</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {etiquetas.map(et => {
                  const ativa = postas.some(t => mesma(t, et.nome));
                  return (
                    <button key={et.id} onClick={() => alternarEtiqueta(et.nome)}
                      aria-pressed={ativa}
                      title={ativa ? 'Clique para tirar a este contacto' : 'Clique para pôr neste contacto'}
                      className="ficha-etiqueta"
                      style={ativa ? {
                        background: `color-mix(in srgb, ${et.cor} 14%, #FFFFFF)`,
                        borderColor: `color-mix(in srgb, ${et.cor} 35%, #FFFFFF)`,
                        color: et.cor, paddingLeft: '6px'
                      } : undefined}>
                      {ativa && <Check size={14} />}{et.nome}
                    </button>
                  );
                })}
                {postas.filter(t => !etiquetas.some(e => mesma(e.nome, t))).map(t => (
                  <span key={t} className="ficha-etiqueta" style={{ background: '#FEF7E0', color: '#7A4100', borderColor: '#F9D88B', cursor: 'default' }}>
                    {t}
                  </span>
                ))}
                {!novaAberta && (
                  <button onClick={() => setNovaAberta(true)} className="ficha-etiqueta" style={{ borderStyle: 'dashed', borderColor: '#747775' }}>
                    <Plus size={14} /> Etiqueta
                  </button>
                )}
              </div>

              {novaAberta && (
                <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                  <input autoFocus value={novaEtiqueta} maxLength={40} onChange={e => setNovaEtiqueta(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') criarEtiqueta(); if (e.key === 'Escape') { setNovaAberta(false); setNovaEtiqueta(''); } }}
                    placeholder="Nome da etiqueta" style={{ ...campo, padding: '6px 10px', fontSize: '13px' }} />
                  <button onClick={criarEtiqueta} disabled={!novaEtiqueta.trim()} className="ficha-cheio" style={{ height: '32px', padding: '0 14px' }}>
                    Criar
                  </button>
                </div>
              )}

              {etiquetas.length === 0 && !novaAberta && (
                <div style={{ fontSize: '12px', color: 'var(--os-text-3)', marginTop: '8px', lineHeight: 1.55 }}>
                  Ainda não há etiquetas. Crie uma aqui, ou em Definições&nbsp;→&nbsp;Etiquetas.
                </div>
              )}
            </div>

            {/* ---------- Negócio ---------- */}
            {ficha?.negocio && (
              <div style={{ ...bloco, border: '1px solid var(--os-border-soft)', borderRadius: '12px', padding: '14px' }}>
                <div style={{ ...titulo, marginBottom: '6px' }}>No CRM</div>
                <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--os-text)' }}>
                  {ficha.negocio.titulo || 'Negócio sem título'}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '10px' }}>
                  {(() => {
                    const cor = CORES_FASE[ficha.negocio.fase] || '#747775';
                    return (
                      <span style={{ padding: '3px 10px', borderRadius: '8px', fontSize: '12px', fontWeight: 500, color: cor, background: `color-mix(in srgb, ${cor} 14%, #FFFFFF)` }}>
                        {ficha.negocio.fase}
                      </span>
                    );
                  })()}
                  <button onClick={abrirNoCrm} className="ficha-texto" style={{ marginRight: '-12px' }}>
                    Abrir <ExternalLink size={14} />
                  </button>
                </div>
              </div>
            )}

            {/* ---------- Notas ---------- */}
            {!aEditar && (
              <div style={bloco}>
                <div style={titulo}>Notas</div>
                {ficha?.cliente?.custom_fields?.notas ? (
                  <div style={{ background: '#F1F4F9', borderRadius: '8px', padding: '10px 12px', fontSize: '14px', color: 'var(--os-text)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                    {ficha.cliente.custom_fields.notas}
                  </div>
                ) : (
                  <button onClick={() => setAEditar(true)} className="ficha-texto" style={{ marginLeft: '-12px' }}>
                    <StickyNote size={16} /> Adicionar uma nota
                  </button>
                )}
              </div>
            )}

            {/* ---------- Histórico ---------- */}
            <div style={bloco}>
              <div style={titulo}>Nesta conversa</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px', color: 'var(--os-text-2)' }}>
                <div style={linha}>
                  <MessageSquare size={16} color="#747775" style={{ flexShrink: 0 }} />
                  <span style={{ minWidth: 0 }}>{ficha?.totalMensagens || 0} mensagens trocadas</span>
                </div>
                <div style={linha}>
                  <Briefcase size={16} color="#747775" style={{ flexShrink: 0 }} />
                  <span style={{ minWidth: 0 }}>Cliente desde {dataCurta(ficha?.cliente?.criado_em || ficha?.conversa?.created_at)}</span>
                </div>
                <div style={linha}>
                  <Tag size={16} color="#747775" style={{ flexShrink: 0 }} />
                  <span style={{ minWidth: 0 }}>Escreveu pela última vez a {dataCurta(ficha?.conversa?.last_client_message_at)}</span>
                </div>
              </div>
            </div>

            {clienteId && (
              <button onClick={abrirNoCrm} className="ficha-texto" style={{ marginTop: '20px', marginLeft: '-12px' }}>
                Ver ficha completa no CRM
              </button>
            )}
          </>
        )}
      </div>
      <style>{`
        .spin { animation: spin 1s linear infinite; } @keyframes spin { 100% { transform: rotate(360deg); } }
        .ficha-ib {
          width: 40px; height: 40px; flex-shrink: 0; border: none; border-radius: 50%;
          background: transparent; color: var(--os-text-2); cursor: pointer;
          display: inline-flex; align-items: center; justify-content: center;
        }
        .ficha-ib:hover { background: #E9EEF6; }
        .ficha-texto {
          display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px;
          border: none; border-radius: 18px; background: transparent; color: var(--os-accent);
          font-family: inherit; font-size: 14px; font-weight: 500; cursor: pointer;
        }
        .ficha-texto:hover { background: #F0F4FC; }
        .ficha-cheio {
          display: inline-flex; align-items: center; justify-content: center; gap: 6px;
          height: 36px; padding: 0 18px; border: none; border-radius: 18px;
          background: var(--os-accent); color: #fff;
          font-family: inherit; font-size: 14px; font-weight: 500; cursor: pointer;
        }
        .ficha-cheio:hover { background: var(--os-accent-hover); }
        .ficha-cheio:disabled { background: #E3E3E3; color: #9AA0A6; cursor: default; }
        .ficha-etiqueta {
          display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 10px;
          border: 1px solid var(--os-outline); border-radius: 8px;
          background: var(--os-surface); color: var(--os-text-2);
          font-family: inherit; font-size: 12px; font-weight: 500; cursor: pointer;
        }
        .ficha-etiqueta:hover { filter: brightness(.97); }
      `}</style>
    </aside>
  );
}
