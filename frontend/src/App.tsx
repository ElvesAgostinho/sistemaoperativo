import { useState, useEffect, useRef } from 'react';
import ChatApp from './components/ChatApp';
import HrApp from './components/HrApp';
import CrmApp from './components/CrmApp';
import AutomationApp from './components/AutomationApp';
import AuthScreen from './components/AuthScreen';
import LandingPage from './components/LandingPage';
import WhatsAppChatApp from './components/WhatsAppChatApp';
import KnowledgeBaseApp from './components/KnowledgeBaseApp';
import EmailApp from './components/EmailApp';
import SettingsApp from './components/SettingsApp';
import SuperAdminApp from './components/SuperAdminApp';
import ReunioesApp from './components/ReunioesApp';
import DataApp from './components/DataApp';
import AfiliadosApp from './components/AfiliadosApp';
import FinanceiroApp from './components/FinanceiroApp';
import AgendamentoApp from './components/AgendamentoApp';
import { alvoDoUrl } from './lib/navegacao';
import DocumentosApp from './components/DocumentosApp';
import PortalAfiliado from './components/PortalAfiliado';
import PortalCarreiras from './pages/public/PortalCarreiras';
import CandidaturaForm from './pages/public/CandidaturaForm';
import PartilhaDocumento from './pages/public/PartilhaDocumento';
import ReuniaoConvidado from './pages/public/ReuniaoConvidado';
import PortalAgendamento from './pages/public/PortalAgendamento';
import RedefinirSenha from './pages/public/RedefinirSenha';
import TermosServico from './pages/public/TermosServico';
import PoliticaPrivacidade from './pages/public/PoliticaPrivacidade';
import PoliticaCookies from './pages/public/PoliticaCookies';
import CookieBanner from './components/CookieBanner';
import ErrorBoundary from './components/ErrorBoundary';
import { Users, Briefcase, PieChart, Zap, MessageSquare, BookOpen, Mail, Settings, Clock, Globe, Video, Share2, Calculator, Shield, CalendarClock, FolderOpen, Home, Menu, Sparkles } from 'lucide-react';
import { LogoMark } from './components/BrandLogo';
import PesquisaGlobal from './components/shell/PesquisaGlobal';
import IconeModulo, { GradienteIA, COR_IA } from './components/shell/IconeModulo';
import MenuConta from './components/shell/MenuConta';
import './components/shell/shell.css';

const IS_AFFILIATE_PORTAL = window.location.pathname === '/portal-afiliado';

// Ordem do menu lateral. Os marcados com "fim" ficam depois do separador.
// Cada módulo tem a sua cor: o ícone aparece num quadrado nesse tom (menu, Início, pesquisa).
const MODULOS: { key: string; label: string; desc: string; icon: any; cor: string; fim?: boolean }[] = [
  { key: 'wa', label: 'WhatsApp', desc: 'Conversas com os clientes', icon: MessageSquare, cor: '#1E8E3E' },
  { key: 'auto', label: 'Autopilot', desc: 'Fluxos e respostas automáticas', icon: Zap, cor: '#E37400' },
  { key: 'crm', label: 'Vendas CRM', desc: 'Negócios, clientes e propostas', icon: Briefcase, cor: '#D93025' },
  { key: 'contabilidade', label: 'Financeiro', desc: 'Transações, produtos e vendas', icon: Calculator, cor: '#129EAF' },
  { key: 'hr', label: 'RH & Triagem', desc: 'Colaboradores, salários e recrutamento', icon: Users, cor: '#9334E6' },
  { key: 'reunioes', label: 'Reuniões IA', desc: 'Videochamadas com ata automática', icon: Video, cor: '#E52592' },
  { key: 'agendamento', label: 'Agendamento', desc: 'Marcações e disponibilidade', icon: CalendarClock, cor: '#5C6BC0' },
  { key: 'documentos', label: 'Documentos', desc: 'Arquivo, aprovações e fluxos', icon: FolderOpen, cor: '#F29900' },
  { key: 'email', label: 'Email', desc: 'Correio e campanhas', icon: Mail, cor: '#1A73E8' },
  { key: 'data', label: 'Relatórios', desc: 'Indicadores do negócio', icon: PieChart, cor: '#188038' },
  { key: 'chat', label: 'Assistente IA', desc: 'Pergunte o que precisar', icon: Sparkles, cor: COR_IA },
  { key: 'kb', label: 'Conhecimento IA', desc: 'O que a IA sabe da empresa', icon: BookOpen, cor: '#B06000' },
  { key: 'afiliados', label: 'Parcerias', desc: 'Afiliados e comissões', icon: Share2, cor: '#0097A7' },
  { key: 'settings', label: 'Definições', desc: 'Empresa, equipa e segurança', icon: Settings, cor: '#5F6368', fim: true },
  { key: 'superadmin', label: 'SaaS Global', desc: 'Painel do dono da plataforma', icon: Globe, cor: '#174EA6', fim: true },
];

const saudacao = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Bom dia' : h < 19 ? 'Boa tarde' : 'Boa noite';
};

const MODULOS_ECRA_INTEIRO: string[] = ['documentos', 'auto'];

const ROLE_PERMISSIONS: Record<string, string[]> = {
  superadmin: ['home', 'superadmin', 'hr', 'crm', 'data', 'chat', 'auto', 'wa', 'kb', 'email', 'settings', 'reunioes', 'afiliados', 'contabilidade', 'agendamento', 'documentos'],
  admin: ['home', 'hr', 'crm', 'data', 'chat', 'auto', 'wa', 'kb', 'email', 'settings', 'reunioes', 'afiliados', 'contabilidade', 'agendamento', 'documentos'],
  hr_manager: ['home', 'hr', 'chat', 'kb', 'email', 'reunioes', 'documentos'],
  rh_user: ['home', 'hr', 'chat', 'kb', 'reunioes'],
  sales_manager: ['home', 'crm', 'wa', 'email', 'data', 'chat', 'kb', 'reunioes', 'afiliados', 'agendamento', 'documentos'],
  agente: ['home', 'wa', 'chat', 'kb', 'email', 'reunioes', 'agendamento'],
  pending: [] // Bloqueado
};

function App() {
  const [activeModule, setActiveModule] = useState<'home' | 'hr' | 'crm' | 'data' | 'chat' | 'auto' | 'wa' | 'kb' | 'email' | 'settings' | 'superadmin' | 'reunioes' | 'afiliados' | 'contabilidade' | 'agendamento' | 'documentos'>('home');
  const [user, setUser] = useState<any>(null);
  const [token, setToken] = useState<string | null>(null);
  const [showLanding, setShowLanding] = useState<boolean>(true);
  const [meetingIdFromUrl, setMeetingIdFromUrl] = useState<string | undefined>(undefined);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Menu lateral: em ecrã largo fica fixo (e pode encolher só para ícones);
  // em ecrã estreito abre por cima do conteúdo, como no Gmail.
  const [estreito, setEstreito] = useState(() => window.matchMedia('(max-width: 1023px)').matches);
  const [navCompacto, setNavCompacto] = useState(() => localStorage.getItem('os_nav_compacto') === '1');
  const [navAberto, setNavAberto] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const mudar = () => { setEstreito(mq.matches); setNavAberto(false); };
    mq.addEventListener('change', mudar);
    return () => mq.removeEventListener('change', mudar);
  }, []);

  useEffect(() => {
    if (!navAberto) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setNavAberto(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [navAberto]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const authToken = localStorage.getItem('os_auth_token');
      const formData = new FormData();
      formData.append('avatar', file);
      const res = await fetch(import.meta.env.VITE_API_URL + '/api/users/me/avatar', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        const updatedUser = { ...user, avatar_url: data.avatar_url };
        setUser(updatedUser);
        localStorage.setItem('os_auth_user', JSON.stringify(updatedUser));
      } else {
        alert(data.error || 'Erro ao carregar imagem.');
      }
    } catch (err) {
      alert('Erro ao carregar imagem.');
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  useEffect(() => {
    // Intercetador Global de fetch para lidar com 401 Token Expirado
    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
      let response = await originalFetch(...args);
      if (response.status === 401) {
        try {
          const clone = response.clone();
          const data = await clone.json();
          if (data.error === 'Token inválido ou expirado.') {
            // Tentar renovar token
            const storedRefreshToken = localStorage.getItem('os_refresh_token');
            if (storedRefreshToken) {
              const refreshRes = await originalFetch(import.meta.env.VITE_API_URL + '/api/auth/refresh', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refresh_token: storedRefreshToken })
              });
              if (refreshRes.ok) {
                const refreshData = await refreshRes.json();
                if (refreshData.success) {
                  localStorage.setItem('os_auth_token', refreshData.access_token);
                  localStorage.setItem('os_refresh_token', refreshData.refresh_token);
                  
                  // Atualiza o estado da App (embora o state do React não seja atualizado aqui neste scope sincrono, atualiza o localStorage)
                  setToken(refreshData.access_token);

                  // Repetir pedido original com o novo token
                  const [url, options] = args;
                  const newOptions = {
                    ...options,
                    headers: {
                      ...(options?.headers || {}),
                      Authorization: `Bearer ${refreshData.access_token}`
                    }
                  };
                  response = await originalFetch(url, newOptions);
                  return response;
                }
              }
            }
            // Se falhar, logout
            window.dispatchEvent(new Event('auth-expired'));
          }
        } catch(e) {}
      }
      return response;
    };

    const handleExpired = () => {
      alert("A sua sessão expirou por motivos de segurança. Por favor, faça login novamente.");
      handleLogout();
    };
    window.addEventListener('auth-expired', handleExpired);

    // Verificar sessão existente
    const storedToken = localStorage.getItem('os_auth_token');
    const storedUser = localStorage.getItem('os_auth_user');
    if (storedToken && storedUser) {
      try {
        setToken(storedToken);
        setUser(JSON.parse(storedUser));
      } catch (e) {
        // Sessão local corrompida (ex.: JSON inválido) — limpar em vez de deixar a app crashar com ecrã branco
        console.error('Sessão local inválida, a limpar:', e);
        localStorage.removeItem('os_auth_token');
        localStorage.removeItem('os_refresh_token');
        localStorage.removeItem('os_auth_user');
      }
    }

    // Links diretos para um módulo (ex.: email de aprovação → ?modulo=documentos&doc=...)
    const moduloDoUrl = alvoDoUrl();
    if (moduloDoUrl) setActiveModule(moduloDoUrl as any);

    // Verificar query param de meeting e afiliados
    const params = new URLSearchParams(window.location.search);
    const mId = params.get('meetingId');
    if (mId) {
      setMeetingIdFromUrl(mId);
      params.delete('meetingId');
      window.history.replaceState({}, document.title, window.location.pathname + (params.toString() ? '?' + params.toString() : ''));
    }

    const ref = params.get('ref');
    if (ref) {
      localStorage.setItem('os_affiliate_ref', ref.toUpperCase());
      localStorage.setItem('os_affiliate_date', new Date().toISOString());
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    return () => {
      window.fetch = originalFetch;
      window.removeEventListener('auth-expired', handleExpired);
    };
  }, []);

  useEffect(() => {
    if (user && token && meetingIdFromUrl) {
      setActiveModule('reunioes');
      setShowLanding(false);
    }
  }, [user, token, meetingIdFromUrl]);

  // Sincronização Automática (Polling) de Módulos Contratados
  useEffect(() => {
    let interval: any;
    
    const syncUser = async () => {
      try {
        const res = await fetch(import.meta.env.VITE_API_URL + '/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.user) {
            const prevModules = JSON.stringify(user.modulos_contratados);
            const newModules = JSON.stringify(data.user.modulos_contratados);
            
            if (prevModules !== newModules || user.role !== data.user.role || user.nome !== data.user.nome || user.avatar_url !== data.user.avatar_url) {
              // Mescla em vez de substituir por completo: se este endpoint alguma vez
              // deixar de devolver um campo (ex: avatar_url), não apaga o que já tínhamos.
              const mergedUser = { ...user, ...data.user };
              setUser(mergedUser);
              localStorage.setItem('os_auth_user', JSON.stringify(mergedUser));
              
              // Se o módulo ativo deixar de ser permitido, volta silenciosamente para o Home
              let companyModules = data.user.modulos_contratados || [];
              const safeModules = [...companyModules, 'home', 'settings', 'superadmin'];
              
              if (data.user.role !== 'superadmin' && !safeModules.includes(activeModule) && !ROLE_PERMISSIONS[data.user.role]?.includes(activeModule)) {
                setActiveModule('home');
              }
            }
          }
        }
      } catch (err) {}
    };

    if (user && token) {
      syncUser(); // Run immediately on mount or when token/user changes initially
      interval = setInterval(syncUser, 30000); // 30 segundos
    }
    return () => clearInterval(interval);
  }, [user, token, activeModule]);

  // Outros módulos pedem para saltar para cá ("abrir este documento", "ver este email").
  // Fica antes dos "return" antecipados para a ordem dos hooks não mudar.
  useEffect(() => {
    const ouvir = (e: Event) => {
      const m = (e as CustomEvent).detail?.modulo;
      if (m && user?.role) setActiveModule(m);
    };
    window.addEventListener('os:navegar', ouvir);
    return () => window.removeEventListener('os:navegar', ouvir);
  }, [user]);

  const handleLogin = (userData: any, authToken: string, refreshToken?: string) => {
    setUser(userData);
    setToken(authToken);
    localStorage.setItem('os_auth_token', authToken);
    if (refreshToken) localStorage.setItem('os_refresh_token', refreshToken);
    localStorage.setItem('os_auth_user', JSON.stringify(userData));
  };

  const handleLogout = () => {
    setUser(null);
    setToken(null);
    setShowLanding(true);
    setActiveModule('home');
    localStorage.removeItem('os_auth_token');
    localStorage.removeItem('os_refresh_token');
    localStorage.removeItem('os_auth_user');
  };

  if (IS_AFFILIATE_PORTAL) {
    return <PortalAfiliado />;
  }

  const pathname = window.location.pathname;
  if (pathname.startsWith('/partilha/')) {
    return <PartilhaDocumento />;
  }
  if (pathname.startsWith('/carreiras')) {
    if (pathname.includes('/vaga/')) {
        return <CandidaturaForm />;
    }
    return <PortalCarreiras />;
  }

  if (pathname.startsWith('/termos')) {
    return <TermosServico />;
  }

  if (pathname.startsWith('/privacidade')) {
    return <PoliticaPrivacidade />;
  }

  if (pathname.startsWith('/cookies')) {
    return <PoliticaCookies />;
  }

  if (pathname.startsWith('/reuniao/')) {
    return <ReuniaoConvidado />;
  }

  if (pathname.startsWith('/redefinir-senha')) {
    return <RedefinirSenha />;
  }
  if (pathname.startsWith('/agendar/')) {
    return <PortalAgendamento />;
  }

  if (!user || !token) {
    if (showLanding) {
      return <><LandingPage onGoToApp={() => setShowLanding(false)} /><CookieBanner /></>;
    }
    return <><AuthScreen onLogin={handleLogin} onBack={() => setShowLanding(true)} /><CookieBanner /></>;
  }

  const navigateTo = (module: 'home' | 'hr' | 'crm' | 'data' | 'chat' | 'auto' | 'wa' | 'kb' | 'email' | 'settings' | 'superadmin' | 'reunioes' | 'afiliados' | 'contabilidade' | 'agendamento' | 'documentos') => {
    if (hasAccess(module)) {
      setActiveModule(module);
    }
  };


  const hasAccess = (module: string) => {
    if (!user || !user.role) return false;
    
    // Core modules that are always available
    if (['home', 'settings'].includes(module)) return true;

    // Superadmin panel is only for superadmins
    if (module === 'superadmin') return user.role === 'superadmin';

    // O servidor ja cruzou a licenca da empresa com as permissoes que o dono
    // deu a esta pessoa. Quando esse calculo chega, e esse que vale: ter aqui
    // uma segunda opiniao era como o sistema ficava a dizer uma coisa no ecra e
    // outra na API.
    if (Array.isArray(user.modulos_permitidos)) {
      return user.modulos_permitidos.includes(module);
    }

    // Sessao antiga, gravada antes das permissoes existirem: vale a licenca
    // cruzada com o papel, ate o /me responder (corre a cada 30 segundos).
    const companyModules = user.modulos_contratados || [];
    if (!companyModules.includes(module)) return false;
    if (user.role === 'superadmin') return true;
    const perms = ROLE_PERMISSIONS[user.role] || [];
    return perms.includes(module);
  };

  /**
   * Esta pessoa pode fazer isto? (ex: 'wa.auditoria')
   *
   * O servidor tambem verifica — esconder um botao nao fecha a porta. Isto
   * serve para nao mostrar o que ia dar erro.
   */
  const podeFazer = (accao: string) => {
    if (!user) return false;
    if (Array.isArray(user.accoes)) return user.accoes.includes(accao);
    // Sessao antiga: so quem manda em tudo e que ve o que e sensivel.
    return user.role === 'admin' || user.role === 'superadmin';
  };

  if (user.role === 'pending') {
    return (
      <div className="os-pendente">
        <div className="os-pendente-cartao">
          <Clock size={40} color="var(--os-accent)" />
          <h2>Conta a aguardar aprovação</h2>
          <p>
            O seu registo foi efetuado com sucesso. A conta fica pendente até um administrador lhe atribuir uma função; nessa altura recebe acesso às ferramentas.
          </p>
          <button type="button" className="odoo-btn" onClick={handleLogout}>Sair</button>
        </div>
      </div>
    );
  }

  const modulosVisiveis = MODULOS.filter(m => hasAccess(m.key));
  // Documentos e Autopilot precisam do ecrã todo: o menu só aparece quando se pede.
  const ecraInteiro = MODULOS_ECRA_INTEIRO.includes(activeModule);
  const navFlutuante = estreito || ecraInteiro;

  const alternarNav = () => {
    if (navFlutuante) { setNavAberto(a => !a); return; }
    setNavCompacto(c => {
      localStorage.setItem('os_nav_compacto', c ? '0' : '1');
      return !c;
    });
  };

  const irPara = (key: string) => {
    navigateTo(key as any);
    setNavAberto(false);
  };

  const itemNav = (m: { key: string; label: string; icon: any; cor: string }) => (
    <button
      key={m.key}
      type="button"
      className={`os-nav-item${activeModule === m.key ? ' ativo' : ''}`}
      onClick={() => irPara(m.key)}
      aria-current={activeModule === m.key ? 'page' : undefined}
      title={navCompacto && !navFlutuante ? m.label : undefined}
    >
      <IconeModulo icon={m.icon} cor={m.cor} />
      <span className="os-nav-rotulo">{m.label}</span>
    </button>
  );

  return (
    <div className="os-app">
      <GradienteIA />
      <header className="os-topbar">
        <div className="os-topbar-start">
          <button type="button" className="os-iconbtn" onClick={alternarNav} aria-label="Menu principal" aria-expanded={navFlutuante ? navAberto : !navCompacto}>
            <Menu size={24} />
          </button>
          <button type="button" className="os-brand" onClick={() => irPara('home')} title="Página inicial">
            <LogoMark size={32} />
            <span>BusinessOS</span>
          </button>
        </div>

        <PesquisaGlobal modulos={modulosVisiveis} onEscolherModulo={irPara} />

        <div className="os-topbar-end">
          {hasAccess('chat') && (
            <button type="button" className={`os-iconbtn os-ia-grad${activeModule === 'chat' ? ' ativo' : ''}`} onClick={() => irPara('chat')} aria-label="Assistente IA" title="Assistente IA">
              <Sparkles size={22} />
            </button>
          )}
          <input ref={avatarInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleAvatarChange} />
          <MenuConta
            user={user}
            aCarregar={uploadingAvatar}
            onAlterarFoto={() => !uploadingAvatar && avatarInputRef.current?.click()}
            onSair={handleLogout}
          />
        </div>
      </header>

      <div className="os-body">
        {navFlutuante && navAberto && <div className="os-nav-veu" onClick={() => setNavAberto(false)} />}
        <nav
          className={`os-nav${navFlutuante ? ' flutuante' : ''}${navFlutuante && navAberto ? ' aberto' : ''}${!navFlutuante && navCompacto ? ' compacto' : ''}`}
          aria-label="Módulos"
        >
          {itemNav({ key: 'home', label: 'Início', icon: Home, cor: '#1A73E8' })}
          {modulosVisiveis.filter(m => !m.fim).map(itemNav)}
          {modulosVisiveis.some(m => m.fim) && <div className="os-nav-sep" />}
          {modulosVisiveis.filter(m => m.fim).map(itemNav)}
        </nav>

        <main className={`os-main${navFlutuante ? ' sem-nav' : ''}`}>
          {activeModule === 'home' && (
            <div className="os-inicio">
              <h1>{saudacao()}, {user?.nome?.split(' ')[0] || 'Utilizador'}</h1>
              <p>{user?.empresa_nome ? `${user.empresa_nome} · ` : ''}Escolha por onde quer começar.</p>
              <h2>Módulos</h2>
              <div className="os-inicio-grelha">
                {modulosVisiveis.map(m => (
                  <button key={m.key} type="button" className="os-inicio-cartao" onClick={() => irPara(m.key)}>
                    <IconeModulo icon={m.icon} cor={m.cor} grande />
                    <span>
                      <strong>{m.label}</strong>
                      <small>{m.desc}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeModule !== 'home' && (
            <ErrorBoundary key={activeModule} compact>
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: 'var(--os-surface)' }}>
                {activeModule === 'hr' && <HrApp />}
                {activeModule === 'crm' && <CrmApp />}
                {activeModule === 'auto' && <AutomationApp onVoltar={() => navigateTo('home')} />}
                {activeModule === 'wa' && <WhatsAppChatApp podeFazer={podeFazer} />}
                {activeModule === 'kb' && <KnowledgeBaseApp />}
                {activeModule === 'email' && <EmailApp />}
                {activeModule === 'settings' && <SettingsApp />}
                {activeModule === 'superadmin' && user?.role === 'superadmin' && <SuperAdminApp />}
                {activeModule === 'superadmin' && user?.role !== 'superadmin' && (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '16px' }}>
                    <Shield size={48} color="var(--os-danger)" />
                    <h2 style={{ color: 'var(--os-text)', margin: 0, fontWeight: 400 }}>Acesso restrito</h2>
                    <p style={{ color: 'var(--os-text-2)' }}>Esta área é exclusiva do dono da plataforma.</p>
                  </div>
                )}
                {activeModule === 'reunioes' && <ReunioesApp initialMeetingId={meetingIdFromUrl} userName={user?.nome} />}
                {activeModule === 'data' && <DataApp />}
                {activeModule === 'afiliados' && <AfiliadosApp />}
                {activeModule === 'contabilidade' && <FinanceiroApp />}
                {activeModule === 'agendamento' && <AgendamentoApp />}
                {activeModule === 'documentos' && <DocumentosApp onVoltar={() => navigateTo('home')} />}

                {activeModule === 'chat' && (
                   <div className="odoo-content-area" style={{ padding: 0 }}>
                      {/* Sem maxWidth aqui. Havia um limite de 800px a espremer o
                          modulo inteiro: tirando os 272px da coluna das conversas,
                          sobravam pouco mais de 500px para a conversa, com o ecra
                          vazio dos dois lados. A largura de leitura e tratada
                          dentro do proprio ChatApp, onde so se aplica ao TEXTO. */}
                      <div style={{ width: '100%', height: '100%' }}>
                        <ChatApp />
                      </div>
                   </div>
                )}
              </div>
            </ErrorBoundary>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
