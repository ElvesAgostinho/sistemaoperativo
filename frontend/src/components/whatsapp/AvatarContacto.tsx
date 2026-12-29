import { User } from 'lucide-react';

/**
 * O avatar de um contacto: a foto, se houver, ou as iniciais sobre uma cor
 * clara. A cor sai do número, não do nome, para a mesma pessoa ter sempre a
 * mesma cor na lista, no cabeçalho da conversa e na ficha, mesmo depois de
 * lhe corrigirem o nome.
 */
const PARES: [string, string][] = [
  ['#FFD8E4', '#31111D'], ['#C2E7FF', '#001D35'], ['#C4EED0', '#072711'],
  ['#E8DEF8', '#1D192B'], ['#FFE9B8', '#251A00'], ['#F9DEDC', '#410E0B'],
];

function corDoAvatar(chave: string): [string, string] {
  let n = 0;
  for (const ch of chave) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return PARES[n % PARES.length];
}

/** "Clínica Vida+" → "CV". Um nome que é só um número não tem iniciais. */
function iniciais(nome: string): string {
  const palavras = nome.replace(/[^\p{L}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!palavras.length) return '';
  const ultima = palavras.length > 1 ? palavras[palavras.length - 1][0] : '';
  return (palavras[0][0] + ultima).toUpperCase();
}

export default function AvatarContacto({
  nome, telefone, foto, tamanho = 40, onFotoFalhou, onClick, title,
}: {
  nome: string;
  telefone?: string | null;
  foto?: string | null;
  tamanho?: number;
  onFotoFalhou?: () => void;
  onClick?: () => void;
  title?: string;
}) {
  const [fundo, letra] = corDoAvatar(String(telefone || '').replace(/\D/g, '') || nome || '?');
  const ini = iniciais(nome || '');
  return (
    <span
      onClick={onClick}
      title={title}
      style={{
        width: tamanho, height: tamanho, borderRadius: '50%', flexShrink: 0,
        background: fundo, color: letra, overflow: 'hidden', userSelect: 'none',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        fontWeight: 500, fontSize: Math.round(tamanho * 0.36), lineHeight: 1,
        cursor: onClick ? 'pointer' : undefined,
      }}
    >
      {foto
        ? <img src={foto} alt={nome} onError={onFotoFalhou} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : ini || <User size={Math.round(tamanho * 0.5)} />}
    </span>
  );
}
