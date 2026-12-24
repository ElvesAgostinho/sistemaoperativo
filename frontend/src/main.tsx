import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import ErrorBoundary from './components/ErrorBoundary.tsx'
import { aviso } from './lib/aviso'

// Os alert() espalhados pelos módulos passam a sair como aviso no canto do
// ecrã, sem bloquear. O confirm() continua o do navegador: precisa de resposta.
window.alert = (mensagem?: unknown) => aviso(String(mensagem ?? ''))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
