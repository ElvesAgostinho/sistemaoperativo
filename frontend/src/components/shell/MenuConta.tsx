import { useEffect, useRef, useState } from 'react';
import { Camera, LogOut } from 'lucide-react';

export interface UtilizadorConta {
  nome?: string;
  email?: string;
  role?: string;
  empresa_nome?: string | null;
  avatar_url?: string | null;
}

const PAPEIS: Record<string, string> = {
  superadmin: 'Dono da plataforma',
  admin: 'Administrador',
  hr_manager: 'Gestor de RH',
  rh_user: 'Recursos Humanos',
  sales_manager: 'Gestor comercial',
  agente: 'Agente',
};

export function Avatar({ user, grande }: { user: UtilizadorConta | null; grande?: boolean }) {
  return (
    <span className={`os-avatar${grande ? ' grande' : ''}`}>
      {user?.avatar_url
        ? <img src={user.avatar_url} alt="" />
        : (user?.nome || user?.email || 'U').charAt(0).toUpperCase()}
    </span>
  );
}

/** Botão da foto, no canto da barra de topo, com o cartão da conta. */
export default function MenuConta({ user, aCarregar, onAlterarFoto, onSair }: {
  user: UtilizadorConta | null;
  aCarregar: boolean;
  onAlterarFoto: () => void;
  onSair: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto]);

  const primeiroNome = (user?.nome || '').split(' ')[0] || 'Utilizador';
  const detalhe = [PAPEIS[user?.role || ''] || user?.role, user?.empresa_nome].filter(Boolean).join(' · ');

  return (
    <div ref={caixa} className="os-conta">
      <button
        type="button"
        className="os-avatar-btn"
        onClick={() => setAberto(a => !a)}
        aria-label={`Conta de ${user?.nome || 'utilizador'}`}
        aria-expanded={aberto}
        title={user?.nome || 'Conta'}
      >
        <Avatar user={user} />
      </button>
      {aberto && (
        <div className="os-conta-menu" role="dialog" aria-label="Conta">
          {user?.email && <div className="os-conta-email">{user.email}</div>}
          <div className="os-conta-cartao">
            <div className="os-conta-foto">
              <Avatar user={user} grande />
              <button type="button" onClick={onAlterarFoto} disabled={aCarregar} aria-label="Alterar foto de perfil" title="Alterar foto de perfil" style={{ cursor: aCarregar ? 'wait' : 'pointer' }}>
                <Camera size={15} />
              </button>
            </div>
            <p className="os-conta-ola">Olá, {primeiroNome}!</p>
            {detalhe && <div className="os-conta-detalhe">{detalhe}</div>}
            <div className="os-conta-acoes">
              <button type="button" onClick={onAlterarFoto} disabled={aCarregar}>
                <Camera size={18} /> {aCarregar ? 'A carregar…' : 'Alterar foto'}
              </button>
              <button type="button" onClick={onSair}>
                <LogOut size={18} /> Sair
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
