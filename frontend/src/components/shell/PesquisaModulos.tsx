import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, type LucideIcon } from 'lucide-react';

export interface ModuloMenu {
  key: string;
  label: string;
  desc: string;
  icon: LucideIcon;
}

const semAcentos = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Caixa de pesquisa da barra de topo: salta para um módulo pelo nome. */
export default function PesquisaModulos({ modulos, onEscolher }: { modulos: ModuloMenu[]; onEscolher: (key: string) => void }) {
  const [texto, setTexto] = useState('');
  const [aberta, setAberta] = useState(false);
  const [indice, setIndice] = useState(0);
  const campo = useRef<HTMLInputElement>(null);
  const caixa = useRef<HTMLDivElement>(null);

  const resultados = useMemo(() => {
    const q = semAcentos(texto.trim());
    if (!q) return modulos;
    return modulos.filter(m => semAcentos(`${m.label} ${m.desc}`).includes(q));
  }, [texto, modulos]);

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

  const escolher = (key: string) => {
    onEscolher(key);
    setTexto('');
    setAberta(false);
    campo.current?.blur();
  };

  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAberta(true); setIndice(i => Math.min(i + 1, resultados.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndice(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { const m = resultados[indice]; if (m) escolher(m.key); }
    else if (e.key === 'Escape') { setAberta(false); campo.current?.blur(); }
  };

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
          placeholder="Pesquisar módulos"
          aria-label="Pesquisar módulos"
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
          {resultados.length === 0 && <li className="os-pesquisa-vazia">Nenhum módulo com esse nome.</li>}
          {resultados.map((m, i) => (
            <li
              key={m.key}
              role="option"
              aria-selected={i === indice}
              className={`os-pesquisa-item${i === indice ? ' ativo' : ''}`}
              onMouseEnter={() => setIndice(i)}
              onMouseDown={e => { e.preventDefault(); escolher(m.key); }}
            >
              <m.icon size={20} strokeWidth={1.75} />
              {m.label}
              <small>{m.desc}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
