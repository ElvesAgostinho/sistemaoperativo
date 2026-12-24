// Aviso discreto no canto inferior esquerdo (o "snackbar" das aplicações
// Google). Substitui as janelas do alert(), que bloqueiam o ecrã e parecem
// erro do navegador.
//
// Vive fora do React de propósito: há avisos dados mesmo antes de a sessão
// terminar (ex.: "a sua sessão expirou") e o aviso tem de sobreviver a isso.

let caixa: HTMLDivElement | null = null;

function garantirCaixa() {
  if (caixa && document.body.contains(caixa)) return caixa;
  caixa = document.createElement('div');
  caixa.className = 'os-avisos';
  caixa.setAttribute('role', 'status');
  caixa.setAttribute('aria-live', 'polite');
  document.body.appendChild(caixa);
  return caixa;
}

export function aviso(mensagem: string) {
  const texto = String(mensagem ?? '').trim();
  if (!texto) return;
  const pai = garantirCaixa();

  // Só um aviso de cada vez, como no Google: o novo substitui o anterior.
  pai.querySelectorAll('.os-aviso').forEach(n => n.remove());

  const el = document.createElement('div');
  el.className = 'os-aviso';
  const p = document.createElement('div');
  p.className = 'os-aviso-texto';
  p.textContent = texto;
  const fechar = document.createElement('button');
  fechar.type = 'button';
  fechar.className = 'os-aviso-fechar';
  fechar.textContent = 'Fechar';
  el.append(p, fechar);
  pai.appendChild(el);

  // Tempo para ler: 4 s, mais um pouco por cada palavra, até 12 s.
  const palavras = texto.split(/\s+/).length;
  const ms = Math.min(12000, 4000 + palavras * 250);
  let t = window.setTimeout(sair, ms);
  el.addEventListener('mouseenter', () => window.clearTimeout(t));
  el.addEventListener('mouseleave', () => { t = window.setTimeout(sair, 2500); });
  fechar.addEventListener('click', sair);

  function sair() {
    window.clearTimeout(t);
    el.classList.add('saindo');
    window.setTimeout(() => el.remove(), 180);
  }
}
