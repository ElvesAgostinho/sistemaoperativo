import React, { useState, useEffect } from 'react';
import { Settings, Mail, CheckCircle, AlertCircle, Loader, Save, Wifi, Users, UserCheck, Shield, FileText, Building, Tag } from 'lucide-react';
import ConfiguracaoProforma from './settings/ConfiguracaoProforma';
import GestaoEtiquetas from './settings/GestaoEtiquetas';
import PermissoesFuncionario from './settings/PermissoesFuncionario';

// Os fusos dos países onde o BusinessOS se vende (ver FusoHorarioService no backend).
const FUSOS_EMPRESA: Array<[string, string]> = [
    ['Europe/Lisbon', 'Portugal continental (Lisboa)'],
    ['Atlantic/Madeira', 'Madeira (Funchal)'],
    ['Atlantic/Azores', 'Açores (Ponta Delgada)'],
    ['Africa/Luanda', 'Angola (Luanda)'],
    ['Africa/Maputo', 'Moçambique (Maputo)'],
    ['Atlantic/Cape_Verde', 'Cabo Verde (Praia)'],
    ['Africa/Bissau', 'Guiné-Bissau (Bissau)'],
    ['Africa/Sao_Tome', 'São Tomé e Príncipe'],
];

type TestStatus = 'idle' | 'testing' | 'ok' | 'error';

interface SmtpConfig {
    smtp_nome: string;
    smtp_user: string;
    smtp_pass: string;
    smtp_host: string;
    smtp_port: string;
    smtp_secure: string;
}

export default function SettingsApp() {
    const [smtp, setSmtp] = useState<SmtpConfig>({
        smtp_nome: '',
        smtp_user: '',
        smtp_pass: '',
        smtp_host: 'smtp.gmail.com',
        smtp_port: '587',
        smtp_secure: 'false',
    });
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [testStatus, setTestStatus] = useState<TestStatus>('idle');
    const [testMsg, setTestMsg] = useState('');
    const [showPass, setShowPass] = useState(false);
    const [activeTab, setActiveTab] = useState<'email' | 'empresa' | 'equipa' | 'seguranca' | 'documentos' | 'etiquetas'>('email');

    // Segurança
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordSaving, setPasswordSaving] = useState(false);

    // Empresa state
    const [empresaConfig, setEmpresaConfig] = useState({
        COMPANY_NAME: '',
        COMPANY_NIF: '',
        COMPANY_EMAIL: '',
        COMPANY_PHONE: '',
        COMPANY_ADDRESS: '',
        COMPANY_RESPONSAVEL: '',
        COMPANY_TIMEZONE: ''
    });
    const [savingEmpresa, setSavingEmpresa] = useState(false);
    const [savedEmpresa, setSavedEmpresa] = useState(false);

    // Documentos (Logo)
    const [logoBase64, setLogoBase64] = useState('');
    const [logoPosition, setLogoPosition] = useState('top-left');
    // Equipa state
    const [users, setUsers] = useState<any[]>([]);
    // Quem esta a ter as permissoes afinadas neste momento.
    const [permissoesDe, setPermissoesDe] = useState<any>(null);
    const [loadingUsers, setLoadingUsers] = useState(false);
    const currentUser = JSON.parse(localStorage.getItem('os_auth_user') || '{}');

    // Carrega configuracoes actuais
    useEffect(() => {
        const loadSettings = async () => {
            try {
                const token = localStorage.getItem('os_auth_token');
                const res = await fetch(`${import.meta.env.VITE_API_URL}/api/settings`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();
                
                // Tenta carregar do cache local como fallback de persistência (contra reboots de servidor)
                const localCache = localStorage.getItem('os_smtp_cache');
                const parsedCache = localCache ? JSON.parse(localCache) : null;

                if (data.success && data.config && data.config.smtp_host) {
                    setSmtp(p => ({
                        ...p,
                        smtp_nome: data.config.smtp_nome || '',
                        smtp_user: data.config.smtp_user || '',
                        smtp_pass: data.config.smtp_pass || '',
                        smtp_host: data.config.smtp_host || 'smtp.gmail.com',
                        smtp_port: data.config.smtp_port || '587',
                        smtp_secure: data.config.smtp_secure || 'false'
                    }));
                } else if (parsedCache) {
                    // Se o servidor voltou vazio (por exemplo após um deploy que apagou o ficheiro temporário)
                    setSmtp(parsedCache);
                    // Reenvia para o backend silenciosamente para repor o ficheiro no servidor
                    fetch(`${import.meta.env.VITE_API_URL}/api/settings`, {
                        method: 'PUT',
                        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                        body: JSON.stringify({ configs: parsedCache })
                    }).catch(() => {});
                }
            } catch (err) {
                console.error('Erro ao carregar configuracoes:', err);
                const localCache = localStorage.getItem('os_smtp_cache');
                if (localCache) setSmtp(JSON.parse(localCache));
            }
        };
        loadSettings();
    }, []);

    useEffect(() => {
        const loadEmpresa = async () => {
            try {
                const token = localStorage.getItem('os_auth_token');
                const res = await fetch(`${import.meta.env.VITE_API_URL}/api/settings/empresa`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();
                if (data.success && data.config) {
                    const c = data.config;
                    setEmpresaConfig({
                        COMPANY_NAME: c.COMPANY_NAME || '',
                        COMPANY_NIF: c.COMPANY_NIF || '',
                        COMPANY_EMAIL: c.COMPANY_EMAIL || '',
                        COMPANY_PHONE: c.COMPANY_PHONE || '',
                        COMPANY_ADDRESS: c.COMPANY_ADDRESS || '',
                        COMPANY_RESPONSAVEL: c.COMPANY_RESPONSAVEL || '',
                        COMPANY_TIMEZONE: c.COMPANY_TIMEZONE || '',
                    });
                    if (c.COMPANY_LOGO_BASE64) setLogoBase64(c.COMPANY_LOGO_BASE64);
                    if (c.COMPANY_LOGO_POSITION) setLogoPosition(c.COMPANY_LOGO_POSITION);
                }
            } catch (err) {
                console.error('Erro ao carregar dados da empresa:', err);
            }
        };
        loadEmpresa();
    }, []);

    // Guarda tudo de uma vez (identidade da empresa, logótipo e modelo de
    // proforma) — usado tanto pelo separador "Empresa" como "Documentos",
    // para nunca haver dúvida sobre qual botão guarda o quê.
    const handleSaveEmpresa = async () => {
        setSavingEmpresa(true);
        setSavedEmpresa(false);
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(`${import.meta.env.VITE_API_URL}/api/settings/empresa`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    configs: {
                        ...empresaConfig,
                        COMPANY_LOGO_BASE64: logoBase64,
                        COMPANY_LOGO_POSITION: logoPosition,
                    }
                })
            });
            const data = await res.json();
            if (data.success) {
                setSavedEmpresa(true);
                setTimeout(() => setSavedEmpresa(false), 3000);
            } else {
                alert(data.error || 'Erro ao guardar dados da empresa.');
            }
        } catch (err) {
            alert('Erro de rede ao guardar dados da empresa.');
        } finally {
            setSavingEmpresa(false);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        setSaved(false);
        try {
            // Guarda em cache local para que NUNCA desapareça após um Deploy/Refresh
            localStorage.setItem('os_smtp_cache', JSON.stringify(smtp));
            
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(`${import.meta.env.VITE_API_URL}/api/settings`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ configs: smtp })
            });
            const data = await res.json();
            if (data.success) {
                setSaved(true);
                setTimeout(() => setSaved(false), 3000);
            } else {
                setTestStatus('error');
                setTestMsg(data.error || 'Erro ao guardar configurações');
            }
        } catch (err) {
            console.error(err);
            setTestStatus('error');
            setTestMsg('Erro de rede ao guardar configurações.');
        } finally {
            setSaving(false);
        }
    };

    const handleTest = async () => {
        setTestStatus('testing');
        setTestMsg('');
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/knowledge/email/test', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.ok) {
                setTestStatus('ok');
                setTestMsg('Conexão SMTP estabelecida com sucesso! O email está pronto para enviar.');
            } else {
                setTestStatus('error');
                let errMsg = data.erro || data.error || 'Falha na conexão SMTP.';
                if (data.debug) {
                    errMsg += `\n[DEBUG INFO]: ${JSON.stringify(data.debug, null, 2)}`;
                }
                setTestMsg(errMsg);
            }
        } catch {
            setTestStatus('error');
            setTestMsg('Não foi possível contactar o servidor.');
        }
    };

    const fetchUsers = async () => {
        if (currentUser?.role !== 'admin' && currentUser?.role !== 'superadmin') return;
        setLoadingUsers(true);
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(import.meta.env.VITE_API_URL + '/api/users', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) {
                setUsers(data.users || []);
            }
        } catch (err) {
            console.error('Erro ao carregar equipa', err);
        } finally {
            setLoadingUsers(false);
        }
    };

    useEffect(() => {
        if (activeTab === 'equipa') {
            fetchUsers();
        }
    }, [activeTab]);

    const handleChangeRole = async (id: string, newRole: string) => {
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(`${import.meta.env.VITE_API_URL}/api/users/${id}/role`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ role: newRole })
            });
            const data = await res.json();
            if (!res.ok || data.success === false) throw new Error(data.error);
            fetchUsers(); // Refresh
        } catch (err: any) {
            alert(err.message || 'Erro ao atualizar a função do utilizador.');
        }
    };

    const handleChangeStatus = async (id: string, ativo: boolean) => {
        try {
            const token = localStorage.getItem('os_auth_token');
            const res = await fetch(`${import.meta.env.VITE_API_URL}/api/users/${id}/status`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ ativo })
            });
            const data = await res.json();
            if (!res.ok || data.success === false) throw new Error(data.error);
            fetchUsers(); // Refresh
        } catch (err: any) {
            alert(err.message || 'Erro ao atualizar o estado do utilizador.');
        }
    };

    return (
        <div style={{ height: '100%', display: 'flex', backgroundColor: '#F1F3F4', overflow: 'hidden' }}>

            {/* Sidebar */}
            <div style={{ width: '220px', backgroundColor: 'white', borderRight: '1px solid #DADCE0', padding: '24px 0' }}>
                <div style={{ padding: '0 16px 16px', borderBottom: '1px solid #DADCE0', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700', color: '#1F1F1F', fontSize: '16px' }}>
                        <Settings size={20} color="#0B57D0" /> Definições
                    </div>
                </div>
                {[
                    { id: 'empresa', label: 'Dados da Empresa', icon: <Building size={16} /> },
                    { id: 'email', label: 'Email & SMTP', icon: <Mail size={16} /> },
                    { id: 'documentos', label: 'Personalização de Documentos', icon: <FileText size={16} /> },
                    { id: 'etiquetas', label: 'Etiquetas', icon: <Tag size={16} /> },
                    { id: 'seguranca', label: 'Segurança', icon: <Shield size={16} /> },
                    ...((currentUser?.role === 'admin' || currentUser?.role === 'superadmin') ? [{ id: 'equipa', label: 'Gestão de Equipa', icon: <Users size={16} /> }] : []),
                ].map(item => (
                    <button
                        key={item.id}
                        onClick={() => setActiveTab(item.id as any)}
                        style={{
                            width: '100%', padding: '10px 16px', border: 'none', background: activeTab === item.id ? '#D3E3FD' : 'none',
                            textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px',
                            color: activeTab === item.id ? '#0B57D0' : '#444746', fontWeight: activeTab === item.id ? '600' : '400',
                            fontSize: '14px', borderLeft: activeTab === item.id ? '3px solid #0B57D0' : '3px solid transparent',
                        }}
                    >
                        {item.icon} {item.label}
                    </button>
                ))}
            </div>

            {/* Content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '32px' }}>

                {activeTab === 'email' && (
                    <div style={{ maxWidth: '680px' }}>
                        <h1 style={{ fontSize: '24px', fontWeight: '700', color: '#1F1F1F', margin: '0 0 8px 0' }}>Configurações de Email</h1>
                        <p style={{ color: '#444746', fontSize: '14px', margin: '0 0 32px 0' }}>
                            Configure o servidor SMTP para envio de emails. Cada cliente tem as suas próprias credenciais guardadas de forma segura na base de dados.
                        </p>

                        {/* Card Principal */}
                        <div style={{ backgroundColor: 'white', borderRadius: '8px', border: '1px solid #DADCE0', overflow: 'hidden', marginBottom: '24px' }}>
                            <div style={{ padding: '20px 24px', borderBottom: '1px solid #E8EAED', background: 'linear-gradient(135deg, #D3E3FD, #F1F3F4)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '700', color: '#1F1F1F', fontSize: '16px' }}>
                                    <Mail size={20} color="#0B57D0" /> Servidor SMTP
                                </div>
                                <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#444746' }}>Para Gmail: use smtp.gmail.com com porta 587 e uma App Password (não a password normal).</p>
                            </div>

                            <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Nome do Remetente</label>
                                        <input
                                            value={smtp.smtp_nome}
                                            onChange={e => setSmtp(p => ({ ...p, smtp_nome: e.target.value }))}
                                            placeholder="ex: Empresa ABC"
                                            style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                        />
                                    </div>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Email (Utilizador SMTP)</label>
                                        <input
                                            type="email"
                                            value={smtp.smtp_user}
                                            onChange={e => setSmtp(p => ({ ...p, smtp_user: e.target.value }))}
                                            placeholder="geral@minhaempresa.com"
                                            style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Password / App Password</label>
                                    <div style={{ position: 'relative' }}>
                                        <input
                                            type={showPass ? 'text' : 'password'}
                                            value={smtp.smtp_pass}
                                            onChange={e => setSmtp(p => ({ ...p, smtp_pass: e.target.value }))}
                                            placeholder="Para Gmail: crie uma App Password nas definições Google"
                                            style={{ width: '100%', padding: '10px 44px 10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                        />
                                        <button
                                            onClick={() => setShowPass(!showPass)}
                                            style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#444746', fontSize: '12px' }}
                                        >
                                            {showPass ? 'Ocultar' : 'Mostrar'}
                                        </button>
                                    </div>
                                    <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#747775' }}>
                                        💡 No Gmail, vai a <strong>Conta Google → Segurança → Verificação em 2 passos → Palavras-passe de apps</strong>
                                    </p>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '16px' }}>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Servidor SMTP (Host)</label>
                                        <input
                                            value={smtp.smtp_host}
                                            onChange={e => setSmtp(p => ({ ...p, smtp_host: e.target.value }))}
                                            placeholder="smtp.gmail.com"
                                            style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                        />
                                    </div>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Porta</label>
                                        <input
                                            value={smtp.smtp_port}
                                            onChange={e => setSmtp(p => ({ ...p, smtp_port: e.target.value }))}
                                            placeholder="587"
                                            style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                        />
                                    </div>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>SSL/TLS</label>
                                        <select
                                            value={smtp.smtp_secure}
                                            onChange={e => setSmtp(p => ({ ...p, smtp_secure: e.target.value }))}
                                            style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                        >
                                            <option value="false">STARTTLS (587)</option>
                                            <option value="true">SSL (465)</option>
                                        </select>
                                    </div>
                                </div>

                                {/* Presets */}
                                <div style={{ padding: '12px 16px', backgroundColor: '#F1F3F4', borderRadius: '8px', border: '1px solid #DADCE0' }}>
                                    <div style={{ fontSize: '12px', fontWeight: '700', color: '#444746', marginBottom: '10px' }}>Pré-definições Rápidas:</div>
                                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                        {[
                                            { label: 'Gmail', host: 'smtp.gmail.com', port: '587', secure: 'false' },
                                            { label: 'Outlook/Hotmail', host: 'smtp.office365.com', port: '587', secure: 'false' },
                                            { label: 'Yahoo', host: 'smtp.mail.yahoo.com', port: '587', secure: 'false' },
                                            { label: 'Hostinger', host: 'smtp.hostinger.com', port: '587', secure: 'false' },
                                        ].map(preset => (
                                            <button
                                                key={preset.label}
                                                onClick={() => setSmtp(p => ({ ...p, smtp_host: preset.host, smtp_port: preset.port, smtp_secure: preset.secure }))}
                                                style={{ padding: '6px 14px', border: '1px solid #DADCE0', borderRadius: '8px', background: 'white', cursor: 'pointer', fontSize: '13px', color: '#1F1F1F', fontWeight: '500' }}
                                            >
                                                {preset.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Status de Teste */}
                        {testStatus === 'ok' && (
                            <div style={{ padding: '14px 18px', backgroundColor: '#E6F4EA', border: '1px solid #86efac', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '10px', color: '#146C2E', marginBottom: '16px' }}>
                                <CheckCircle size={18} /> {testMsg}
                            </div>
                        )}
                        {testStatus === 'error' && (
                            <div style={{ padding: '14px 18px', backgroundColor: '#F9DEDC', border: '1px solid #fda4af', borderRadius: '8px', display: 'flex', alignItems: 'flex-start', gap: '10px', color: '#B3261E', marginBottom: '16px', fontSize: '14px' }}>
                                <AlertCircle size={18} style={{ marginTop: '1px', flexShrink: 0 }} /> 
                                <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{testMsg}</pre>
                            </div>
                        )}

                        {/* Botões */}
                        <div style={{ display: 'flex', gap: '12px' }}>
                            <button
                                onClick={handleTest}
                                disabled={testStatus === 'testing'}
                                style={{ padding: '10px 20px', border: '1px solid #DADCE0', background: 'white', borderRadius: '8px', cursor: 'pointer', fontWeight: '600', fontSize: '14px', color: '#1F1F1F', display: 'flex', alignItems: 'center', gap: '8px' }}
                            >
                                {testStatus === 'testing' ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Wifi size={16} />}
                                Testar Ligação
                            </button>

                            <button
                                onClick={handleSave}
                                disabled={saving}
                                style={{ padding: '10px 24px', background: saving ? '#93c5fd' : 'linear-gradient(135deg, #0B57D0, #0B57D0)', color: 'white', border: 'none', borderRadius: '8px', cursor: saving ? 'not-allowed' : 'pointer', fontWeight: '700', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}
                            >
                                {saving ? <Loader size={16} /> : (saved ? <CheckCircle size={16} /> : <Save size={16} />)}
                                {saved ? 'Guardado!' : (saving ? 'A guardar...' : 'Guardar Configurações')}
                            </button>
                        </div>
                    </div>
                )}

                {activeTab === 'empresa' && (
                    <div style={{ maxWidth: '680px' }}>
                        <h1 style={{ fontSize: '24px', fontWeight: '700', color: '#1F1F1F', margin: '0 0 8px 0' }}>Dados da Empresa</h1>
                        <p style={{ color: '#444746', fontSize: '14px', margin: '0 0 32px 0' }}>
                            Estes dados serão apresentados nos documentos oficiais: Recibos de Vencimento, Declarações e Proformas Comerciais.
                        </p>

                        <div style={{ backgroundColor: 'white', borderRadius: '8px', border: '1px solid #DADCE0', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '24px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Nome da Empresa / Razão Social</label>
                                <input
                                    value={empresaConfig.COMPANY_NAME}
                                    onChange={e => setEmpresaConfig(p => ({ ...p, COMPANY_NAME: e.target.value }))}
                                    placeholder="Nome da sua Empresa, Lda."
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>NIF</label>
                                    <input
                                        value={empresaConfig.COMPANY_NIF}
                                        onChange={e => setEmpresaConfig(p => ({ ...p, COMPANY_NIF: e.target.value }))}
                                        placeholder="Ex: 5000000000"
                                        style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Telefone / Contacto</label>
                                    <input
                                        value={empresaConfig.COMPANY_PHONE}
                                        onChange={e => setEmpresaConfig(p => ({ ...p, COMPANY_PHONE: e.target.value }))}
                                        placeholder="Ex: +244 922 000 000"
                                        style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                    />
                                </div>
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Responsável</label>
                                <input
                                    value={empresaConfig.COMPANY_RESPONSAVEL}
                                    onChange={e => setEmpresaConfig(p => ({ ...p, COMPANY_RESPONSAVEL: e.target.value }))}
                                    placeholder="Quem responde pela empresa"
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Email Institucional</label>
                                <input
                                    type="email"
                                    value={empresaConfig.COMPANY_EMAIL}
                                    onChange={e => setEmpresaConfig(p => ({ ...p, COMPANY_EMAIL: e.target.value }))}
                                    placeholder="geral@empresa.com"
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box' }}
                                />
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Endereço Completo</label>
                                <textarea
                                    value={empresaConfig.COMPANY_ADDRESS}
                                    onChange={e => setEmpresaConfig(p => ({ ...p, COMPANY_ADDRESS: e.target.value }))}
                                    placeholder="Ex: Av. Principal, Luanda, Angola"
                                    rows={3}
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box', resize: 'vertical' }}
                                />
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Fuso horário</label>
                                <select
                                    value={empresaConfig.COMPANY_TIMEZONE}
                                    onChange={e => setEmpresaConfig(p => ({ ...p, COMPANY_TIMEZONE: e.target.value }))}
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none', boxSizing: 'border-box', background: '#fff' }}
                                >
                                    <option value="">Automático (pelo telefone e pela morada)</option>
                                    {FUSOS_EMPRESA.map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
                                </select>
                                <p style={{ margin: '6px 0 0', fontSize: '12.5px', color: '#5F6368' }}>As horas das atas e os prazos das tarefas ("até sexta-feira") contam-se neste fuso.</p>
                            </div>
                        </div>

                        <button
                            onClick={handleSaveEmpresa}
                            disabled={savingEmpresa}
                            className="odoo-btn odoo-btn-primary"
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', fontSize: '14px' }}
                        >
                            {savingEmpresa ? <Loader className="spin" size={16} /> : <Save size={16} />}
                            {savingEmpresa ? 'A Guardar...' : 'Guardar Dados da Empresa'}
                        </button>
                        {savedEmpresa && <span style={{ marginLeft: '12px', color: '#146C2E', fontSize: '13px' }}><CheckCircle size={14} style={{ verticalAlign: '-2px', marginRight: '4px' }} />Guardado!</span>}
                    </div>
                )}

                {activeTab === 'equipa' && (currentUser?.role === 'admin' || currentUser?.role === 'superadmin') && (
                    <div style={{ maxWidth: '900px' }}>
                        <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h2 style={{ fontSize: '18px', margin: 0, color: '#1F1F1F' }}>Gestão de Acessos</h2>
                            {currentUser?.codigo_convite && (
                               <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#F1F3F4', padding: '8px 16px', borderRadius: '8px', border: '1px solid #DADCE0' }}>
                                  <span style={{ fontSize: '13px', color: '#444746' }}>Convite da Empresa:</span>
                                  <strong style={{ color: '#1F1F1F', letterSpacing: '1px' }}>{currentUser.codigo_convite}</strong>
                                  <button 
                                    onClick={() => {
                                       navigator.clipboard.writeText(`${window.location.origin}/?code=${currentUser.codigo_convite}`);
                                       alert('Link de convite copiado!');
                                    }}
                                    style={{ background: '#0B57D0', color: 'white', border: 'none', padding: '4px 8px', borderRadius: '8px', fontSize: '12px', cursor: 'pointer', marginLeft: '8px' }}>
                                    Copiar Link
                                  </button>
                               </div>
                            )}
                        </div>

                        <h1 style={{ fontSize: '24px', fontWeight: '700', color: '#1F1F1F', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Shield size={24} color="#0B57D0" /> Gestão de Equipa e Permissões
                        </h1>
                        <p style={{ color: '#444746', fontSize: '14px', margin: '0 0 32px 0' }}>
                            Aprove novos registos, escolha o que cada pessoa ve e faz, e bloqueie quem ja nao trabalha consigo.
                            O perfil da um ponto de partida; em "Permissoes" afina pessoa a pessoa.
                        </p>

                        {permissoesDe && (
                            <PermissoesFuncionario
                                utilizador={permissoesDe}
                                aoFechar={() => setPermissoesDe(null)}
                                aoGuardar={fetchUsers}
                            />
                        )}

                        <div style={{ backgroundColor: 'white', borderRadius: '8px', border: '1px solid #DADCE0', overflow: 'hidden' }}>
                            {loadingUsers ? (
                                <div style={{ padding: '40px', textAlign: 'center', color: '#444746' }}><Loader size={24} style={{ animation: 'spin 1s linear infinite' }} /> Carregando...</div>
                            ) : (
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px', textAlign: 'left' }}>
                                    <thead style={{ backgroundColor: '#F1F3F4', borderBottom: '1px solid #DADCE0' }}>
                                        <tr>
                                            <th style={{ padding: '12px 24px', color: '#444746', fontWeight: 600 }}>Utilizador</th>
                                            <th style={{ padding: '12px 24px', color: '#444746', fontWeight: 600 }}>Perfil (Role)</th>
                                            <th style={{ padding: '12px 24px', color: '#444746', fontWeight: 600 }}>Permissões</th>
                                            <th style={{ padding: '12px 24px', color: '#444746', fontWeight: 600 }}>Acesso</th>
                                            <th style={{ padding: '12px 24px', color: '#444746', fontWeight: 600 }}>Último Acesso</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {users.map(u => (
                                            <tr key={u.id} style={{ borderBottom: '1px solid #E8EAED' }}>
                                                <td style={{ padding: '16px 24px' }}>
                                                    <div style={{ fontWeight: 600, color: '#1F1F1F' }}>{u.nome}</div>
                                                </td>
                                                <td style={{ padding: '16px 24px' }}>
                                                    <select 
                                                        value={u.role} 
                                                        onChange={(e) => handleChangeRole(u.id, e.target.value)}
                                                        style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #DADCE0', backgroundColor: u.role === 'pending' ? '#fef2f2' : '#F1F3F4', color: u.role === 'pending' ? '#B3261E' : '#1F1F1F', fontWeight: u.role === 'pending' ? 600 : 400, outline: 'none' }}
                                                    >
                                                        <option value="pending">Pendente (Bloqueado)</option>
                                                        <option value="agente">Agente (Operacional)</option>
                                                        <option value="sales_manager">Gestor de Vendas / Supervisor</option>
                                                        <option value="hr_manager">Gestor de RH</option>
                                                        <option value="admin">Administrador (Acesso Total)</option>
                                                    </select>
                                                </td>
                                                <td style={{ padding: '16px 24px' }}>
                                                    {u.id === currentUser?.id ? (
                                                        <span style={{ fontSize: '12px', color: '#80868B' }}>&mdash;</span>
                                                    ) : (
                                                        <button
                                                            onClick={() => setPermissoesDe(u)}
                                                            title="Escolher o que esta pessoa ve e faz"
                                                            style={{
                                                                padding: '5px 11px', borderRadius: '8px', fontSize: '12px', cursor: 'pointer',
                                                                border: '1px solid #0B57D0', background: '#fff', color: '#0B57D0', fontWeight: 600,
                                                                display: 'inline-flex', alignItems: 'center', gap: '5px',
                                                            }}
                                                        >
                                                            <Shield size={12} />
                                                            {u.permissoes_proprias ? 'Personalizadas' : 'Do perfil'}
                                                        </button>
                                                    )}
                                                </td>
                                                <td style={{ padding: '16px 24px' }}>
                                                    <button 
                                                        onClick={() => handleChangeStatus(u.id, !u.ativo)}
                                                        style={{ padding: '4px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer', backgroundColor: u.ativo ? '#E6F4EA' : '#F9DEDC', color: u.ativo ? '#146C2E' : '#B3261E' }}
                                                    >
                                                        {u.ativo ? 'Ativo' : 'Desativado'}
                                                    </button>
                                                </td>
                                                <td style={{ padding: '16px 24px', color: '#444746', fontSize: '13px' }}>
                                                    {u.ultimo_acesso ? new Date(u.ultimo_acesso).toLocaleString() : 'Nunca'}
                                                </td>
                                            </tr>
                                        ))}
                                        {users.length === 0 && (
                                            <tr>
                                                <td colSpan={5} style={{ padding: '24px', textAlign: 'center', color: '#444746' }}>Nenhum utilizador encontrado.</td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                )}

                {activeTab === 'documentos' && (
                    <div style={{ maxWidth: '680px' }}>
                        <h1 style={{ fontSize: '24px', fontWeight: '700', color: '#1F1F1F', margin: '0 0 8px 0' }}>Personalização de Documentos</h1>
                        <p style={{ color: '#444746', fontSize: '14px', margin: '0 0 32px 0' }}>Faça upload do logótipo da sua empresa para que apareça automaticamente nos PDFs (Recibos de Vencimento, Declarações e Proformas).</p>

                        <div style={{ backgroundColor: 'white', borderRadius: '8px', border: '1px solid #DADCE0', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '24px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Logótipo da Empresa (PNG ou JPG)</label>
                                <input 
                                    type="file" 
                                    accept="image/png, image/jpeg" 
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                            const reader = new FileReader();
                                            reader.onloadend = () => setLogoBase64(reader.result as string);
                                            reader.readAsDataURL(file);
                                        }
                                    }}
                                    style={{ width: '100%', padding: '10px 12px', border: '1px dashed #DADCE0', borderRadius: '8px', fontSize: '14px' }}
                                />
                                {logoBase64 && (
                                    <div style={{ marginTop: '16px', padding: '12px', backgroundColor: '#F1F3F4', borderRadius: '8px', border: '1px solid #DADCE0', display: 'inline-block' }}>
                                        <img src={logoBase64} alt="Preview Logo" style={{ maxHeight: '80px', maxWidth: '200px', objectFit: 'contain' }} />
                                        <button onClick={() => setLogoBase64('')} style={{ display: 'block', marginTop: '8px', fontSize: '12px', color: '#B3261E', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>Remover Logótipo</button>
                                    </div>
                                )}
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Posição do Logótipo nos PDFs</label>
                                <select 
                                    value={logoPosition}
                                    onChange={e => setLogoPosition(e.target.value)}
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none' }}
                                >
                                    <option value="top-left">Canto Superior Esquerdo</option>
                                    <option value="top-right">Canto Superior Direito</option>
                                    <option value="top-center">Centro (Cabeçalho)</option>
                                    <option value="watermark">Marca de Água (Centro, Fundo Transparente)</option>
                                </select>
                            </div>

                        </div>

                        <button
                            onClick={handleSaveEmpresa}
                            disabled={savingEmpresa}
                            style={{ width: 'fit-content', padding: '10px 24px', backgroundColor: '#0B57D0', color: 'white', border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: '600', cursor: savingEmpresa ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '32px' }}
                        >
                            {savingEmpresa ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
                            {savingEmpresa ? 'A Guardar...' : 'Guardar Logótipo'}
                        </button>
                        {savedEmpresa && <span style={{ marginLeft: '12px', color: '#146C2E', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}><CheckCircle size={14} /> Guardado!</span>}

                        <div style={{ borderTop: '1px solid #DADCE0', paddingTop: '24px' }}>
                            <ConfiguracaoProforma />
                        </div>
                    </div>
                )}

                {activeTab === 'etiquetas' && <GestaoEtiquetas />}

                {activeTab === 'seguranca' && (
                    <div style={{ maxWidth: '680px' }}>
                        <h1 style={{ fontSize: '24px', fontWeight: '700', color: '#1F1F1F', margin: '0 0 8px 0' }}>Segurança</h1>
                        <p style={{ color: '#444746', fontSize: '14px', margin: '0 0 32px 0' }}>Altere a password de acesso à sua conta.</p>
                        
                        <div style={{ backgroundColor: 'white', borderRadius: '8px', border: '1px solid #DADCE0', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Nova Password</label>
                                <input 
                                    type="password" 
                                    value={newPassword}
                                    onChange={e => setNewPassword(e.target.value)}
                                    placeholder="No mínimo 6 caracteres"
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#1F1F1F', marginBottom: '6px' }}>Confirmar Password</label>
                                <input 
                                    type="password" 
                                    value={confirmPassword}
                                    onChange={e => setConfirmPassword(e.target.value)}
                                    placeholder="Repita a password"
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #DADCE0', borderRadius: '8px', fontSize: '14px', outline: 'none' }}
                                />
                            </div>

                            <button
                                onClick={async () => {
                                    if(newPassword !== confirmPassword) { alert('As passwords não coincidem!'); return; }
                                    if(newPassword.length < 6) { alert('Password deve ter pelo menos 6 caracteres'); return; }
                                    setPasswordSaving(true);
                                    try {
                                        const token = localStorage.getItem('os_auth_token');
                                        const res = await fetch(import.meta.env.VITE_API_URL + '/api/auth/update-password', {
                                            method: 'PUT',
                                            headers: {
                                                'Content-Type': 'application/json',
                                                'Authorization': `Bearer ${token}`
                                            },
                                            body: JSON.stringify({ password: newPassword })
                                        });
                                        const data = await res.json();
                                        if (!data.success) throw new Error(data.error);
                                        
                                        alert('Password atualizada com sucesso!');
                                        setNewPassword('');
                                        setConfirmPassword('');
                                    } catch (err: any) {
                                        alert('Erro ao atualizar password: ' + err.message);
                                    } finally {
                                        setPasswordSaving(false);
                                    }
                                }}
                                disabled={passwordSaving}
                                style={{ width: 'fit-content', padding: '10px 24px', backgroundColor: '#dc2626', color: 'white', border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: '600', cursor: passwordSaving ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                            >
                                {passwordSaving ? <Loader size={16} className="animate-spin" /> : <Shield size={16} />}
                                {passwordSaving ? 'A Atualizar...' : 'Atualizar Password'}
                            </button>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
}
