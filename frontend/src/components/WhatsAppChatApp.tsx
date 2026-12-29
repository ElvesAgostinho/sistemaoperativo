import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MessageSquare, Phone, MoreVertical, Search, Paperclip, Smile, Send, Bot, Settings, QrCode, Key, Plus, UserPlus, ClipboardList, Filter, Check, CheckCheck, Clock, AlertCircle, Users, Megaphone, LayoutTemplate, History, X, Eye, EyeOff, Copy, Pause, Play } from 'lucide-react';
import EmojiPicker from 'emoji-picker-react';
import { createClient } from '@supabase/supabase-js';
import WhatsAppGruposApp from './WhatsAppGruposApp';
import CampanhasApp from './CampanhasApp';
import TemplatesApp from './whatsapp/TemplatesApp';
import SeletorTemplate from './whatsapp/SeletorTemplate';
import FichaContacto from './whatsapp/FichaContacto';
import SeletorFluxo from './whatsapp/SeletorFluxo';
import MenuAccoesConversa from './whatsapp/MenuAccoesConversa';
import AuditoriaEmpresa from './whatsapp/AuditoriaEmpresa';
import MediaWhatsApp, { VoiceNotePlayer } from './whatsapp/MediaWhatsApp';
import MenuSeccoes from './whatsapp/MenuSeccoes';
import AvatarContacto from './whatsapp/AvatarContacto';
import TesteDosBotoes from './whatsapp/TesteDosBotoes';
import { useAlvo } from '../lib/navegacao';

// FIX #5 — Supabase client para Realtime (usa as mesmas variáveis de ambiente)
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://lmxuixmmrglrqxjrhpgn.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxteHVpeG1tcmdscnF4anJocGduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIzMzQwNTUsImV4cCI6MjA5NzkxMDA1NX0.PKEinmA2re0N5Y0UghpoGoerWjEYuugvF47RPXVHpoY';
const supabaseRealtime = createClient(supabaseUrl, supabaseAnonKey);

// FIX #2 — Formatação global de números de telefone (cobertura completa como grandes plataformas)
// Baseado na especificação E.164 com prefixos de país
const COUNTRY_PHONE_PREFIXES: Array<{ prefix: string; digits: number; country: string; format: (n: string) => string }> = [
    // África de Língua Portuguesa (PALOP)
    { prefix: '244', digits: 12, country: 'AO', format: (n) => `+244 ${n.slice(3,5)} ${n.slice(5,8)} ${n.slice(8)}` },
    { prefix: '351', digits: 12, country: 'PT', format: (n) => `+351 ${n.slice(3,6)} ${n.slice(6,9)} ${n.slice(9)}` },
    { prefix: '55',  digits: 12, country: 'BR', format: (n) => `+55 (${n.slice(2,4)}) ${n.slice(4, n.length-4)}-${n.slice(-4)}` },
    { prefix: '258', digits: 12, country: 'MZ', format: (n) => `+258 ${n.slice(3,5)} ${n.slice(5,8)} ${n.slice(8)}` },
    { prefix: '238', digits: 11, country: 'CV', format: (n) => `+238 ${n.slice(3,6)} ${n.slice(6)}` },
    { prefix: '239', digits: 10, country: 'ST', format: (n) => `+239 ${n.slice(3,5)} ${n.slice(5)}` },
    { prefix: '245', digits: 10, country: 'GW', format: (n) => `+245 ${n.slice(3,6)} ${n.slice(6)}` },
    // Europa
    { prefix: '44',  digits: 12, country: 'GB', format: (n) => `+44 ${n.slice(2,6)} ${n.slice(6)}` },
    { prefix: '49',  digits: 12, country: 'DE', format: (n) => `+49 ${n.slice(2,5)} ${n.slice(5)}` },
    { prefix: '33',  digits: 11, country: 'FR', format: (n) => `+33 ${n.slice(2,4)} ${n.slice(4,6)} ${n.slice(6,8)} ${n.slice(8)}` },
    { prefix: '34',  digits: 11, country: 'ES', format: (n) => `+34 ${n.slice(2,5)} ${n.slice(5,8)} ${n.slice(8)}` },
    { prefix: '39',  digits: 12, country: 'IT', format: (n) => `+39 ${n.slice(2,5)} ${n.slice(5,8)} ${n.slice(8)}` },
    { prefix: '31',  digits: 11, country: 'NL', format: (n) => `+31 ${n.slice(2,4)} ${n.slice(4,7)} ${n.slice(7)}` },
    { prefix: '32',  digits: 11, country: 'BE', format: (n) => `+32 ${n.slice(2,5)} ${n.slice(5)}` },
    { prefix: '41',  digits: 11, country: 'CH', format: (n) => `+41 ${n.slice(2,4)} ${n.slice(4,7)} ${n.slice(7)}` },
    { prefix: '43',  digits: 11, country: 'AT', format: (n) => `+43 ${n.slice(2,4)} ${n.slice(4)}` },
    { prefix: '48',  digits: 11, country: 'PL', format: (n) => `+48 ${n.slice(2,5)} ${n.slice(5,8)} ${n.slice(8)}` },
    // América
    { prefix: '1',   digits: 11, country: 'US/CA', format: (n) => `+1 (${n.slice(1,4)}) ${n.slice(4,7)}-${n.slice(7)}` },
    { prefix: '52',  digits: 12, country: 'MX', format: (n) => `+52 ${n.slice(2,4)} ${n.slice(4,8)} ${n.slice(8)}` },
    { prefix: '54',  digits: 13, country: 'AR', format: (n) => `+54 ${n.slice(2,4)} ${n.slice(4,8)}-${n.slice(8)}` },
    { prefix: '56',  digits: 11, country: 'CL', format: (n) => `+56 ${n.slice(2,3)} ${n.slice(3,7)} ${n.slice(7)}` },
    { prefix: '57',  digits: 12, country: 'CO', format: (n) => `+57 ${n.slice(2,5)} ${n.slice(5,8)} ${n.slice(8)}` },
    // África
    { prefix: '27',  digits: 11, country: 'ZA', format: (n) => `+27 ${n.slice(2,4)} ${n.slice(4,7)} ${n.slice(7)}` },
    { prefix: '234', digits: 13, country: 'NG', format: (n) => `+234 ${n.slice(3,6)} ${n.slice(6,9)} ${n.slice(9)}` },
    { prefix: '254', digits: 12, country: 'KE', format: (n) => `+254 ${n.slice(3,6)} ${n.slice(6,9)} ${n.slice(9)}` },
    { prefix: '233', digits: 12, country: 'GH', format: (n) => `+233 ${n.slice(3,5)} ${n.slice(5,8)} ${n.slice(8)}` },
    { prefix: '225', digits: 11, country: 'CI', format: (n) => `+225 ${n.slice(3,5)} ${n.slice(5,8)} ${n.slice(8)}` },
    // Ásia/Oceânia
    { prefix: '91',  digits: 12, country: 'IN', format: (n) => `+91 ${n.slice(2,7)} ${n.slice(7)}` },
    { prefix: '86',  digits: 13, country: 'CN', format: (n) => `+86 ${n.slice(2,5)} ${n.slice(5,9)} ${n.slice(9)}` },
    { prefix: '81',  digits: 12, country: 'JP', format: (n) => `+81 ${n.slice(2,4)} ${n.slice(4,8)} ${n.slice(8)}` },
    { prefix: '82',  digits: 12, country: 'KR', format: (n) => `+82 ${n.slice(2,4)} ${n.slice(4,8)} ${n.slice(8)}` },
    { prefix: '971', digits: 12, country: 'AE', format: (n) => `+971 ${n.slice(3,5)} ${n.slice(5,8)} ${n.slice(8)}` },
    { prefix: '966', digits: 12, country: 'SA', format: (n) => `+966 ${n.slice(3,5)} ${n.slice(5,8)} ${n.slice(8)}` },
    { prefix: '61',  digits: 11, country: 'AU', format: (n) => `+61 ${n.slice(2,5)} ${n.slice(5,8)} ${n.slice(8)}` },
];

function formatPhoneNumberGlobal(phone: string): string {
    if (!phone) return '';
    if (phone === '0' || phone === 'WhatsApp') return 'WhatsApp';
    if (phone.includes('@lid')) return 'ID Oculto (Anúncio)';
    
    const clean = phone.replace(/\D/g, '');
    if (!clean) return phone;
    
    // Tentar corresponder com prefixos do mais longo para o mais curto
    const sorted = [...COUNTRY_PHONE_PREFIXES].sort((a, b) => b.prefix.length - a.prefix.length);
    for (const entry of sorted) {
        if (clean.startsWith(entry.prefix) && clean.length >= entry.digits - 1) {
            try { return entry.format(clean); } catch { break; }
        }
    }
    
    // Fallback genérico
    if (clean.length >= 8) return '+' + clean;
    return phone;
}

interface Conversation {
    id: string;
    phone_number: string;
    contact_name: string;
    contact_picture?: string | null;
    status: string;
    last_message_at: string;
    etiquetas?: { nome: string; cor: string }[];
    last_client_message_at?: string;
    wa_channels: { name: string, provider: string };
    assigned_to?: string;
}

interface Message {
    id: string;
    content: string;
    direction: 'inbound' | 'outbound';
    created_at: string;
    status: string;
    agent_id?: string;
}

interface Agent {
    id: string;
    nome: string;
    role: string;
}

/** Dois dias diferentes? Entao vai um separador entre as mensagens. */
function mudouDeDia(lista: Message[], i: number): boolean {
    if (i === 0) return true;
    const dia = (x: any) => new Date(x.created_at).toDateString();
    return dia(lista[i]) !== dia(lista[i - 1]);
}

/** "Hoje", "Ontem", ou a data — como no WhatsApp. */
function rotuloDoDia(iso: string): string {
    const d = new Date(iso);
    const hoje = new Date();
    const ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
    const igual = (a: Date, b: Date) => a.toDateString() === b.toDateString();
    if (igual(d, hoje)) return 'Hoje';
    if (igual(d, ontem)) return 'Ontem';
    return d.toLocaleDateString('pt-PT', { day: '2-digit', month: 'long', year: 'numeric' });
}

/**
 * A primeira mensagem de uma sequencia do mesmo lado abre um grupo: leva mais
 * espaco por cima e as seguintes encostam-se. E o que faz uma conversa parecer
 * uma conversa em vez de uma lista de caixas soltas.
 */
function primeiroDoGrupo(lista: Message[], i: number): boolean {
    if (i === 0) return true;
    if (mudouDeDia(lista, i)) return true;
    return lista[i].direction !== lista[i - 1].direction;
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/**
 * A hora na lista de conversas: so a hora se foi hoje, "Ontem", ou o dia.
 * Antes aparecia sempre a hora, e uma conversa da semana passada as 20:07
 * parecia de hoje a noite.
 */
function horaNaLista(iso?: string): string {
    if (!iso) return '';
    const d = new Date(iso);
    const hoje = new Date();
    if (d.toDateString() === hoje.toDateString()) {
        return d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
    }
    const ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
    if (d.toDateString() === ontem.toDateString()) return 'Ontem';
    if (d.getFullYear() !== hoje.getFullYear()) return d.toLocaleDateString('pt-PT');
    return `${d.getDate()} ${MESES[d.getMonth()]}`;
}

/**
 * `podeFazer` vem do App, que o recebe do servidor. Esconder um botao nao fecha
 * a porta — a API verifica o mesmo — mas tambem nao se mostra a alguem um botao
 * que so lhe ia dar "nao tem permissao".
 */
export default function WhatsAppChatApp({ podeFazer }: { podeFazer?: (accao: string) => boolean }) {
    const pode = (a: string) => (podeFazer ? podeFazer(a) : true);
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [activeConv, setActiveConv] = useState<Conversation | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [aImportar, setAImportar] = useState(false);
    const [fichaAberta, setFichaAberta] = useState(false);
    const [avisoHistorico, setAvisoHistorico] = useState('');
    // Guarda o id da conversa activa "no instante" — usado para descartar
    // respostas de fetch que cheguem atrasadas de uma conversa já trocada.
    const activeConvIdRef = useRef<string | null>(null);
    const [inputText, setInputText] = useState('');
    const [loading, setLoading] = useState(false);
    
    // Emoji e Media
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    
    // View state: 'chats', 'groups', 'campaigns' ou 'settings'
    const [currentView, setCurrentView] = useState<'chats' | 'settings' | 'groups' | 'campaigns' | 'templates' | 'auditoria'>('chats');

    // Vindo da pesquisa da barra de topo: abre essa conversa assim que a lista a tiver.
    const convPendente = useRef<string | null>(null);
    useAlvo('wa', alvo => {
        if (!alvo.conversa) return;
        setCurrentView('chats');
        const c = conversations.find(x => String(x.id) === alvo.conversa);
        if (c) { setActiveConv(c); convPendente.current = null; }
        else convPendente.current = alvo.conversa;
    });
    useEffect(() => {
        if (!convPendente.current) return;
        const c = conversations.find(x => String(x.id) === convPendente.current);
        if (c) { setActiveConv(c); convPendente.current = null; }
    }, [conversations]);
    
    // Evolution API Settings
    const [showQr, setShowQr] = useState(false);
    const [qrCodeData, setQrCodeData] = useState<string | null>(null);
    const [connectMode, setConnectMode] = useState<'qr' | 'pairing'>('qr');
    const [pairingPhone, setPairingPhone] = useState('');
    const [pairingCode, setPairingCode] = useState<string | null>(null);
    const [qrStatus, setQrStatus] = useState<string>('');

    // Meta API Settings
    const [metaConfig, setMetaConfig] = useState({ appId: '', wabaId: '', phoneNumberId: '', accessToken: '', webhookUrl: '', verifyToken: '', appSecret: '' });
    const [metaTemChave, setMetaTemChave] = useState(false);
    // O token de acesso nunca volta do servidor. Isto diz se ha um guardado, para
    // o campo poder ficar vazio sem dar a entender que nao esta configurado.
    const [metaTemToken, setMetaTemToken] = useState(false);
    const [metaVerToken, setMetaVerToken] = useState(false);
    const [metaCopiado, setMetaCopiado] = useState(false);
    const [metaTeste, setMetaTeste] = useState<{ ok: boolean; texto: string } | null>(null);
    const [metaATestar, setMetaATestar] = useState(false);
    
    // Status connection
    const [evolutionStatus, setEvolutionStatus] = useState<'connected' | 'disconnected' | 'connecting'>('disconnected');
    // A faixa "O WhatsApp está desligado". Só para quem tem mesmo um número
    // pela Evolution — e com a última mensagem que entrou, para se perceber há
    // quanto tempo não chega nada.
    const [whatsDesligado, setWhatsDesligado] = useState<{ ultima: string | null } | null>(null);
    const [isSyncingChats, setIsSyncingChats] = useState(false);
    const [metaStatus, setMetaStatus] = useState<'disconnected' | 'saving' | 'connected' | 'error'>('disconnected');
    const [metaBusinessInfo, setMetaBusinessInfo] = useState<{name: string, phone: string} | null>(null);
    const [isSyncingTemplates, setIsSyncingTemplates] = useState(false);
    const [templates, setTemplates] = useState<any[]>([]);
    const [showTemplateModal, setShowTemplateModal] = useState(false);

    const [isBotPaused, setIsBotPaused] = useState<boolean>(false);
    const [aiFallbackEnabled, setAiFallbackEnabled] = useState<boolean>(true);
    const [savingAiFallback, setSavingAiFallback] = useState(false);

    // Multi-agent state
    const [agents, setAgents] = useState<Agent[]>([]);
    const [showAssignModal, setShowAssignModal] = useState(false);
    const [showAuditModal, setShowAuditModal] = useState(false);
    const [auditLogs, setAuditLogs] = useState<any[]>([]);
    const [filter, setFilter] = useState<'all' | 'mine' | 'unassigned'>('all');
    // A caixa de procura existia mas nao tinha valor nem onChange: escrevia-se
    // la dentro e nao acontecia nada. Com 97 conversas, isso e o unico sitio
    // por onde se encontra alguem.
    const [procura, setProcura] = useState('');
    
    // Retrieve user from localStorage
    const [currentUser, setCurrentUser] = useState<any>(null);
    useEffect(() => {
        const storedUser = localStorage.getItem('os_auth_user');
        if (storedUser) setCurrentUser(JSON.parse(storedUser));
    }, []);

    // Fotos de perfil do WhatsApp (CDN da Meta) expiram ao fim de algum tempo —
    // quando isso acontece, mostramos o círculo com a inicial em vez de um
    // ícone de imagem partida.
    const [brokenPictures, setBrokenPictures] = useState<Set<string>>(new Set());
    const markPictureBroken = (id: string) => setBrokenPictures(prev => prev.has(id) ? prev : new Set(prev).add(id));

    const formatPhoneNumber = (phone: string) => formatPhoneNumberGlobal(phone);

    // Um contacto "@lid" é alguém que o WhatsApp entregou sem o número (só com
    // um código interno). O sistema junta-o à conversa do número assim que o
    // descobre; até lá aparece assim — com o nome, se o WhatsApp o mandou.
    const displayContactName = (name: string, phone: string) => {
        const semNumero = String(phone || '').includes('@lid');
        const nomeValido = name && !name.includes('@lid') && !/^[+\d\s()-]+$/.test(name);
        if (nomeValido) return name;
        if (semNumero) return 'Contacto sem número';
        return name || formatPhoneNumber(phone);
    };

    // Empresas antigas nunca chegaram a ter modulos_contratados persistido —
    // mantém o mesmo comportamento "acesso total legado" que o App.tsx usa,
    // para não parecer que perderam um módulo que sempre tiveram.
    const LEGACY_DEFAULT_MODULES = ['hr', 'crm', 'reunioes', 'auto', 'wa', 'kb', 'email', 'data', 'chat', 'afiliados', 'contabilidade'];
    const hasChatLicense = (currentUser?.modulos_contratados || LEGACY_DEFAULT_MODULES).includes('chat');

    const fetchTemplates = async () => {
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/templates', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.templates) setTemplates(data.templates);
        } catch (err) {
            console.error('Failed to fetch templates', err);
        }
    };

    const handleSyncTemplates = async () => {
        setIsSyncingTemplates(true);
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/templates/sync', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) {
                fetchTemplates();
            } else {
                alert('Erro ao sincronizar templates: ' + (data.error || 'erro desconhecido no servidor.'));
            }
        } catch (err) {
            alert('Erro de rede ao sincronizar templates.');
        } finally {
            setIsSyncingTemplates(false);
        }
    };

    const CAMPO_META: React.CSSProperties = {
        width: '100%', boxSizing: 'border-box', padding: '10px 12px',
        border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none',
    };
    const AJUDA_META: React.CSSProperties = {
        fontSize: '11.5px', color: '#8696A0', marginTop: '5px', lineHeight: 1.55,
    };

    /** O que esta guardado, para o painel nao abrir sempre em branco. */
    const carregarConfigMeta = async () => {
        try {
            const r = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/config/meta', {
                headers: { Authorization: `Bearer ${localStorage.getItem('os_auth_token')}` },
            });
            const d = await r.json();
            if (!d.success) return;
            setMetaConfig(c => ({
                ...c,
                appId: d.appId || '',
                wabaId: d.wabaId || '',
                phoneNumberId: d.phoneNumberId || '',
                verifyToken: d.verifyToken || '',
                webhookUrl: d.webhookUrl || c.webhookUrl,
            }));
            setMetaTemToken(!!d.temToken);
            setMetaTemChave(!!d.temChaveDaApp);
            if (d.configurado) setMetaStatus('connected');
        } catch { /* o painel abre vazio, que e o que ja fazia */ }
    };

    useEffect(() => { carregarConfigMeta(); }, []);

    /** Qual token foi parar à Meta: o do ecrã ou o que estava guardado. */
    const descreverTokenUsado = (t?: { fim: string; tamanho: number; origem: string }) => {
        if (!t || !t.tamanho) return '';
        const origem = t.origem === 'guardado'
            ? 'foi usado o token JÁ GUARDADO (o campo estava em branco)'
            : 'foi usado o token que escreveu agora';
        return `

Para comparar: ${origem}, tem ${t.tamanho} caracteres e acaba em "${t.fim}".`;
    };

    const handleTestarMeta = async () => {
        setMetaATestar(true); setMetaTeste(null);
        try {
            const r = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/config/meta/testar', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${localStorage.getItem('os_auth_token')}`,
                },
                body: JSON.stringify({
                    phoneNumberId: metaConfig.phoneNumberId,
                    wabaId: metaConfig.wabaId,
                    accessToken: metaConfig.accessToken || undefined,
                }),
            });
            const d = await r.json();
            if (!r.ok || !d.success) {
                setMetaTeste({
                    ok: false,
                    texto: (d.error || 'Não foi possível falar com a Meta.')
                        + (d.diagnostico ? `

${d.diagnostico}` : '')
                        + descreverTokenUsado(d.tokenUsado),
                });
            } else {
                const partes = [d.nome, d.telefone].filter(Boolean).join(' — ');
                const mau = d.templatesOk === false
                    ? ' Mas o ID da conta WhatsApp Business não serve: os templates não vão sincronizar.'
                    : '';
                setMetaTeste({ ok: d.templatesOk !== false, texto: `Ligou: ${partes || 'número confirmado'}.${mau}` });
            }
        } catch {
            setMetaTeste({ ok: false, texto: 'Erro de rede a falar com o servidor.' });
        } finally {
            setMetaATestar(false);
        }
    };

    const handleSaveMeta = async () => {
        setMetaStatus('saving');
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/config/meta', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(metaConfig)
            });
            const data = await res.json();
            if (data.success) {
                setMetaStatus('connected');
                setMetaBusinessInfo({
                    name: data.businessName,
                    phone: data.businessPhone
                });
                setMetaConfig(c => ({ ...c, accessToken: '' }));
                carregarConfigMeta();
                fetchTemplates();
            } else {
                setMetaStatus('error');
                // Um alert() do navegador desaparece mal se carregue em OK, e
                // tapa o painel enquanto está aberto. A mensagem fica no sítio,
                // para se poder ler com calma e seguir os passos.
                setMetaTeste({
                    ok: false,
                    texto: (data.tokenDeVerificacaoGuardado
                        ? `${data.error}

${data.nota}`
                        : String(data.error || 'Não foi possível guardar.'))
                        + (data.diagnostico ? `

${data.diagnostico}` : '')
                        + descreverTokenUsado(data.tokenUsado),
                });
                if (data.tokenDeVerificacaoGuardado) carregarConfigMeta();
            }
        } catch (err) {
            setMetaStatus('error');
            alert("Erro de comunicação com o servidor.");
        }
    };

    const handleGenerateQr = async (numeroParaPareamento?: string) => {
        setShowQr(true);
        setQrStatus(numeroParaPareamento ? 'A gerar código de pareamento...' : 'A gerar QR Code da Evolution API...');
        setQrCodeData(null);
        setPairingCode(null);
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/evolution/instance', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(numeroParaPareamento ? { number: numeroParaPareamento } : {})
            });
            const data = await res.json();
            if (data.success) {
                if (data.pairingCode) {
                    setPairingCode(data.pairingCode);
                    setQrStatus('Introduza este código no WhatsApp...');
                } else if (data.qr) {
                    setQrCodeData(data.qr);
                    setQrStatus('Aguardando leitura no WhatsApp...');
                } else {
                    if (data.state === 'connected' || data.state === 'open') {
                        setEvolutionStatus('connected');
                        setShowQr(false);
                    } else {
                        setQrStatus(data.message || 'Instância já ligada!');
                    }
                }
            } else {
                setQrStatus('Erro: ' + data.error);
            }
        } catch (err) {
            setQrStatus('Erro de comunicação com o servidor local.');
        }
    };

    const handleResetMeta = () => {
        // O endereço do webhook não se "repõe": é o deste servidor, e é o mesmo
        // antes e depois. Antes voltava a ser "https://seu-dominio.com/…", um
        // exemplo que quem o copiasse levava tal e qual para a Meta.
        setMetaConfig(c => ({
            appId: '',
            wabaId: '',
            phoneNumberId: '',
            accessToken: '',
            verifyToken: '',
            appSecret: '',
            webhookUrl: c.webhookUrl,
        }));
        setMetaTemToken(false);
        setMetaTemChave(false);
        setMetaTeste(null);
        setMetaStatus('disconnected');
        setMetaBusinessInfo(null);
    };

    const fetchConversations = async () => {
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/conversations', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) {
                // Filtrar contactos @lid que possam existir na BD (limpeza de segurança)
                const filtered = (data.conversations || []).filter(
                    (c: Conversation) => !c.phone_number?.includes('@lid')
                );
                setConversations(filtered);
            }
        } catch(err) { console.error(err); }
    };
    
    const fetchAgents = async () => {
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/agents', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) setAgents(data.agents);
        } catch(err) { console.error(err); }
    };

    const fetchEvolutionState = async () => {
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/evolution/instance/state', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) {
                const isConnected = data.state === 'open' || data.state === 'connected';
                setEvolutionStatus(isConnected ? 'connected' : 'disconnected');
                setWhatsDesligado(data.temCanal && !isConnected ? { ultima: data.ultimaMensagemRecebida || null } : null);
                if (isConnected && showQr) {
                    setShowQr(false); // Fechar QR ao conectar
                }
            }
        } catch(err) { console.error(err); }
    };

    // Polling do QR code enquanto está visível
    useEffect(() => {
        let interval: any;
        if (showQr && evolutionStatus !== 'connected') {
            interval = setInterval(fetchEvolutionState, 3000);
        }
        return () => clearInterval(interval);
    }, [showQr, evolutionStatus]);

    // Gera o QR Code automaticamente ao abrir o modal no modo QR (o modo
    // pareamento espera o número antes de pedir qualquer coisa à API).
    useEffect(() => {
        if (showQr && connectMode === 'qr' && !qrCodeData && evolutionStatus !== 'connected') {
            handleGenerateQr();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showQr, connectMode]);

    // O QR Code do WhatsApp expira ao fim de ~20-25s (comportamento normal do
    // protocolo) — sem isto, ficávamos apenas a verificar se já tinha ligado,
    // para sempre, a mostrar sempre o mesmo código já expirado ("loop
    // infinito" do ponto de vista de quem tenta ligar). Gera um QR novo a
    // cada 25s enquanto o modal estiver aberto e ainda não estiver ligado.
    useEffect(() => {
        let refreshInterval: any;
        if (showQr && connectMode === 'qr' && evolutionStatus !== 'connected') {
            refreshInterval = setInterval(() => {
                handleGenerateQr();
            }, 25000);
        }
        return () => clearInterval(refreshInterval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showQr, connectMode, evolutionStatus]);

    // Interruptor geral do Assistente IA no WhatsApp — desativar uma automação
    // do Autopilot NÃO desliga isto; sem nenhuma automação a apanhar a
    // mensagem, é este fallback que responde a tudo. Isto dá controlo real.
    const fetchAiFallbackSetting = async () => {
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/settings', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) setAiFallbackEnabled(data.config?.ia_whatsapp_ativa !== 'false');
        } catch (err) { console.error(err); }
    };

    useEffect(() => { fetchAiFallbackSetting(); }, []);

    const toggleAiFallback = async () => {
        const novoValor = !aiFallbackEnabled;
        setSavingAiFallback(true);
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/settings', {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ configs: { ia_whatsapp_ativa: String(novoValor) } })
            });
            const data = await res.json();
            if (data.success) setAiFallbackEnabled(novoValor);
            else alert(data.error || 'Erro ao guardar.');
        } catch (err) {
            alert('Erro de comunicação com o servidor.');
        } finally {
            setSavingAiFallback(false);
        }
    };

    const handleEvolutionDisconnect = async () => {
        if (!confirm('Tem a certeza que deseja desconectar o WhatsApp?')) return;
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/evolution/instance/logout', {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            // Sem verificar isto, uma falha no logout (ex: Evolution API em
            // baixo) ficava sempre a mostrar "desconectado com sucesso" — o
            // WhatsApp continuava ligado do lado do servidor enquanto o ecrã
            // dizia o contrário.
            if (!res.ok || data.success === false) {
                alert('Erro ao desconectar o WhatsApp: ' + (data.error || 'erro desconhecido no servidor.'));
                return;
            }
            setEvolutionStatus('disconnected');
            setShowQr(false);
            // FIX #4 — Limpar estado local após desconectar
            if (data.cleared) {
                setConversations([]);
                setActiveConv(null);
                setMessages([]);
            }
            alert('WhatsApp desconectado com sucesso. As conversas foram arquivadas por segurança.');
        } catch(err) { alert('Erro de rede ao desconectar o WhatsApp.'); }
    };

    const handleSyncChats = async () => {
        setIsSyncingChats(true);
        try {
            const token = localStorage.getItem('os_auth_token');
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 60000); // 60s timeout
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/evolution/sync-chats', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            const data = await res.json();
            if (data.success) {
                alert(`Foram sincronizadas ${data.count} conversas antigas.`);
                fetchConversations();
            } else {
                alert('Erro ao sincronizar: ' + (data.error || 'Resposta inesperada do servidor.'));
            }
        } catch(err: any) {
            if (err.name === 'AbortError') {
                alert('A sincronização demorou demasiado tempo (timeout). Verifique a ligação à Evolution API.');
            } else {
                alert('Erro de ligação ao sincronizar conversas. Verifique a consola para detalhes.');
                console.error('[handleSyncChats]', err);
            }
        } finally {
            setIsSyncingChats(false);
        }
    };

    // FIX #5 — Supabase Realtime: subscription a wa_conversations
    useEffect(() => {
        fetchConversations();
        fetchAgents();
        fetchEvolutionState();

        // Polling moderado para conversas (fallback)
        const pollInterval = setInterval(() => fetchConversations(), 8000);
        // O estado do número de minuto a minuto: a faixa aparece se ele se desligar.
        const estadoInterval = setInterval(() => fetchEvolutionState(), 60000);

        // Realtime subscription em wa_conversations — o nome do canal tem de ser
        // único por montagem: o cliente Realtime do Supabase devolve o MESMO
        // canal já existente se pedires outra vez o mesmo nome, e o "leave" do
        // canal anterior (no cleanup, ao sair do módulo) é assíncrono — ao
        // voltar a entrar rapidamente, o canal antigo podia ainda estar a
        // meio de sair, e chamar `.on()` nele outra vez rebentava com uma
        // exceção dentro do efeito (apanhada pela ErrorBoundary do módulo).
        const convChannelTopic = `wa_conversations_realtime_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const convChannel = supabaseRealtime
            .channel(convChannelTopic)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_conversations' }, () => {
                fetchConversations();
            })
            .subscribe();

        return () => {
            clearInterval(pollInterval);
            clearInterval(estadoInterval);
            supabaseRealtime.removeChannel(convChannel);
        };
    }, []);

    const handleAssign = async (agentId: string) => {
        if (!activeConv) return;
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(`${import.meta.env.VITE_API_URL}/api/whatsapp/conversations/${activeConv.id}/assign`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ agent_id: agentId })
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                alert('Erro ao atribuir a conversa: ' + (data.error || 'erro desconhecido no servidor.'));
                return;
            }
            setShowAssignModal(false);
            fetchConversations();
            setActiveConv({...activeConv, assigned_to: agentId});
        } catch(err) { alert('Erro de rede ao atribuir a conversa.'); }
    };

    const handleViewAudit = async () => {
        if (!activeConv) return;
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(`${import.meta.env.VITE_API_URL}/api/whatsapp/conversations/${activeConv.id}/audit`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                // Antes, se isto falhasse, nao acontecia nada: a pessoa clicava e
                // o ecra ficava igual, sem saber se nao tinha permissao ou se o
                // sistema estava avariado.
                alert(data.error || 'Nao foi possivel abrir a auditoria.');
                return;
            }
            setAuditLogs(data.audit);
            setShowAuditModal(true);
        } catch(err) {
            console.error(err);
            alert('Erro de rede ao abrir a auditoria.');
        }
    };

    // FIX #5 — Supabase Realtime: subscription a wa_messages para a conversa activa
    useEffect(() => {
        if (!activeConv) return;

        // Limpa de imediato as mensagens da conversa anterior — sem isto ficam
        // visíveis (erradamente) até o fetch da nova conversa responder, e se a
        // pessoa mudar de conversa outra vez antes disso, a resposta antiga
        // podia chegar depois e sobrepor-se à conversa nova (condição de corrida).
        activeConvIdRef.current = activeConv.id;
        setMessages([]);

        fetchMessages();
        fetchBotStatus();

        // Realtime subscription em wa_messages para esta conversa — nome do
        // canal único por montagem (ver nota equivalente na subscrição de
        // wa_conversations acima) para não reutilizar um canal ainda a sair
        // ao trocar de conversa rapidamente.
        const msgChannel = supabaseRealtime
            .channel(`wa_messages_${activeConv.id}_${Date.now()}_${Math.random().toString(36).slice(2)}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'wa_messages',
                filter: `conversation_id=eq.${activeConv.id}`
            }, (payload) => {
                // Adicionar nova mensagem em tempo real sem fazer fetch completo
                setMessages(prev => {
                    const exists = prev.some(m => m.id === payload.new.id);
                    if (exists) return prev;
                    return [...prev, payload.new as Message];
                });
            })
            .on('postgres_changes', {
                event: 'UPDATE',
                schema: 'public',
                table: 'wa_messages',
                filter: `conversation_id=eq.${activeConv.id}`
            }, (payload) => {
                // Actualizar status (lida, entregue) em tempo real
                setMessages(prev => prev.map(m => m.id === payload.new.id ? { ...m, ...payload.new } : m));
            })
            .subscribe();

        // Polling leve como fallback (15s)
        const msgInterval = setInterval(() => fetchMessages(), 15000);

        return () => {
            clearInterval(msgInterval);
            supabaseRealtime.removeChannel(msgChannel);
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeConv?.id]);

    /**
     * Traz as mensagens antigas desta conversa que nunca chegaram a ser gravadas.
     * Faz falta porque, durante muito tempo, o que o utilizador enviava era
     * deitado fora à chegada — as conversas antigas ficaram só com um lado.
     */
    async function importarHistorico() {
        if (!activeConv || aImportar) return;
        setAImportar(true);
        setAvisoHistorico('');
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(`${import.meta.env.VITE_API_URL}/api/whatsapp/evolution/sync-mensagens`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ conversation_id: activeConv.id, limite: 200 })
            });
            const d = await res.json();
            if (!res.ok || !d.success) {
                setAvisoHistorico(d.error || 'Não foi possível trazer o histórico.');
            } else if (d.importadas === 0) {
                setAvisoHistorico('Já está tudo cá — não havia mensagens em falta.');
            } else {
                setAvisoHistorico(`${d.importadas} mensagem(ns) recuperada(s).`);
                await fetchMessages();
            }
        } catch {
            setAvisoHistorico('Não foi possível falar com o servidor.');
        } finally {
            setAImportar(false);
            setTimeout(() => setAvisoHistorico(''), 6000);
        }
    }

    /**
     * As mensagens que já saíram do ecrã mas ainda não voltaram do servidor.
     *
     * Sem isto, a recolha de 15 em 15 segundos substituía a lista inteira e a
     * mensagem acabada de enviar desaparecia — voltando só na recolha seguinte.
     * Guardá-las aqui é o que as mantém no sítio enquanto não estão gravadas.
     */
    const porConfirmar = useRef<Message[]>([]);

    /** Esta mensagem do servidor é a mesma que ficou por confirmar? */
    const aMesma = (local: Message, doServidor: Message) =>
        doServidor.direction === 'outbound'
        && (doServidor.content || '').trim() === (local.content || '').trim()
        && Math.abs(new Date(doServidor.created_at).getTime() - new Date(local.created_at).getTime()) < 5 * 60 * 1000;

    /** O que o servidor tem, mais o que ainda está a caminho. */
    const juntarComAsQueFaltam = (doServidor: Message[]): Message[] => {
        porConfirmar.current = porConfirmar.current.filter(
            local => !doServidor.some(sv => aMesma(local, sv))
        );
        if (!porConfirmar.current.length) return doServidor;
        return [...doServidor, ...porConfirmar.current];
    };

    async function fetchMessages() {
        if (!activeConv) return;
        const convId = activeConv.id;
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(`${import.meta.env.VITE_API_URL}/api/whatsapp/conversations/${convId}/messages`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            // A pessoa pode já ter mudado de conversa enquanto este pedido estava
            // em curso — se sim, esta resposta é de uma conversa antiga e não deve
            // sobrepor-se ao que está a ser mostrado agora.
            if (activeConvIdRef.current !== convId) return;
            if (!res.ok) {
                // Se a API ainda não existir, usa mensagens de demonstração
                const dummyMsgs: Message[] = [
                    { id: '1', content: 'Olá! Tenho interesse nos vossos serviços.', direction: 'inbound', created_at: new Date(Date.now() - 600000).toISOString(), status: 'read' },
                    { id: '2', content: 'Bom dia! Claro, com todo o gosto. Em que posso ajudar?', direction: 'outbound', created_at: new Date(Date.now() - 540000).toISOString(), status: 'read' },
                    { id: '3', content: 'Gostaria de saber mais sobre os preços.', direction: 'inbound', created_at: new Date(Date.now() - 480000).toISOString(), status: 'read' },
                ];
                setMessages(dummyMsgs);
                return;
            }
            const data = await res.json();
            if (data.messages) {
                setMessages(juntarComAsQueFaltam(data.messages));
            } else {
                setMessages([]);
            }
        } catch (err) {
            console.error('Failed to fetch messages, showing demo:', err);
            if (activeConvIdRef.current !== convId) return;
            // Em caso de erro de rede, mostra mensagens de demo para não ficar em branco
            const dummyMsgs: Message[] = [
                { id: '1', content: 'Olá! Tenho interesse nos vossos serviços.', direction: 'inbound', created_at: new Date(Date.now() - 600000).toISOString(), status: 'read' },
                { id: '2', content: 'Bom dia! Claro, com todo o gosto. Em que posso ajudar?', direction: 'outbound', created_at: new Date(Date.now() - 540000).toISOString(), status: 'read' },
            ];
            setMessages(dummyMsgs);
        }
    }

    async function fetchBotStatus() {
        if (!activeConv) return;
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(`${import.meta.env.VITE_API_URL}/api/whatsapp/bot-status/${activeConv.phone_number}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) {
                setIsBotPaused(data.paused);
            }
        } catch (err) {
            console.error('Failed to fetch bot status:', err);
        }
    }

    async function toggleBotStatus() {
        if (!activeConv) return;
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(`${import.meta.env.VITE_API_URL}/api/whatsapp/toggle-bot/${activeConv.phone_number}`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ paused: !isBotPaused })
            });
            const data = await res.json();
            if (data.success) {
                setIsBotPaused(data.paused);
            } else {
                alert('Erro ao mudar o estado do bot: ' + (data.error || 'erro desconhecido no servidor.'));
            }
        } catch (err) {
            alert('Erro de rede ao mudar o estado do bot.');
        }
    }

    const handleSend = async () => {
        if (!inputText.trim() || !activeConv) return;
        
        const newMsg: Message = {
            id: Date.now().toString(),
            content: inputText,
            direction: 'outbound',
            created_at: new Date().toISOString(),
            status: 'sending'
        };
        
        setMessages([...messages, newMsg]);
        porConfirmar.current = [...porConfirmar.current, newMsg];
        setInputText('');

        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/send', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ conversation_id: activeConv.id, content: inputText, type: 'text' })
            });
            const data = await res.json();
            if (data.success) {
                setMessages(prev => prev.map(m => m.id === newMsg.id ? { ...m, status: 'delivered' } : m));
                porConfirmar.current = porConfirmar.current.map(
                    m => (m.id === newMsg.id ? { ...m, status: 'delivered' } : m)
                );
                setIsBotPaused(true); // Humano respondeu, bot é pausado automaticamente
            } else {
                alert('Erro ao enviar mensagem: ' + (data.error || 'Erro desconhecido.'));
                setMessages(prev => prev.map(m => m.id === newMsg.id ? { ...m, status: 'failed' } : m));
                // Uma mensagem que falhou não volta do servidor: se ficasse por
                // confirmar, ficava no ecrã para sempre a dizer que falhou.
                porConfirmar.current = porConfirmar.current.filter(m => m.id !== newMsg.id);
            }
        } catch (err) {
            console.error(err);
            alert('Erro de rede ao enviar mensagem.');
            setMessages(prev => prev.map(m => m.id === newMsg.id ? { ...m, status: 'failed' } : m));
            porConfirmar.current = porConfirmar.current.filter(m => m.id !== newMsg.id);
        }
    };

    const handleSendMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || e.target.files.length === 0 || !activeConv) return;
        
        const file = e.target.files[0];
        
        // Limita a 16MB
        if (file.size > 16 * 1024 * 1024) {
            alert('O ficheiro excede o limite de 16MB.');
            return;
        }

        const reader = new FileReader();
        reader.onload = async (event) => {
            const base64Str = event.target?.result as string;
            // The result looks like: "data:image/png;base64,iVBORw..."
            // We can send this entirely and let the backend handle it.
            
            const newMsg: Message = {
                id: Date.now().toString(),
                content: `[MEDIA_BASE64:${base64Str}]`,
                direction: 'outbound',
                created_at: new Date().toISOString(),
                status: 'sending'
            };
            
            setMessages([...messages, newMsg]);
            
            try {
                const token = localStorage.getItem('os_auth_token');
                const res = await fetch(import.meta.env.VITE_API_URL + '/api/whatsapp/send-media', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                        conversation_id: activeConv.id, 
                        mediaBase64: base64Str,
                        fileName: file.name
                    })
                });
                const data = await res.json();
                if (data.success) {
                    setMessages(prev => prev.map(m => m.id === newMsg.id ? { ...m, status: 'delivered' } : m));
                    setIsBotPaused(true);
                } else {
                    alert('Erro ao enviar anexo: ' + (data.error || 'Erro desconhecido.'));
                    setMessages(prev => prev.map(m => m.id === newMsg.id ? { ...m, status: 'failed' } : m));
                }
            } catch (err) {
                console.error(err);
                alert('Erro de rede ao enviar anexo.');
                setMessages(prev => prev.map(m => m.id === newMsg.id ? { ...m, status: 'failed' } : m));
            }
        };
        reader.readAsDataURL(file);
    };

    if (currentView === 'auditoria') {
        return <AuditoriaEmpresa aoVoltar={() => setCurrentView('chats')} />;
    }

    if (currentView === 'groups') {
        return <WhatsAppGruposApp onNavigate={setCurrentView} />;
    }

    if (currentView === 'campaigns') {
        return <CampanhasApp onNavigate={setCurrentView} />;
    }

    if (currentView === 'templates') {
        return (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '12px 16px', borderBottom: '1px solid #DADCE0', background: 'white' }}>
                    <button onClick={() => setCurrentView('chats')} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', border: '1px solid #DADCE0', background: 'white', borderRadius: '8px', cursor: 'pointer', fontSize: '12.5px', fontWeight: 600, color: '#1F1F1F' }}>← Conversas</button>
                    <span style={{ fontWeight: 700, color: '#1F1F1F' }}>Templates de mensagem</span>
                </div>
                <TemplatesApp />
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', height: '100%', width: '100%', backgroundColor: 'var(--os-surface)' }}>
        {/* Estilos da conversa. Vivem aqui, no que esta sempre montado:
            estavam dentro do <style> do spinner do QR Code, que so existe
            enquanto se gera o codigo — por isso nunca chegavam a aplicar-se. */}
        <style>{`
                /* O cabecalho da conversa mede-se a si proprio: com a ficha do
                   contacto aberta numa janela estreita, a coluna da conversa fica
                   com pouco espaco e os botoes de cima saiam de vista. Em vez de
                   desaparecerem, encolhem — primeiro o rotulo do bot, depois o
                   nome do fluxo, ficando sempre os icones clicaveis. */
                /* Sem overflow:hidden aqui. Os menus do cabecalho (escolher fluxo,
                   tres pontos) abrem por baixo com position:absolute — cortar o que
                   sai da barra fazia-os desaparecer por completo. O nome do contacto
                   corta-se sozinho, com overflow no proprio texto. */
                /* O container-type nao e so medida: cria um contexto de
                   empilhamento novo. Isso prendia o z-index dos menus do
                   cabecalho (escolher fluxo, tres pontos) DENTRO desta barra, e
                   eles abriam por BAIXO das mensagens — que vem a seguir no
                   documento. O position relative com z-index poe a barra
                   inteira por cima da conversa, e os menus vao com ela. */
                .wa-topo {
                    container-type: inline-size;
                    position: relative;
                    z-index: 30;
                }
                /* Botao redondo so com icone, como nas aplicacoes Google:
                   area de clique a serio e um circulo por tras ao passar. */
                .wa-ib {
                    width: 40px; height: 40px; flex-shrink: 0;
                    border: none; border-radius: 50%; background: transparent;
                    color: var(--os-text-2); cursor: pointer;
                    display: inline-flex; align-items: center; justify-content: center;
                    transition: background .15s ease;
                }
                .wa-ib:hover { background: #E9EEF6; }
                .wa-ib[aria-expanded="true"] { background: var(--os-accent-soft); color: var(--os-accent); }

                /* O estado do bot e o botao para o parar, lado a lado: ver e
                   mudar no mesmo sitio. */
                .wa-bot-estado {
                    display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;
                    height: 32px; padding: 0 12px; border-radius: 8px;
                    background: #C4EED0; color: #0D652D;
                    font-size: 13px; font-weight: 500; white-space: nowrap;
                }
                .wa-bot-estado.pausado { background: #F1F3F4; color: var(--os-text-2); }
                .wa-bot-botao {
                    display: inline-flex; align-items: center; gap: 8px; flex-shrink: 0;
                    height: 36px; padding: 0 16px; border-radius: 18px;
                    border: 1px solid var(--os-outline); background: var(--os-surface);
                    color: var(--os-accent); font-family: inherit; font-size: 14px; font-weight: 500;
                    white-space: nowrap; cursor: pointer; transition: background .15s ease;
                }
                .wa-bot-botao:hover { background: #F0F4FC; }

                /* Com pouco espaco (ficha aberta, janela estreita) o cabecalho
                   encolhe por partes: primeiro sai o estado do bot, depois os
                   rotulos dos botoes, depois o nome do fluxo. Os icones ficam.
                   Vem depois das regras de base, senao estas ganhavam. */
                @container (max-width: 760px) {
                    .wa-bot-estado { display: none; }
                }
                @container (max-width: 600px) {
                    .wa-bot-rotulo { display: none; }
                    .wa-bot-botao { width: 36px; padding: 0; justify-content: center; }
                }
                @container (max-width: 500px) {
                    .wa-topo-accoes .wa-fluxo-nome { display: none; }
                }

                /* ---------- O fundo da conversa ----------
                   Liso. O padrao de desenhos era o do WhatsApp; aqui a conversa
                   vive dentro do BusinessOS, e o fundo nao tem de competir com
                   o que la esta escrito. */
                .wa-fundo { background: var(--os-surface); }
                .wa-fundo::-webkit-scrollbar { width: 6px; }
                .wa-fundo::-webkit-scrollbar-thumb { background: #DADCE0; border-radius: 3px; }
                .wa-fundo::-webkit-scrollbar-track { background: transparent; }

                /* ---------- Escrever ---------- */
                .wa-barra-escrever {
                    padding: 8px 16px 16px; background: var(--os-surface);
                    display: flex; align-items: center; gap: 4px; flex-shrink: 0;
                    container-type: inline-size;
                }
                .wa-escrever {
                    flex: 1; min-width: 0; height: 48px; box-sizing: border-box;
                    margin: 0 4px; padding: 0 20px;
                    border: 1px solid transparent; border-radius: 24px; outline: none;
                    background: #F1F4F9; color: var(--os-text);
                    font-family: inherit; font-size: 15px;
                    transition: background .15s ease, border-color .15s ease;
                }
                .wa-escrever:focus { background: var(--os-surface); border-color: var(--os-outline); }
                .wa-escrever::placeholder { color: #5F6368; }
                .wa-escrever:disabled { cursor: not-allowed; color: var(--os-text-3); }

                .wa-modelo {
                    display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;
                    height: 36px; padding: 0 14px; border-radius: 18px;
                    border: 1px solid var(--os-outline); background: var(--os-surface);
                    color: var(--os-accent); font-family: inherit; font-size: 13px; font-weight: 500;
                    white-space: nowrap; cursor: pointer; transition: background .15s ease;
                }
                .wa-modelo:hover { background: #F0F4FC; }
                .wa-modelo.cheio { background: var(--os-accent); border-color: var(--os-accent); color: #fff; }
                .wa-modelo.cheio:hover { background: var(--os-accent-hover); }
                /* Com a ficha aberta numa janela estreita, o "Template" fica so
                   com o icone, para sobrar espaco para escrever. */
                @container (max-width: 480px) {
                    .wa-modelo-rotulo { display: none; }
                    .wa-modelo:not(.cheio) { width: 36px; padding: 0; justify-content: center; }
                }

                .wa-enviar {
                    width: 48px; height: 48px; flex-shrink: 0;
                    border: none; border-radius: 50%;
                    background: var(--os-accent); color: #fff;
                    cursor: pointer; display: grid; place-items: center;
                    transition: background .15s ease, transform .1s ease;
                }
                .wa-enviar:hover { background: var(--os-accent-hover); }
                .wa-enviar:active { transform: scale(.93); }
                .wa-enviar:disabled { background: #E3E3E3; color: #9AA0A6; cursor: default; transform: none; }

                /* Quem tiver pedido menos movimento ao sistema nao leva com
                   nenhum: e uma definicao de acessibilidade, nao um gosto. */
                @media (prefers-reduced-motion: reduce) {
                    .wa-conversa, .wa-pastilha, .wa-procura, .wa-enviar, .wa-escrever, .wa-ib { transition: none; }
                }

                /* A barra das seccoes mede-se a si propria, para o nome da
                   seccao aberta poder desaparecer antes de o botao ser espremido.
                   O z-index deixa o menu das seccoes abrir por cima da lista. */
                .wa-topo-seccoes {
                    container-type: inline-size;
                    position: relative;
                    z-index: 30;
                }

                /* ---------- Lista de conversas ----------
                   Linhas sem separadores, avatar com iniciais a cor e a conversa
                   aberta marcada a azul claro, como nas listas do Gmail. */
                .wa-procura {
                    display: flex; align-items: center; gap: 10px;
                    height: 40px; box-sizing: border-box; padding: 0 14px; margin-bottom: 12px;
                    background: #F1F4F9; border-radius: 20px;
                    transition: background .15s ease, box-shadow .15s ease;
                }
                .wa-procura:focus-within {
                    background: var(--os-surface);
                    box-shadow: 0 1px 3px rgba(60,64,67,.3), 0 1px 3px 1px rgba(60,64,67,.15);
                }
                .wa-procura input::placeholder { color: #5F6368; }

                .wa-filtros { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
                .wa-filtros::-webkit-scrollbar { display: none; }

                .wa-pastilha {
                    display: inline-flex; align-items: center; flex-shrink: 0;
                    height: 32px; padding: 0 14px; border-radius: 8px;
                    border: 1px solid var(--os-outline); background: var(--os-surface); color: var(--os-text-2);
                    font-family: inherit; font-size: 13px; font-weight: 500;
                    white-space: nowrap; cursor: pointer;
                    transition: background .15s ease, color .15s ease, border-color .15s ease;
                }
                .wa-pastilha:hover { background: #F1F4F9; }
                .wa-pastilha-activa, .wa-pastilha-activa:hover {
                    background: var(--os-accent-soft); border-color: var(--os-accent-soft); color: var(--os-accent-ink);
                }

                /* A lista corre muito: uma barra fina incomoda menos. */
                .wa-lista::-webkit-scrollbar { width: 6px; }
                .wa-lista::-webkit-scrollbar-thumb { background: #DADCE0; border-radius: 3px; }
                .wa-lista::-webkit-scrollbar-thumb:hover { background: #BDC1C6; }
                .wa-lista::-webkit-scrollbar-track { background: transparent; }

                .wa-conversa {
                    display: flex; align-items: center; gap: 12px;
                    padding: 10px 16px 10px 20px; cursor: pointer;
                    transition: background-color .13s ease;
                }
                .wa-conversa:hover { background: #F3F6FB; }
                .wa-conversa-activa, .wa-conversa-activa:hover { background: #E8F0FE; }

                /* min-width:0 para o texto se poder cortar: sem isto o nome
                   longo empurrava a hora para fora da coluna. */
                .wa-conversa-corpo { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }

                .wa-conversa-linha1 { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
                .wa-conversa-nome {
                    font-size: 15px; color: var(--os-text); font-weight: 500;
                    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
                }
                .wa-conversa-hora { font-size: 12px; color: var(--os-text-2); flex-shrink: 0; }

                .wa-conversa-linha2 { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
                .wa-conversa-previa {
                    font-size: 13px; color: var(--os-text-2); min-width: 0;
                    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
                }
                .wa-conversa-sinais { display: flex; align-items: center; gap: 6px; flex-shrink: 0; color: var(--os-accent); }

                .wa-conversa-etiquetas { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
                /* A cor da etiqueta em fundo claro e letra forte, como os
                   marcadores do Gmail: le-se bem sem gritar. */
                .wa-etiqueta {
                    font-size: 11px; font-weight: 500; line-height: 16px;
                    padding: 1px 8px; border-radius: 6px; max-width: 120px;
                    color: var(--c); background: color-mix(in srgb, var(--c) 13%, #FFFFFF);
                    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
                }

                /* ---------- Mensagens ----------
                   Bolhas lisas e redondas: as nossas a azul claro a direita, as
                   do cliente a cinzento claro a esquerda. O canto do lado de
                   quem fala fica mais fechado, a apontar para ele. */
                .wa-linha { max-width: min(70%, 560px); margin-top: 3px; }
                .wa-linha.wa-minha { align-self: flex-end; }
                .wa-linha.wa-dele  { align-self: flex-start; }
                /* Espaco entre grupos, nao entre cada mensagem. */
                .wa-linha.wa-com-bico { margin-top: 12px; }

                .wa-balao {
                    padding: 8px 14px; border-radius: 18px;
                    color: var(--os-text); word-break: break-word;
                }
                .wa-minha .wa-balao { background: var(--os-accent-soft); border-bottom-right-radius: 4px; }
                .wa-dele  .wa-balao { background: #F1F4F9; border-bottom-left-radius: 4px; }

                /* Um balao que so tem uma imagem ou um video cola-a as bordas:
                   a moldura a toda a volta dava um ar de caixa dentro de caixa. */
                .wa-balao:has(> div > .wa-media:only-child) { padding: 4px 4px 6px; }

                /* A hora por baixo do texto, encostada a direita. */
                .wa-rodape {
                    display: flex; align-items: center; justify-content: flex-end;
                    gap: 4px; margin-top: 2px;
                    font-size: 11px; color: var(--os-text-2);
                }

                /* ---------- Separador de dia ---------- */
                .wa-dia { align-self: center; margin: 16px 0 4px; }
                .wa-dia span {
                    display: inline-block; padding: 4px 12px; border-radius: 12px;
                    background: #F1F4F9; color: var(--os-text-2);
                    font-size: 12px; font-weight: 500;
                }
`}</style>

            <div style={{ width: '30%', minWidth: '300px', maxWidth: '400px', borderRight: '1px solid var(--os-border-soft)', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--os-surface)' }}>
                <div className="wa-topo-seccoes" style={{
                    padding: '14px 12px 10px 20px', display: 'flex',
                    justifyContent: 'space-between', alignItems: 'center', gap: '10px',
                }}>
                    <h2 style={{
                        margin: 0, fontSize: '22px', fontWeight: 400, color: 'var(--os-text)',
                        minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                        WhatsApp
                    </h2>

                    {/* Eram seis icones sem nome encostados uns aos outros, a
                        sobreporem-se ao titulo nesta coluna de 300px. Agora e um
                        menu so, com cada seccao pelo nome. */}
                    <MenuSeccoes
                        actual={currentView}
                        aoEscolher={setCurrentView}
                        podeVerAuditoria={pode('wa.auditoria')}
                    />
                </div>

                {/* O número da Evolution está desligado: nada chega, nada responde.
                    Uma empresa ficou assim um mês sem dar por isso — o estado só
                    aparecia dentro de "Gestão de Canais". */}
                {whatsDesligado && (
                    <div role="alert" style={{ background: '#FCE8E6', color: '#8C1D18', margin: '0 16px 12px', padding: '12px 14px', borderRadius: '12px', fontSize: '13px', lineHeight: 1.5 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
                            <AlertCircle size={15} style={{ flexShrink: 0 }} /> O WhatsApp está desligado
                        </div>
                        <div style={{ marginTop: '2px' }}>
                            As mensagens dos clientes não estão a chegar e a automação não responde.
                            {whatsDesligado.ultima && <> Última mensagem recebida: {new Date(whatsDesligado.ultima).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}.</>}
                        </div>
                        <button onClick={() => setCurrentView('settings')} style={{ marginTop: '8px', height: '32px', padding: '0 14px', background: 'var(--os-danger)', color: '#fff', border: 'none', borderRadius: '16px', fontWeight: 500, fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit' }}>
                            Ligar agora
                        </button>
                    </div>
                )}

                {currentView === 'chats' ? (
                    <>
                        <div style={{ padding: '4px 16px 12px' }}>
                            <div className="wa-procura">
                                <Search size={18} color="#444746" style={{ flexShrink: 0 }} />
                                <input
                                    type="text"
                                    value={procura}
                                    onChange={e => setProcura(e.target.value)}
                                    placeholder="Pesquisar nome, número ou mensagem"
                                    aria-label="Pesquisar conversas"
                                    style={{ border: 'none', background: 'transparent', outline: 'none', width: '100%', minWidth: 0, fontSize: '14px', color: 'var(--os-text)', fontFamily: 'inherit' }}
                                />
                                {procura && (
                                    <button onClick={() => setProcura('')} aria-label="Limpar a procura"
                                        style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#444746', padding: 0, display: 'flex' }}>
                                        <X size={16} />
                                    </button>
                                )}
                            </div>

                            <div className="wa-filtros">
                                {([
                                    { id: 'all', rotulo: 'Todas' },
                                    { id: 'mine', rotulo: 'Minhas' },
                                    { id: 'unassigned', rotulo: 'Na fila' },
                                ] as const).map(f => (
                                    <button
                                        key={f.id}
                                        onClick={() => setFilter(f.id)}
                                        className={'wa-pastilha' + (filter === f.id ? ' wa-pastilha-activa' : '')}
                                    >
                                        {f.rotulo}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="wa-lista" style={{ flex: 1, overflowY: 'auto' }}>
                            {(() => {
                                const termo = procura.trim().toLowerCase();
                                const visiveis = conversations.filter(c => {
                                    if (filter === 'mine' && c.assigned_to !== currentUser?.id) return false;
                                    if (filter === 'unassigned' && c.assigned_to) return false;
                                    if (!termo) return true;
                                    // Procura pelo nome, pelo numero e pelo que foi dito:
                                    // quem procura "reserva" quer a conversa onde isso apareceu,
                                    // nao so o contacto que por acaso se chame assim.
                                    const nome = displayContactName(c.contact_name, c.phone_number).toLowerCase();
                                    const numero = String(c.phone_number || '').replace(/\D/g, '');
                                    const ultima = String((c as any).ultima_mensagem || '').toLowerCase();
                                    const etiquetas = ((c as any).etiquetas || []).map((e: any) => String(e.nome).toLowerCase()).join(' ');
                                    return nome.includes(termo)
                                        || numero.includes(termo.replace(/\D/g, '') || '\u0000')
                                        || ultima.includes(termo)
                                        || etiquetas.includes(termo);
                                });

                                if (visiveis.length === 0) {
                                    return (
                                        <div style={{ padding: '44px 24px', textAlign: 'center', color: 'var(--os-text-2)', fontSize: '14px', lineHeight: 1.6 }}>
                                            {termo
                                                ? <>Nenhuma conversa com <b>&ldquo;{procura}&rdquo;</b>.</>
                                                : filter === 'mine' ? 'Ainda nao tem conversas suas.'
                                                : filter === 'unassigned' ? 'Nao ha conversas a espera de ninguem.'
                                                : 'Ainda nao ha conversas.'}
                                        </div>
                                    );
                                }

                                return visiveis.map(conv => {
                                    const activa = activeConv?.id === conv.id;
                                    const ultima = (conv as any).ultima_mensagem as string;
                                    const minha = (conv as any).ultima_direccao === 'outbound';
                                    return (
                                        <div
                                            key={conv.id}
                                            onClick={() => setActiveConv(conv)}
                                            className={'wa-conversa' + (activa ? ' wa-conversa-activa' : '')}
                                        >
                                            <AvatarContacto
                                                nome={displayContactName(conv.contact_name, conv.phone_number)}
                                                telefone={conv.phone_number}
                                                foto={conv.contact_picture && !brokenPictures.has(conv.id) ? conv.contact_picture : null}
                                                onFotoFalhou={() => markPictureBroken(conv.id)}
                                            />

                                            <div className="wa-conversa-corpo">
                                                <div className="wa-conversa-linha1">
                                                    <span className="wa-conversa-nome">{displayContactName(conv.contact_name, conv.phone_number)}</span>
                                                    <span className="wa-conversa-hora">
                                                        {horaNaLista(conv.last_message_at)}
                                                    </span>
                                                </div>

                                                <div className="wa-conversa-linha2">
                                                    <span className="wa-conversa-previa">
                                                        {ultima
                                                            ? <>{minha && 'Eu: '}{ultima}</>
                                                            : <span style={{ color: 'var(--os-text-3)' }}>{formatPhoneNumber(conv.phone_number)}</span>}
                                                    </span>
                                                    <span className="wa-conversa-sinais">
                                                        {conv.status === 'bot' && <span title="O bot esta a responder"><Bot size={15} /></span>}
                                                        {conv.assigned_to && (
                                                            <span title={agents.find(a => a.id === conv.assigned_to)?.nome || 'Delegada'}>
                                                                <UserPlus size={14} />
                                                            </span>
                                                        )}
                                                    </span>
                                                </div>

                                                {!!(conv as any).etiquetas?.length && (
                                                    <div className="wa-conversa-etiquetas">
                                                        {(conv as any).etiquetas.slice(0, 3).map((et: any) => (
                                                            <span key={et.nome} title={et.nome} className="wa-etiqueta" style={{ '--c': et.cor } as React.CSSProperties}>{et.nome}</span>
                                                        ))}
                                                        {(conv as any).etiquetas.length > 3 && (
                                                            <span title={(conv as any).etiquetas.map((e: any) => e.nome).join(', ')}
                                                                className="wa-etiqueta" style={{ '--c': '#444746' } as React.CSSProperties}>
                                                                +{(conv as any).etiquetas.length - 3}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                });
                            })()}
                        </div>
                    </>
                ) : (
                    <div style={{ padding: '18px 16px', flex: 1, overflowY: 'auto', backgroundColor: '#fff' }}>
                        <h3 style={{ margin: '0 0 8px 0', color: '#1F1F1F', fontSize: '15px' }}>Gestão de Canais</h3>
                        <p style={{ margin: 0, fontSize: '12.5px', color: '#444746', lineHeight: 1.65 }}>
                            As definições abriram ao lado, onde há espaço para elas. Use o menu
                            aqui em cima para voltar às conversas.
                        </p>
                    </div>
                )}
            </div>

            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', backgroundColor: 'var(--os-surface)' }}>
                {currentView === 'chats' && activeConv ? (
                    <>
                        <div className="wa-topo" style={{ padding: '0 12px 0 20px', backgroundColor: 'var(--os-surface)', borderBottom: '1px solid var(--os-border-soft)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '64px', boxSizing: 'border-box', gap: '12px', flexShrink: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                                <AvatarContacto
                                    nome={displayContactName(activeConv.contact_name, activeConv.phone_number)}
                                    telefone={activeConv.phone_number}
                                    foto={activeConv.contact_picture && !brokenPictures.has(activeConv.id) ? activeConv.contact_picture : null}
                                    onFotoFalhou={() => markPictureBroken(activeConv.id)}
                                    onClick={() => setFichaAberta(v => !v)}
                                    title="Ver a ficha deste contacto"
                                />
                                <div
                                    onClick={() => setFichaAberta(v => !v)}
                                    title="Ver a ficha deste contacto"
                                    style={{ display: 'flex', flexDirection: 'column', cursor: 'pointer', minWidth: 0 }}
                                >
                                    <div style={{ fontWeight: 500, color: 'var(--os-text)', fontSize: '16px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {displayContactName(activeConv.contact_name, activeConv.phone_number)}
                                    </div>
                                    <div style={{ fontSize: '13px', color: 'var(--os-text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {formatPhoneNumber(activeConv.phone_number)}{(() => {
                                            // "(por ligar)" era o nome provisório de um canal Meta que
                                            // ainda não tinha sido confirmado. Mostrá-lo numa conversa a
                                            // funcionar diz à pessoa o contrário do que ela está a ver.
                                            const nome = activeConv.wa_channels?.name || '';
                                            if (/\(por ligar\)/i.test(nome)) return ' · API oficial';
                                            return nome ? ` · ${nome}` : '';
                                        })()}
                                    </div>
                                </div>
                            </div>
                            
                            {/* Acções do topo. Só o que se usa a toda a hora fica à
                                vista; o resto vive no menu dos três pontos, senão o
                                cabeçalho enche e o nome do contacto parte-se em três
                                linhas espremidas a um canto. */}
                            <div className="wa-topo-accoes" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                                <SeletorFluxo
                                    key={activeConv.id}
                                    conversaId={activeConv.id}
                                    botPausado={isBotPaused}
                                    onMudou={() => fetchMessages()}
                                />

                                <span
                                    className={'wa-bot-estado' + (isBotPaused ? ' pausado' : '')}
                                    title={isBotPaused ? 'As respostas automáticas estão paradas nesta conversa' : 'O bot está a responder a esta conversa'}
                                >
                                    <Bot size={16} /> {isBotPaused ? 'Bot pausado' : 'Bot a responder'}
                                </span>
                                <button
                                    onClick={toggleBotStatus}
                                    className="wa-bot-botao"
                                    title={isBotPaused ? 'Retomar as respostas automáticas' : 'Pausar as respostas automáticas'}
                                >
                                    {isBotPaused ? <Play size={16} /> : <Pause size={16} />}
                                    <span className="wa-bot-rotulo">{isBotPaused ? 'Retomar o bot' : 'Pausar o bot'}</span>
                                </button>

                                <MenuAccoesConversa
                                    fichaAberta={fichaAberta}
                                    onFicha={() => setFichaAberta(v => !v)}
                                    onHistorico={importarHistorico}
                                    aImportar={aImportar}
                                    onDelegar={() => setShowAssignModal(true)}
                                    onAuditoria={handleViewAudit}
                                    podeDelegar={pode('wa.delegar')}
                                    podeVerAuditoria={pode('wa.auditoria')}
                                />
                            </div>
                        </div>

                        <div className="wa-fundo" style={{ flex: 1, overflowY: 'auto', padding: '8px 24px 16px', display: 'flex', flexDirection: 'column' }}>
                            {avisoHistorico && (
                                <div style={{ alignSelf: 'center', backgroundColor: '#D3E3FD', color: '#0B57D0', fontSize: '12.5px', padding: '6px 14px', borderRadius: '8px' }}>
                                    {avisoHistorico}
                                </div>
                            )}
                            {messages.map((msg, i) => (
                                <React.Fragment key={msg.id}>
                                {mudouDeDia(messages, i) && (
                                    <div className="wa-dia"><span>{rotuloDoDia(msg.created_at)}</span></div>
                                )}
                                <div
                                    className={`wa-linha ${msg.direction === 'outbound' ? 'wa-minha' : 'wa-dele'}${primeiroDoGrupo(messages, i) ? ' wa-com-bico' : ''}`}
                                >
                                    <div className="wa-balao">
                                        <div style={{ fontSize: '14px', lineHeight: '20px', wordWrap: 'break-word', whiteSpace: 'pre-wrap' }}>
                                            {(() => {
                                                const content = msg.content || '';

                                                // FIX #6 — Suporte a [MEDIA_URL:...] (Supabase Storage)
                                                const mediaUrlMatch = content.match(/\[MEDIA_URL:(https?:\/\/[^\]]+)\]/);
                                                if (mediaUrlMatch) {
                                                    const cleanText = content.replace(mediaUrlMatch[0], '').trim();
                                                    const url = mediaUrlMatch[1];
                                                    // A MESMA peca que o editor de blocos mostra a quem
                                                    // configura o fluxo. Ver uma coisa no painel e o cliente
                                                    // receber outra foi o erro que mais vezes repeti.
                                                    const mediaEl = (
                                                        <div style={{ marginTop: cleanText ? '6px' : '0' }}>
                                                            <MediaWhatsApp url={url} outbound={msg.direction === 'outbound'} />
                                                        </div>
                                                    );
                                                    return (<>{cleanText && <div>{cleanText}</div>}{mediaEl}</>);
                                                }

                                                // Suporte legado a [MEDIA_BASE64:...] (para mensagens antigas)
                                                const mediaMatch = content.match(/\[MEDIA_BASE64:(data:([^;]+)(?:;name=([^;]+))?;base64,[\s\S]*?)\]/);
                                                if (mediaMatch) {
                                                    const cleanText = content.replace(mediaMatch[0], '').trim();
                                                    const dataUri = mediaMatch[1];
                                                    const mimeType = mediaMatch[2];
                                                    const fileNameParam = mediaMatch[3];
                                                    const downloadName = fileNameParam ? decodeURIComponent(fileNameParam) : 'ficheiro';
                                                    
                                                    let mediaElement = null;
                                                    if (mimeType.startsWith('image/')) {
                                                        mediaElement = <img src={dataUri} alt="media" title={downloadName} style={{ maxWidth: '100%', maxHeight: '300px', borderRadius: '8px', marginTop: cleanText ? '8px' : '0' }} />;
                                                    } else if (mimeType.startsWith('video/')) {
                                                        mediaElement = <video src={dataUri} controls style={{ maxWidth: '100%', maxHeight: '300px', borderRadius: '8px', marginTop: cleanText ? '8px' : '0' }} />;
                                                    } else if (mimeType.startsWith('audio/')) {
                                                        mediaElement = <VoiceNotePlayer src={dataUri} outbound={msg.direction === 'outbound'} />;
                                                    } else {
                                                        mediaElement = <a href={dataUri} download={downloadName} style={{ display: 'block', marginTop: cleanText ? '8px' : '0', color: '#0B57D0', textDecoration: 'underline' }}>Descarregar {downloadName}</a>;
                                                    }
                                                    return (<>{cleanText && <div>{cleanText}</div>}{mediaElement}</>);
                                                }

                                                // Placeholders internos (mídia que falhou a transferir da Evolution API,
                                                // ou um tipo de mensagem que ainda não sabemos processar) — nunca mostrar
                                                // o texto em bruto com chavetas, mostrar um estado limpo em vez disso.
                                                const UNAVAILABLE_LABELS: Record<string, string> = {
                                                    '[Imagem]': 'Imagem indisponível',
                                                    '[Vídeo]': 'Vídeo indisponível',
                                                    '[Áudio]': 'Áudio indisponível',
                                                    '[Sticker]': 'Sticker indisponível',
                                                    '[Media]': 'Tipo de mensagem não suportado',
                                                };
                                                if (UNAVAILABLE_LABELS[content]) {
                                                    return <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#747775', fontStyle: 'italic' }}><AlertCircle size={14} /> {UNAVAILABLE_LABELS[content]}</span>;
                                                }
                                                if (content.startsWith('[Documento]')) {
                                                    return <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#747775', fontStyle: 'italic' }}><AlertCircle size={14} /> Documento indisponível</span>;
                                                }
                                                if (content === '[Localização]') {
                                                    return <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#444746' }}>📍 Localização partilhada</span>;
                                                }

                                                return content;
                                            })()}
                                        </div>
                                        <div className="wa-rodape">
                                            {msg.direction === 'outbound' && msg.agent_id && (
                                                <span style={{ marginRight: 'auto', paddingRight: '8px', fontWeight: 500 }}>
                                                    {agents.find(a => a.id === msg.agent_id)?.nome || 'Agente'}
                                                </span>
                                            )}
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap' }}>
                                                {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                {msg.direction === 'outbound' && (
                                                    <>
                                                        {msg.status === 'sending' && <Clock size={12} color="#747775" />}
                                                        {msg.status === 'sent' && <Check size={15} color="#747775" />}
                                                        {(msg.status === 'delivered' || !msg.status) && <CheckCheck size={16} color="#747775" />}
                                                        {msg.status === 'read' && <CheckCheck size={16} color="#0B57D0" />}
                                                        {msg.status === 'failed' && <AlertCircle size={14} color="#B3261E" />}
                                                    </>
                                                )}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                </React.Fragment>
                            ))}
                        </div>

                        <div className="wa-barra-escrever">
                            {(() => {
                                let is24hLocked = false;
                                if (activeConv?.wa_channels?.provider === 'meta') {
                                    if (!activeConv.last_client_message_at) {
                                        is24hLocked = true;
                                    } else {
                                        const hours = (new Date().getTime() - new Date(activeConv.last_client_message_at).getTime()) / (1000 * 60 * 60);
                                        is24hLocked = hours > 24;
                                    }
                                }
                                
                                return is24hLocked ? (
                                    <>
                                        <input
                                            type="text"
                                            placeholder="Janela de 24h fechada. O cliente tem de responder primeiro."
                                            disabled
                                            className="wa-escrever"
                                        />
                                        <button onClick={() => setShowTemplateModal(true)} className="wa-modelo cheio">
                                            <LayoutTemplate size={16} /> Usar template
                                        </button>
                                    </>
                                ) : (
                                    <>
                                        <div style={{ position: 'relative' }}>
                                            <button
                                                className="wa-ib"
                                                aria-label="Emojis"
                                                title="Emojis"
                                                aria-expanded={showEmojiPicker}
                                                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                                            >
                                                <Smile size={22} />
                                            </button>
                                            {showEmojiPicker && (
                                                <div style={{ position: 'absolute', bottom: '48px', left: 0, zIndex: 100 }}>
                                                    <EmojiPicker
                                                        onEmojiClick={(emojiData) => setInputText(prev => prev + emojiData.emoji)}
                                                        width={300}
                                                        height={400}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                        <input type="file" ref={fileInputRef} style={{ display: 'none' }} onChange={handleSendMedia} accept="image/*,video/*,audio/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" />
                                        <button className="wa-ib" aria-label="Anexar ficheiro" title="Anexar ficheiro" onClick={() => fileInputRef.current?.click()}>
                                            <Paperclip size={22} />
                                        </button>
                                        <button
                                            onClick={() => setShowTemplateModal(true)}
                                            className="wa-modelo"
                                            title="Usar um template criado em WhatsApp -> Templates"
                                        >
                                            <LayoutTemplate size={16} /> <span className="wa-modelo-rotulo">Template</span>
                                        </button>
                                        <input
                                            type="text"
                                            value={inputText}
                                            onChange={e => setInputText(e.target.value)}
                                            onKeyDown={e => e.key === 'Enter' && handleSend()}
                                            placeholder="Escreva uma mensagem"
                                            aria-label="Mensagem"
                                            className="wa-escrever"
                                        />
                                        {/* Fica sempre no sitio, apagado sem texto: aparecer e
                                            desaparecer a cada letra mudava a largura da caixa. */}
                                        <button onClick={handleSend} className="wa-enviar" aria-label="Enviar" title="Enviar" disabled={!inputText.trim()}>
                                            <Send size={20} />
                                        </button>
                                    </>
                                );
                            })()}
                        </div>
                    </>
                ) : (
                    currentView === 'chats' ? (
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', textAlign: 'center', color: 'var(--os-text-2)' }}>
                            <div style={{ width: '88px', height: '88px', borderRadius: '50%', background: 'color-mix(in srgb, #1E8E3E 12%, #FFFFFF)', color: '#1E8E3E', display: 'grid', placeItems: 'center', marginBottom: '20px' }}>
                                <MessageSquare size={40} />
                            </div>
                            <h2 style={{ margin: '0 0 8px', fontWeight: 400, color: 'var(--os-text)', fontSize: '22px' }}>Escolha uma conversa</h2>
                            <p style={{ margin: 0, fontSize: '14px', maxWidth: '400px', lineHeight: '20px' }}>
                                As mensagens dos seus números de WhatsApp chegam à lista ao lado. O bot responde sozinho às conversas que seguem um fluxo do Autopilot.
                            </p>
                        </div>
                    ) : (
                        /* As definições vivem aqui, e não na coluna estreita das
                           conversas: um formulário com tokens e endereços de webhook
                           não cabe em 300px. A largura máxima existe porque um campo
                           esticado a 1200px é tão mau de ler como um espremido. */
                        <div style={{ flex: 1, overflowY: 'auto', backgroundColor: '#fff' }}>
                            <div style={{ maxWidth: '780px', margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>
                            <div style={{ padding: '24px 20px' }}>
                                <h3 style={{ margin: '0 0 20px 0', color: '#1F1F1F', fontSize: '19px' }}>Gestão de Canais</h3>

                                {/* Como os menus chegam ao cliente em cada numero: lista
                                    numerada na Evolution, botoes so pela Meta. */}
                                <TesteDosBotoes />

                                {hasChatLicense ? (
                                    <div style={{ border: `1px solid ${aiFallbackEnabled ? '#DADCE0' : '#F9DEDC'}`, borderRadius: '8px', padding: '16px', marginBottom: '20px', backgroundColor: aiFallbackEnabled ? 'white' : '#F9DEDC' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                            <Bot size={22} color={aiFallbackEnabled ? '#0B57D0' : '#747775'} />
                                            <div style={{ flex: 1 }}>
                                                <h4 style={{ margin: 0, fontSize: '15px', color: '#1F1F1F' }}>Assistente IA Automático</h4>
                                                <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: '#444746', lineHeight: 1.4 }}>
                                                    Responde sozinho no WhatsApp sempre que nenhuma automação do Autopilot apanha a mensagem
                                                    (usa tokens da OpenAI a cada resposta). <strong>Desativar uma automação não desliga isto.</strong>
                                                </p>
                                            </div>
                                            <div
                                                onClick={savingAiFallback ? undefined : toggleAiFallback}
                                                style={{
                                                    width: '40px', height: '20px', borderRadius: '8px', flexShrink: 0,
                                                    backgroundColor: aiFallbackEnabled ? '#0B57D0' : '#DADCE0',
                                                    position: 'relative', cursor: savingAiFallback ? 'wait' : 'pointer', transition: 'background-color 0.3s'
                                                }}
                                                title={aiFallbackEnabled ? 'Desativar Assistente IA no WhatsApp' : 'Ativar Assistente IA no WhatsApp'}
                                            >
                                                <div style={{
                                                    width: '16px', height: '16px', backgroundColor: 'white', borderRadius: '50%',
                                                    position: 'absolute', top: '2px', left: aiFallbackEnabled ? '22px' : '2px', transition: 'left 0.3s'
                                                }} />
                                            </div>
                                        </div>
                                        {!aiFallbackEnabled && (
                                            <p style={{ margin: '10px 0 0', fontSize: '12px', color: '#B3261E', fontWeight: 600 }}>
                                                Desativado — as mensagens que não caírem numa automação ficam sem resposta automática.
                                            </p>
                                        )}
                                    </div>
                                ) : (
                                    <div style={{ border: '1px solid #DADCE0', borderRadius: '8px', padding: '16px', marginBottom: '20px', backgroundColor: '#F1F3F4' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                            <Bot size={22} color="#747775" />
                                            <div style={{ flex: 1 }}>
                                                <h4 style={{ margin: 0, fontSize: '15px', color: '#1F1F1F' }}>Assistente IA Automático</h4>
                                                <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: '#444746', lineHeight: 1.4 }}>
                                                    Não incluído no seu plano atual. Contacte o suporte para ativar este módulo.
                                                </p>
                                            </div>
                                            <span style={{ fontSize: '11px', fontWeight: 700, color: '#444746', backgroundColor: '#DADCE0', padding: '4px 10px', borderRadius: '8px', flexShrink: 0 }}>Bloqueado</span>
                                        </div>
                                    </div>
                                )}

                                <div style={{ border: '1px solid #DADCE0', borderRadius: '8px', padding: '16px', marginBottom: '20px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                                        <QrCode size={24} color="#0B57D0" />
                                        <h4 style={{ margin: 0, fontSize: '16px', color: '#1F1F1F' }}>Evolution API (QR Code / Pareamento)</h4>
                                        {evolutionStatus === 'connected' && (
                                            <span style={{ marginLeft: 'auto', backgroundColor: '#E6F4EA', color: '#146C2E', padding: '4px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 'bold' }}>Ligado</span>
                                        )}
                                    </div>
                                    <p style={{ fontSize: '13px', color: '#444746', marginBottom: '16px' }}>
                                        Ligue o seu número do WhatsApp diretamente capturando o QR Code.
                                    </p>
                            
                                    {evolutionStatus === 'connected' ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                            <div style={{ padding: '16px', backgroundColor: '#E6F4EA', border: '1px solid #E6F4EA', borderRadius: '8px' }}>
                                                <h5 style={{ margin: '0 0 8px 0', fontSize: '14px', color: '#146C2E' }}>WhatsApp Conectado com Sucesso</h5>
                                                <p style={{ fontSize: '13px', color: '#146C2E', marginBottom: '12px', lineHeight: '1.4' }}>
                                                    O seu telemóvel está sincronizado e as mensagens já chegam ao sistema. O interruptor
                                                    "Assistente IA Automático" acima controla se a IA responde sozinha quando nenhuma automação apanha a mensagem.
                                                </p>
                                                <button 
                                                    onClick={handleEvolutionDisconnect}
                                                    style={{ padding: '8px 16px', backgroundColor: '#B3261E', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 500 }}
                                                >
                                                    Desconectar WhatsApp
                                                </button>
                                            </div>

                                            <div style={{ padding: '16px', backgroundColor: '#F1F3F4', border: '1px solid #DADCE0', borderRadius: '8px' }}>
                                                <h5 style={{ margin: '0 0 8px 0', fontSize: '14px', color: '#1F1F1F' }}>Sincronização Histórica</h5>
                                                <p style={{ fontSize: '13px', color: '#444746', marginBottom: '12px', lineHeight: '1.4' }}>
                                                    Importe manualmente as conversas mais recentes do seu telemóvel para visualizar o histórico de mensagens e as fotos de perfil dos contactos aqui no CRM.
                                                </p>
                                                <button 
                                                    onClick={handleSyncChats}
                                                    disabled={isSyncingChats}
                                                    style={{ padding: '8px 16px', backgroundColor: isSyncingChats ? '#747775' : '#1F1F1F', color: 'white', border: 'none', borderRadius: '8px', cursor: isSyncingChats ? 'wait' : 'pointer', fontSize: '13px', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '6px' }}
                                                >
                                                    {isSyncingChats ? 'A Sincronizar...' : 'Sincronizar Conversas Antigas'}
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <button onClick={() => { setConnectMode('qr'); setShowQr(true); }} style={{ width: '100%', padding: '10px', backgroundColor: '#0B57D0', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 500, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
                                            <Plus size={16} /> Ligar WhatsApp
                                        </button>
                                    )}
                                </div>

                                <div style={{ border: '1px solid #DADCE0', borderRadius: '8px', padding: '24px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                                        <Key size={24} color="#0B57D0" />
                                        <h4 style={{ margin: 0, fontSize: '18px', color: '#1F1F1F' }}>Meta Cloud API (Oficial)</h4>
                                
                                        {metaStatus === 'connected' && (
                                            <span style={{ marginLeft: 'auto', backgroundColor: '#E6F4EA', color: '#146C2E', padding: '4px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 'bold' }}>Ligado</span>
                                        )}
                                        {metaStatus === 'disconnected' && (
                                            <span style={{ marginLeft: 'auto', backgroundColor: '#E8EAED', color: '#444746', padding: '4px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 'bold' }}>Desligado</span>
                                        )}
                                    </div>
                                    <p style={{ fontSize: '14px', color: '#444746', marginBottom: '24px' }}>
                                        {metaStatus === 'connected' 
                                            ? <>A API do WhatsApp Business está ligada. Conectado ao negócio: <strong style={{color:'#1F1F1F'}}>{metaBusinessInfo?.name} ({metaBusinessInfo?.phone})</strong></>
                                            : 'A API está desligada. Preencha os dados e guarde para conectar o canal oficial.'}
                                    </p>
                            
                                    {metaStatus === 'connected' && (
                                        <div style={{ marginBottom: '24px', padding: '16px', backgroundColor: '#D3E3FD', border: '1px solid #D3E3FD', borderRadius: '8px' }}>
                                            <h5 style={{ margin: '0 0 8px 0', fontSize: '14px', color: '#0B57D0' }}>Gestão de Templates</h5>
                                            <p style={{ fontSize: '13px', color: '#0B57D0', marginBottom: '12px' }}>Sincronize os templates pré-aprovados na sua conta Meta.</p>
                                            <button 
                                                onClick={handleSyncTemplates} 
                                                disabled={isSyncingTemplates}
                                                style={{ padding: '8px 16px', backgroundColor: '#0B57D0', color: 'white', border: 'none', borderRadius: '8px', cursor: isSyncingTemplates ? 'wait' : 'pointer', fontSize: '13px', fontWeight: 500 }}
                                            >
                                                {isSyncingTemplates ? 'A Sincronizar...' : `Sincronizar Templates (${templates.length} ativos)`}
                                            </button>
                                        </div>
                                    )}
                            
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '13px', color: '#444746', marginBottom: '6px', fontWeight: 500 }}>ID do número de telefone</label>
                                            <input type="text" value={metaConfig.phoneNumberId} onChange={e => setMetaConfig({ ...metaConfig, phoneNumberId: e.target.value })} placeholder="Ex: 1108136615719262" style={CAMPO_META} />
                                            <div style={AJUDA_META}>Está no painel da Meta, em WhatsApp &rsaquo; Configuração da API.</div>
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '13px', color: '#444746', marginBottom: '6px', fontWeight: 500 }}>ID da conta WhatsApp Business</label>
                                            <input type="text" value={metaConfig.wabaId} onChange={e => setMetaConfig({ ...metaConfig, wabaId: e.target.value })} placeholder="Ex: 993787080042283" style={CAMPO_META} />
                                            <div style={AJUDA_META}>É com este que os templates são lidos. Sem ele, a sincronização de templates não funciona.</div>
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '13px', color: '#444746', marginBottom: '6px', fontWeight: 500 }}>Token de acesso permanente</label>
                                            <div style={{ position: 'relative' }}>
                                                <input
                                                    type={metaVerToken ? 'text' : 'password'}
                                                    value={metaConfig.accessToken}
                                                    onChange={e => setMetaConfig({ ...metaConfig, accessToken: e.target.value })}
                                                    placeholder={metaTemToken ? '••••••••••••••' : 'Cole aqui o token permanente'}
                                                    style={{ ...CAMPO_META, paddingRight: '40px' }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setMetaVerToken(v => !v)}
                                                    title={metaVerToken ? 'Esconder' : 'Mostrar'}
                                                    style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#444746', padding: 0, display: 'flex' }}
                                                >
                                                    {metaVerToken ? <EyeOff size={16} /> : <Eye size={16} />}
                                                </button>
                                            </div>
                                            <div style={AJUDA_META}>
                                                {metaTemToken
                                                    ? 'O token está oculto por segurança. Introduza-o novamente só se o quiser mudar — deixar em branco mantém o actual.'
                                                    : 'Um token permanente, não o temporário de 24 horas: esse expira e o canal cai sozinho.'}
                                            </div>
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '13px', color: '#444746', marginBottom: '6px', fontWeight: 500 }}>Token de verificação do webhook</label>
                                            <input type="text" value={metaConfig.verifyToken} onChange={e => setMetaConfig({ ...metaConfig, verifyToken: e.target.value })} placeholder="Crie um token de verificação personalizado" style={CAMPO_META} />
                                            <div style={AJUDA_META}>Uma palavra-passe criada por si. Tem de ser igual à que puser nas configurações do webhook da Meta.</div>
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '13px', color: '#444746', marginBottom: '6px', fontWeight: 500 }}>Chave secreta da aplicação (App Secret)</label>
                                            <input
                                                type="password"
                                                value={metaConfig.appSecret}
                                                onChange={e => setMetaConfig({ ...metaConfig, appSecret: e.target.value })}
                                                placeholder={metaTemChave ? '••••••••••••••' : 'Definições básicas da aplicação Meta → Chave secreta'}
                                                style={CAMPO_META}
                                            />
                                            <div style={AJUDA_META}>
                                                É com esta que confirmamos que um aviso veio mesmo da Meta e não de outra
                                                pessoa que descobriu o endereço. {metaTemChave
                                                    ? 'Já há uma guardada — deixar em branco mantém a actual.'
                                                    : 'Sem ela, qualquer um que saiba o endereço do webhook pode injectar mensagens falsas nesta conta.'}
                                            </div>
                                        </div>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '13px', color: '#444746', marginBottom: '6px', fontWeight: 500 }}>URL de callback do webhook</label>
                                            <div style={{ display: 'flex', gap: '8px' }}>
                                                <input type="text" value={metaConfig.webhookUrl} readOnly style={{ ...CAMPO_META, backgroundColor: '#E8EAED', color: '#444746' }} />
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        navigator.clipboard?.writeText(metaConfig.webhookUrl);
                                                        setMetaCopiado(true);
                                                        setTimeout(() => setMetaCopiado(false), 1800);
                                                    }}
                                                    title="Copiar"
                                                    style={{ padding: '0 13px', border: '1px solid #DADCE0', borderRadius: '8px', background: '#fff', cursor: 'pointer', color: '#0B57D0', flexShrink: 0, display: 'flex', alignItems: 'center', gap: '5px', fontSize: '13px', fontFamily: 'inherit' }}
                                                >
                                                    {metaCopiado ? <><Check size={14} /> Copiado</> : <><Copy size={14} /> Copiar</>}
                                                </button>
                                            </div>
                                            <div style={AJUDA_META}>Use este endereço como callback do webhook no painel da aplicação Meta.</div>
                                        </div>
                                    </div>

                                    {metaTeste && (
                                        <div style={{
                                            marginBottom: '12px', padding: '11px 13px', borderRadius: '8px', fontSize: '13px', lineHeight: 1.65,
                                            whiteSpace: 'pre-wrap',
                                            background: metaTeste.ok ? '#E8F5EC' : '#FDECEC',
                                            border: `1px solid ${metaTeste.ok ? '#A8D5B8' : '#F5B5B5'}`,
                                            color: metaTeste.ok ? '#146C2E' : '#B91C1C',
                                        }}>
                                            {metaTeste.texto}
                                        </div>
                                    )}

                                    <div style={{ display: 'flex', gap: '12px' }}>
                                        <button
                                            onClick={handleTestarMeta}
                                            disabled={metaATestar || !metaConfig.phoneNumberId}
                                            style={{ padding: '12px 16px', backgroundColor: '#fff', color: '#0B57D0', border: '1px solid #0B57D0', borderRadius: '8px', cursor: (metaATestar || !metaConfig.phoneNumberId) ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize: '14px', fontFamily: 'inherit', flexShrink: 0 }}
                                        >
                                            {metaATestar ? 'A testar...' : 'Testar ligação à API'}
                                        </button>
                                        <button 
                                            onClick={handleSaveMeta}
                                            disabled={metaStatus === 'saving' || (!metaConfig.accessToken && !metaTemToken) || !metaConfig.verifyToken || !metaConfig.phoneNumberId}
                                            style={{ flex: 1, padding: '12px', backgroundColor: metaStatus === 'saving' ? '#747775' : '#0B57D0', color: 'white', border: 'none', borderRadius: '8px', cursor: (metaStatus === 'saving' || (!metaConfig.accessToken && !metaTemToken) || !metaConfig.verifyToken || !metaConfig.phoneNumberId) ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize: '14px' }}
                                        >
                                            {metaStatus === 'saving' ? 'A Guardar e Conectar...' : 'Testar e Guardar Configurações'}
                                        </button>
                                        <button
                                            onClick={handleResetMeta}
                                            style={{ padding: '12px', backgroundColor: '#B3261E', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '14px' }}
                                            title="Repor Configurações"
                                        >
                                            Repor
                                        </button>
                            </div>
                        </div>

                    </div>
                            </div>
                        </div>
                    )
                )}
            </div>

            {/* Ficha do lead: quem escreve para o WhatsApp da empresa e um lead, e
                ate agora nao havia por onde lhe pegar sem sair da conversa. */}
            {currentView === 'chats' && activeConv && fichaAberta && (
                <FichaContacto
                    key={activeConv.id}
                    conversaId={activeConv.id}
                    onFechar={() => setFichaAberta(false)}
                    onNomeMudado={() => fetchConversations()}
                />
            )}

            {/* Seletor de templates: escrever à mão ou usar um modelo já criado */}
            {showTemplateModal && activeConv && (
                <SeletorTemplate
                    conversaId={activeConv.id}
                    canalProvider={activeConv?.wa_channels?.provider}
                    nomeContacto={activeConv.contact_name}
                    telefone={activeConv.phone_number}
                    onFechar={() => setShowTemplateModal(false)}
                    onEnviado={() => { fetchMessages(); fetchConversations(); }}
                    onInserirTexto={(texto: string) => setInputText(texto)}
                />
            )}

            {/* Modal Atribuir Agente */}
            {showAssignModal && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div style={{ backgroundColor: 'white', width: '400px', borderRadius: '8px', padding: '24px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                            <h3 style={{ margin: 0, fontSize: '18px', color: '#1F1F1F' }}>Atribuir Conversa</h3>
                            <button onClick={() => setShowAssignModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px' }}>&times;</button>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '300px', overflowY: 'auto' }}>
                            <button 
                                onClick={() => handleAssign('')}
                                style={{ padding: '12px', textAlign: 'left', backgroundColor: !activeConv?.assigned_to ? '#E8EAED' : 'white', border: '1px solid #DADCE0', borderRadius: '8px', cursor: 'pointer' }}
                            >
                                <strong style={{ display: 'block', color: '#1F1F1F' }}>Sem Atribuição</strong>
                                <span style={{ fontSize: '12px', color: '#444746' }}>Devolver para a fila geral</span>
                            </button>
                            {agents.map(agent => (
                                <button 
                                    key={agent.id}
                                    onClick={() => handleAssign(agent.id)}
                                    style={{ padding: '12px', textAlign: 'left', backgroundColor: activeConv?.assigned_to === agent.id ? '#E6F4EA' : 'white', border: '1px solid #DADCE0', borderRadius: '8px', cursor: 'pointer', borderColor: activeConv?.assigned_to === agent.id ? '#146C2E' : '#DADCE0' }}
                                >
                                    <strong style={{ display: 'block', color: '#1F1F1F' }}>{agent.nome}</strong>
                                    <span style={{ fontSize: '12px', color: '#444746' }}>{agent.role}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Auditoria */}
            {showAuditModal && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div style={{ backgroundColor: 'white', width: '500px', borderRadius: '8px', padding: '24px', maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                            <h3 style={{ margin: 0, fontSize: '18px', color: '#1F1F1F' }}>Auditoria da Conversa</h3>
                            <button onClick={() => setShowAuditModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px' }}>&times;</button>
                        </div>
                        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            {auditLogs.length === 0 ? (
                                <div style={{ color: '#444746', textAlign: 'center', padding: '20px' }}>Sem registos de auditoria para esta conversa.</div>
                            ) : (
                                auditLogs.map(log => (
                                    <div key={log.id} style={{ padding: '12px', backgroundColor: '#F1F3F4', borderRadius: '8px', borderLeft: '4px solid #0B57D0' }}>
                                        <div style={{ fontSize: '12px', color: '#444746', marginBottom: '4px' }}>{new Date(log.created_at).toLocaleString()}</div>
                                        <div style={{ color: '#1F1F1F', fontSize: '14px' }}>
                                            <strong>{log.performed_by_name}</strong> {log.details}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Seguro de Ligação — QR Code ou Código de Pareamento */}
            {showQr && evolutionStatus !== 'connected' && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, backdropFilter: 'blur(4px)' }}>
                    <div style={{ backgroundColor: 'white', width: '400px', borderRadius: '8px', padding: '32px', display: 'flex', flexDirection: 'column', alignItems: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
                            <div style={{ backgroundColor: '#DADCE0', padding: '8px', borderRadius: '50%' }}>
                                <QrCode size={24} color="#1F1F1F" />
                            </div>
                            <h3 style={{ margin: 0, fontSize: '20px', color: '#1F1F1F' }}>Ligar WhatsApp</h3>
                        </div>

                        <div style={{ display: 'flex', width: '100%', backgroundColor: '#E8EAED', borderRadius: '8px', padding: '4px', marginBottom: '20px' }}>
                            <button
                                onClick={() => { setConnectMode('qr'); setPairingCode(null); setQrCodeData(null); handleGenerateQr(); }}
                                style={{ flex: 1, padding: '9px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600, backgroundColor: connectMode === 'qr' ? 'white' : 'transparent', color: connectMode === 'qr' ? '#1F1F1F' : '#444746', boxShadow: connectMode === 'qr' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}
                            >
                                QR Code
                            </button>
                            <button
                                onClick={() => { setConnectMode('pairing'); setPairingCode(null); setQrCodeData(null); setQrStatus(''); }}
                                style={{ flex: 1, padding: '9px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600, backgroundColor: connectMode === 'pairing' ? 'white' : 'transparent', color: connectMode === 'pairing' ? '#1F1F1F' : '#444746', boxShadow: connectMode === 'pairing' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}
                            >
                                Código de Pareamento
                            </button>
                        </div>

                        {connectMode === 'qr' ? (
                            <>
                                <div style={{ width: '260px', height: '260px', backgroundColor: '#F1F3F4', border: qrCodeData ? 'none' : '2px dashed #DADCE0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#444746', borderRadius: '8px', overflow: 'hidden', marginBottom: '20px', position: 'relative' }}>
                                    {qrCodeData ? (
                                        <img src={qrCodeData} alt="QR Code" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                                    ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                                            <div className="spinner" style={{ width: '24px', height: '24px', border: '3px solid #DADCE0', borderTopColor: '#0B57D0', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                                            <span style={{ fontSize: '14px', fontWeight: 500 }}>A gerar QR Code...</span>
                                            <style>{`@keyframes spin { to { transform: rotate(360deg); } }
                                            `}</style>
                                        </div>
                                    )}
                                </div>

                                <div style={{ width: '100%', padding: '12px', backgroundColor: '#E8EAED', borderRadius: '8px', marginBottom: '24px' }}>
                                    <span style={{ fontSize: '14px', color: '#1F1F1F', fontWeight: 500, textAlign: 'center', display: 'block' }}>
                                        {qrStatus || 'Aguarde um momento...'}
                                    </span>
                                    {qrCodeData && (
                                        <span style={{ fontSize: '11.5px', color: '#444746', textAlign: 'center', display: 'block', marginTop: '4px' }}>
                                            O código renova-se automaticamente a cada 25 segundos.
                                        </span>
                                    )}
                                </div>

                                <div style={{ display: 'flex', gap: '12px', width: '100%' }}>
                                    <button onClick={() => setShowQr(false)} style={{ flex: 1, padding: '12px', border: '1px solid #DADCE0', background: 'white', color: '#444746', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 500 }}>
                                        Cancelar
                                    </button>
                                    <button onClick={() => handleGenerateQr()} style={{ flex: 1, padding: '12px', border: 'none', background: '#0B57D0', color: 'white', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.59-11.12l5.67 5.67"/></svg>
                                        Atualizar
                                    </button>
                                </div>
                            </>
                        ) : (
                            <>
                                {!pairingCode ? (
                                    <>
                                        <p style={{ fontSize: '13px', color: '#444746', textAlign: 'center', margin: '0 0 16px' }}>
                                            Introduza o número do WhatsApp a ligar (com indicativo do país) para gerar um código de pareamento.
                                        </p>
                                        <input
                                            value={pairingPhone}
                                            onChange={e => setPairingPhone(e.target.value)}
                                            placeholder="Ex: 244923456789"
                                            style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #DADCE0', fontSize: '15px', marginBottom: '20px', boxSizing: 'border-box', textAlign: 'center' }}
                                        />
                                        <div style={{ display: 'flex', gap: '12px', width: '100%' }}>
                                            <button onClick={() => setShowQr(false)} style={{ flex: 1, padding: '12px', border: '1px solid #DADCE0', background: 'white', color: '#444746', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 500 }}>
                                                Cancelar
                                            </button>
                                            <button onClick={() => handleGenerateQr(pairingPhone)} disabled={pairingPhone.replace(/\D/g, '').length < 9} style={{ flex: 1, padding: '12px', border: 'none', background: pairingPhone.replace(/\D/g, '').length < 9 ? '#DADCE0' : '#0B57D0', color: 'white', borderRadius: '8px', cursor: pairingPhone.replace(/\D/g, '').length < 9 ? 'not-allowed' : 'pointer', fontSize: '14px', fontWeight: 600 }}>
                                                Gerar Código
                                            </button>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <div style={{ width: '100%', padding: '24px 12px', backgroundColor: '#E6F4EA', border: '1.5px dashed #0B57D0', borderRadius: '8px', marginBottom: '20px', textAlign: 'center' }}>
                                            <div style={{ fontSize: '30px', fontWeight: 700, letterSpacing: '4px', color: '#1F1F1F', fontFamily: 'monospace' }}>{pairingCode}</div>
                                        </div>
                                        <div style={{ width: '100%', padding: '14px', backgroundColor: '#E8EAED', borderRadius: '8px', marginBottom: '24px' }}>
                                            <p style={{ fontSize: '12.5px', color: '#1F1F1F', margin: 0, lineHeight: 1.6 }}>
                                                No telemóvel: <strong>WhatsApp → Definições → Aparelhos conectados → Conectar um aparelho → Conectar com número de telefone</strong> — depois introduza este código.
                                            </p>
                                        </div>
                                        <div style={{ display: 'flex', gap: '12px', width: '100%' }}>
                                            <button onClick={() => setShowQr(false)} style={{ flex: 1, padding: '12px', border: '1px solid #DADCE0', background: 'white', color: '#444746', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 500 }}>
                                                Cancelar
                                            </button>
                                            <button onClick={() => handleGenerateQr(pairingPhone)} style={{ flex: 1, padding: '12px', border: 'none', background: '#0B57D0', color: 'white', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600 }}>
                                                Gerar Novo Código
                                            </button>
                                        </div>
                                    </>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}

            {isSyncingChats && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', zIndex: 2000, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ backgroundColor: '#fff', padding: '30px', borderRadius: '8px', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)', display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: '320px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
                            <div style={{ width: '20px', height: '20px', border: '3px solid #F1F3F4', borderTop: '3px solid #146C2E', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                            <h3 style={{ margin: 0, color: '#1F1F1F', fontSize: '18px' }}>
                                A Sincronizar Contactos...
                            </h3>
                        </div>
                        <div style={{ width: '256px', height: '140px', backgroundColor: '#F1F3F4', borderRadius: '8px', border: '1px dashed #DADCE0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
                            <span style={{ color: '#444746', fontSize: '14px', textAlign: 'center', padding: '0 10px' }}>A puxar mensagens e fotos antigas. Isto pode demorar alguns segundos.</span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
