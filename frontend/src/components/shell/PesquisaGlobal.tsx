import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, User, Briefcase, MessageSquare, IdCard, FileText, Video, Package, ArrowRight, type LucideIcon } from 'lucide-react';
import { irPara, type Modulo } from '../../lib/navegacao';
import IconeModulo from './IconeModulo';

export interface ModuloMenu {
  key: string;
  label: string;
  desc: string;
  icon: LucideIcon;
  cor: string;
}

interface Resultado {
  tipo: 'cliente' | 'negocio' | 'conversa' | 'colaborador' | 'documento' | 'reuniao' | 'produto';
  id: string;
  titulo: string;
  detalhe: string;
  modulo: Modulo;
  alvo: Record<string, string>;
}

// Ordem e nome de cada grupo na lista.
const GRUPOS: { tipo: Resultado['tipo']; nome: string; icon: LucideIcon }[] = [
  { tipo: 'cliente', nome: 'Clientes', icon: User },
  { tipo: 'conversa', nome: 'Conversas', icon: MessageSquare },
  { tipo: 'negocio', nome: 'Negócios', icon: Briefcase },
  { tipo: 'documento', nome: 'Documentos', icon: FileText },
  { tipo: 'colaborador', nome: 'Colaboradores', icon: IdCard },
  { tipo: 'reuniao', nome: 'Reuniões', icon: Video },
  { tipo: 'produto', nome: 'Produtos', icon: Package },
];

type Linha =
  | { tipo: 'titulo'; nome: string }
  | { tipo: 'modulo'; modulo: ModuloMenu }
  | { tipo: 'resultado'; r: Resultado; icon: LucideIcon };

const semAcentos = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Caixa de pesquisa da barra de topo: módulos e registos (clientes, conversas, documentos…). */
export default function PesquisaGlobal({ modulos, onEscolherModulo }: { modulos: ModuloMenu[]; onEscolherModulo: (key: string) => void }) {
  const [texto, setTexto] = useState('');
  const [aberta, setAberta] = useState(false);
  const [indice, setIndice] = useState(0);
  // A última resposta do servidor e o termo a que responde.
  const [resposta, setResposta] = useState<{ termo: string; resultados: Resultado[] } | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const caixa = useRef<HTMLDivElement>(null);

  const termo = texto.trim();

  const procuraServidor = termo.length >= 2;
  const resultados = useMemo(() => (procuraServidor && resposta?.termo === termo ? resposta.resultados : []), [procuraServidor, resposta, termo]);
  const aProcurar = procuraServidor && resposta?.termo !== termo;

  // Pergunta ao servidor 250 ms depois de parar de escrever; respostas atrasadas são ignoradas.
  useEffect(() => {
    if (termo.length < 2) return;
    const ctl = new AbortController();
    const t = window.setTimeout(async () => {
      let lista: Resultado[] = [];
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL}/api/pesquisa?q=${encodeURIComponent(termo)}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('os_auth_token')}` },
          signal: ctl.signal,
        });
        const data = await res.json();
        if (data.success) lista = data.resultados || [];
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
      setResposta({ termo, resultados: lista });
    }, 250);
    return () => { ctl.abort(); window.clearTimeout(t); };
  }, [termo]);

  const linhas = useMemo<Linha[]>(() => {
    const q = semAcentos(termo);
    const mods = q ? modulos.filter(m => semAcentos(`${m.label} ${m.desc}`).includes(q)).slice(0, 3) : modulos;
    const out: Linha[] = [];
    if (mods.length) {
      if (q) out.push({ tipo: 'titulo', nome: 'Módulos' });
      mods.forEach(m => out.push({ tipo: 'modulo', modulo: m }));
    }
    for (const g of GRUPOS) {
      const doGrupo = resultados.filter(r => r.tipo === g.tipo);
      if (!doGrupo.length) continue;
      out.push({ tipo: 'titulo', nome: g.nome });
      doGrupo.forEach(r => out.push({ tipo: 'resultado', r, icon: g.icon }));
    }
    return out;
  }, [termo, modulos, resultados]);

  const escolhiveis = linhas.map((l, i) => (l.tipo === 'titulo' ? -1 : i)).filter(i => i >= 0);
  const ativa = escolhiveis[Math.min(indice, escolhiveis.length - 1)] ?? -1;

  // "/" põe o cursor na pesquisa, como no Gmail e no Drive.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo && (alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName))) return;
      e.preventDefault();
      campo.current?.focus();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);

  useEffect(() => {
    if (!aberta) return;
    const fora = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberta(false);
    };
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, [aberta]);

  const fechar = () => {
    setTexto('');
    setAberta(false);
    campo.current?.blur();
  };

  const escolher = (l: Linha | undefined) => {
    if (!l || l.tipo === 'titulo') return;
    if (l.tipo === 'modulo') onEscolherModulo(l.modulo.key);
    else irPara(l.r.modulo, l.r.alvo);
    fechar();
  };

  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAberta(true); setIndice(i => Math.min(i + 1, escolhiveis.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndice(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') escolher(linhas[ativa]);
    else if (e.key === 'Escape') { setAberta(false); campo.current?.blur(); }
  };

  const semNada = procuraServidor && !aProcurar && linhas.length === 0;

  return (
    <div ref={caixa} className={`os-pesquisa${aberta ? ' aberta' : ''}`}>
      <div className="os-pesquisa-campo">
        <Search size={20} aria-hidden="true" />
        <input
          ref={campo}
          value={texto}
          onChange={e => { setTexto(e.target.value); setIndice(0); setAberta(true); }}
          onFocus={() => setAberta(true)}
          onKeyDown={teclas}
          placeholder="Pesquisar clientes, conversas, documentos…"
          aria-label="Pesquisar"
          role="combobox"
          aria-expanded={aberta}
          aria-controls="os-pesquisa-lista"
          autoComplete="off"
        />
        {texto && (
          <button type="button" className="os-iconbtn" style={{ width: 36, height: 36 }} aria-label="Limpar pesquisa" onClick={() => { setTexto(''); campo.current?.focus(); }}>
            <X size={18} />
          </button>
        )}
      </div>
      {aberta && (
        <ul id="os-pesquisa-lista" className="os-pesquisa-lista" role="listbox">
          {linhas.map((l, i) => {
            if (l.tipo === 'titulo') return <li key={`t-${l.nome}`} className="os-pesquisa-grupo" role="presentation">{l.nome}</li>;
            const Icone = l.tipo === 'modulo' ? l.modulo.icon : l.icon;
            // Os resultados levam a cor do módulo onde vivem (cliente → CRM, conversa → WhatsApp…).
            const cor = l.tipo === 'modulo' ? l.modulo.cor : (modulos.find(m => m.key === l.r.modulo)?.cor || '#5F6368');
            const chave = l.tipo === 'modulo' ? `m-${l.modulo.key}` : `r-${l.r.tipo}-${l.r.id}`;
            return (
              <li
                key={chave}
                role="option"
                aria-selected={i === ativa}
                className={`os-pesquisa-item${i === ativa ? ' ativo' : ''}`}
                onMouseEnter={() => setIndice(escolhiveis.indexOf(i))}
                onMouseDown={e => { e.preventDefault(); escolher(l); }}
              >
                <IconeModulo icon={Icone} cor={cor} />
                <span className="os-pesquisa-texto">
                  <span className="os-pesquisa-titulo">{l.tipo === 'modulo' ? l.modulo.label : l.r.titulo}</span>
                  {l.tipo === 'resultado' && l.r.detalhe && <span className="os-pesquisa-detalhe">{l.r.detalhe}</span>}
                </span>
                {l.tipo === 'modulo' && <small>{l.modulo.desc}</small>}
                {l.tipo === 'resultado' && i === ativa && <ArrowRight size={16} aria-hidden="true" />}
              </li>
            );
          })}
          {aProcurar && <li className="os-pesquisa-vazia" role="presentation">A procurar…</li>}
          {semNada && <li className="os-pesquisa-vazia" role="presentation">Nada encontrado para “{termo}”.</li>}
        </ul>
      )}
    </div>
  );
}
