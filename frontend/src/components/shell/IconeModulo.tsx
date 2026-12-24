import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';

/** Cor especial: o degradê da IA (definido uma vez em <GradienteIA />). */
export const COR_IA = 'ia';

/**
 * Ícone de um módulo num quadrado de cantos redondos, na cor do módulo.
 * Em tom suave por omissão; cheio (ícone branco) quando o módulo está aberto.
 */
export default function IconeModulo({ icon: Icone, cor, grande }: { icon: LucideIcon; cor: string; grande?: boolean }) {
  const ia = cor === COR_IA;
  const estilo = ia ? undefined : ({ '--c': cor } as CSSProperties);
  return (
    <span className={`os-mod-ico${ia ? ' ia' : ''}${grande ? ' grande' : ''}`} style={estilo} aria-hidden="true">
      <Icone size={grande ? 22 : 18} strokeWidth={2} />
    </span>
  );
}

/** As cores do degradê da IA, para os traços dos ícones (url(#os-ia)). */
export function GradienteIA() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        {/* userSpaceOnUse: com as coordenadas da caixa do ícone (24×24), as linhas
            retas também recebem o degradê (por caixa de cada traço, sumiam). */}
        <linearGradient id="os-ia" gradientUnits="userSpaceOnUse" x1="2" y1="2" x2="22" y2="22">
          <stop offset="0" stopColor="#1A73E8" />
          <stop offset="0.55" stopColor="#9334E6" />
          <stop offset="1" stopColor="#E52592" />
        </linearGradient>
      </defs>
    </svg>
  );
}
