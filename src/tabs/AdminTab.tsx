import React from 'react';
import { Settings, Plus, List, Trash2, Zap, AlertCircle, Info, Activity, Wand2, ShieldCheck, ArrowUpRight, Loader2, Play, Bot, RefreshCw, Terminal, Cpu, HardDrive, Users, Music, Bell, Sparkles, Key, Eye, EyeOff, Save, RotateCcw, Shuffle, Download, CheckCircle2, Lock, Copy, Check } from 'lucide-react';
import { cn, safeJson } from '../lib/utils';
import ReactMarkdown from 'react-markdown';
import { CHANGELOG } from '../constants';
import { PluginsTab } from './PluginsTab';

interface AdminTabProps {
  adminTab: 'vouchers' | 'users' | 'logs' | 'bugs' | 'updates' | 'diag' | 'players' | 'news' | 'config' | 'plugins' | 'export';
  setAdminTab: (v: 'vouchers' | 'users' | 'logs' | 'bugs' | 'updates' | 'diag' | 'players' | 'news' | 'config' | 'plugins' | 'export') => void;
  systemLogs: any[];
  systemStats: any;
  voucherType: string;
  setVoucherType: (v: string) => void;
  voucherDuration: string;
  setVoucherDuration: (v: string) => void;
  voucherMaxUses: number;
  setVoucherMaxUses: (v: number) => void;
  handleCreateVoucher: (e: React.FormEvent) => void;
  createdVoucher: any;
  setCreatedVoucher: (v: any) => void;
  vouchers: any[];
  adminUsers: any[];
  handleAdminUserPremium: (id: string, action: any) => void;
  analyzingLogId: number | null;
  handleAnalyzeWithAI: (id: number) => void;
  aiAnalysis: Record<number, string>;
  bugReports: any[];
  handleUpdateBugStatus: (id: number, status: string) => void;
  versionInfo: any;
  checkingVersion: boolean;
  fetchVersionInfo: () => void;
  handleTriggerUpdate: () => void;
  isUpdating: boolean;
  handleSystemRepair: () => void;
  isRepairing: boolean;
  fetchAdminLogs: () => void;
  diagData: any;
  handleDeleteVoucher: (code: string) => void;
  handleSendAnnouncement: (title: string, msg: string) => void;
}

const DiagnosticView = ({ data, handleSystemRepair, isRepairing }: { data: any, handleSystemRepair: () => void, isRepairing: boolean }) => {
  if (!data) return <div className="p-12 text-center text-slate-500">Ładowanie diagnostyki...</div>;

  const discord = data.discord || {};
  const env = data.env || {};

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
      <div className="bg-[#18181B]/50 border border-white/5 rounded-3xl p-8">
        <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
          <Bot className="w-6 h-6 text-[#5865F2]" />
          Status Discord Bot
        </h3>
        <div className="space-y-4">
          <div className="flex justify-between items-center p-3 bg-black/40 rounded-xl border border-white/5">
            <span className="text-[10px] font-black text-slate-500 uppercase">Token Set</span>
            <span className={cn("text-xs font-bold", discord.tokenSet ? "text-emerald-500" : "text-red-500")}>{discord.tokenSet ? 'TAK' : 'BRAK'}</span>
          </div>
          <div className="flex justify-between items-center p-3 bg-black/40 rounded-xl border border-white/5">
            <span className="text-[10px] font-black text-slate-500 uppercase">Status Połączenia</span>
            <span className={cn("text-xs font-bold", discord.isReady ? "text-emerald-500" : "text-slate-500")}>{discord.isReady ? 'POŁĄCZONY' : 'OFFLINE'}</span>
          </div>
          <div className="flex justify-between items-center p-3 bg-black/40 rounded-xl border border-white/5">
            <span className="text-[10px] font-black text-slate-500 uppercase">Serwery</span>
            <span className="text-xs font-bold text-white">{discord.guilds}</span>
          </div>
          <div className="flex justify-between items-center p-3 bg-black/40 rounded-xl border border-white/5">
            <span className="text-[10px] font-black text-slate-500 uppercase">Bot Tag</span>
            <span className="text-xs font-bold text-indigo-400">{discord.user}</span>
          </div>
        </div>
        
        {!discord.isReady && discord.tokenSet && (
          <div className="mt-6 p-4 bg-red-500/10 border border-red-500/20 rounded-2xl">
             <p className="text-xs text-red-500 font-medium">Bot jest offline mimo ustawionego tokenu. Sprawdź Uprawnienia (Intents) w Discord Developer Portal (Guilds, Voice, Messages).</p>
          </div>
        )}
      </div>

      <div className="bg-[#18181B]/50 border border-white/5 rounded-3xl p-8">
        <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
          <ShieldCheck className="w-6 h-6 text-emerald-400" />
          Konfiguracja OAuth
        </h3>
        <div className="space-y-4">
          <div className="flex justify-between items-center p-3 bg-black/40 rounded-xl border border-white/5">
            <span className="text-[10px] font-black text-slate-500 uppercase">Client ID Set</span>
            <span className={cn("text-xs font-bold", discord.clientIdSet ? "text-emerald-500" : "text-red-500")}>{discord.clientIdSet ? 'TAK' : 'BRAK'}</span>
          </div>
          <div className="flex justify-between items-center p-3 bg-black/40 rounded-xl border border-white/5">
            <span className="text-[10px] font-black text-slate-500 uppercase">Client Secret Set</span>
            <span className={cn("text-xs font-bold", discord.clientSecretSet ? "text-emerald-500" : "text-red-500")}>{discord.clientSecretSet ? 'TAK' : 'BRAK'}</span>
          </div>
          <div className="p-3 bg-black/40 rounded-xl border border-white/5">
             <span className="text-[10px] font-black text-slate-500 uppercase mb-2 block">Redirect URI (Wklej do Discord Dev Portal)</span>
             <code className="text-[10px] font-mono text-indigo-400 break-all bg-black/60 p-2 rounded block border border-white/5">
               {env.calculatedRedirectUri || 'https://YOUR-APP.run.app/api/auth/callback'}
             </code>
          </div>
          <div className="p-3 bg-black/40 rounded-xl border border-white/5 mt-4">
             <span className="text-[10px] font-black text-slate-500 uppercase mb-2 block">Produkcyjny URL Panelu</span>
             <a href="https://discord-music-bot-dashboard-687529685449.us-west2.run.app/" target="_blank" rel="noreferrer" className="text-[10px] font-mono text-emerald-400 break-all bg-black/60 p-2 rounded block border border-white/5 hover:bg-emerald-500/5 transition-colors">
               https://discord-music-bot-dashboard-687529685449.us-west2.run.app/
             </a>
          </div>
        </div>

        <div className="mt-8 flex gap-3">
           <button onClick={handleSystemRepair} disabled={isRepairing} className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-black uppercase tracking-widest rounded-xl text-[10px] transition-all shadow-lg flex items-center justify-center gap-2">
             <RefreshCw className={cn("w-3 h-3", isRepairing && "animate-spin")} />
             Restartuj Bot & Extractors
           </button>
        </div>
      </div>
    </div>
  );
};

interface VaultSecretItem {
  key: string;
  label: string;
  description: string;
  category: 'discord' | 'audio' | 'ai_payments' | 'smtp_webhooks' | 'system' | 'custom';
  sensitive: boolean;
  isCustom: boolean;
  configured: boolean;
  encrypted: boolean;
  algorithm: string;
  maskedValue: string;
  sha256: string;
  verified: boolean;
  updatedAt: number | null;
  source: 'vault' | 'env' | 'unset';
}

const VAULT_CATEGORIES: Array<{ id: 'all' | VaultSecretItem['category']; label: string }> = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'discord', label: 'Discord & Bot' },
  { id: 'audio', label: 'Muzyka & Audio' },
  { id: 'ai_payments', label: 'AI & Płatności' },
  { id: 'smtp_webhooks', label: 'SMTP & Webhooki' },
  { id: 'system', label: 'System' },
  { id: 'custom', label: 'Własne klucze' },
];

const ConfigPanel = () => {
  const [items, setItems] = React.useState<VaultSecretItem[]>([]);
  const [algorithm, setAlgorithm] = React.useState('AES-256-GCM + HKDF-SHA256 + HMAC-SHA256');
  const [vaultPersistent, setVaultPersistent] = React.useState(true);
  const [loading, setLoading] = React.useState(true);
  const [activeCategory, setActiveCategory] = React.useState<'all' | VaultSecretItem['category']>('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  const [editingKey, setEditingKey] = React.useState<string | null>(null);
  const [editValue, setEditValue] = React.useState('');
  const [showSecret, setShowSecret] = React.useState<Record<string, boolean>>({});
  const [saving, setSaving] = React.useState<string | null>(null);
  const [deletingKey, setDeletingKey] = React.useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = React.useState<string | null>(null);

  const [showCustomForm, setShowCustomForm] = React.useState(false);
  const [customKey, setCustomKey] = React.useState('');
  const [customLabel, setCustomLabel] = React.useState('');
  const [customDescription, setCustomDescription] = React.useState('');
  const [customValue, setCustomValue] = React.useState('');
  const [customSensitive, setCustomSensitive] = React.useState(true);
  const [savingCustom, setSavingCustom] = React.useState(false);

  const [restartingBot, setRestartingBot] = React.useState(false);
  const [confirmRestart, setConfirmRestart] = React.useState(false);
  const [generatingSecret, setGeneratingSecret] = React.useState(false);
  const [confirmRotateJwt, setConfirmRotateJwt] = React.useState(false);
  const [verifyingVault, setVerifyingVault] = React.useState(false);
  const [verifyReport, setVerifyReport] = React.useState<{ totalEncrypted: number; verifiedCount: number; failedKeys: Array<{ key: string; reason: string }>; checkedAt: number } | null>(null);

  const [statusNotice, setStatusNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedHashKey, setCopiedHashKey] = React.useState<string | null>(null);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setStatusNotice({ type, text });
    window.setTimeout(() => setStatusNotice((prev) => (prev?.text === text ? null : prev)), 5000);
  };

  const fetchVault = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/config');
      const data = await safeJson(res);
      if (data?.success && Array.isArray(data.items)) {
        setItems(data.items);
        if (data.algorithm) setAlgorithm(data.algorithm);
        if (typeof data.vaultPersistent === 'boolean') setVaultPersistent(data.vaultPersistent);
      }
    } catch {
      showNotice('error', 'Nie udało się pobrać listy kluczy ze skarbca.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchVault();
  }, [fetchVault]);

  const handleSave = async (key: string) => {
    if (!editValue.trim()) return;
    setSaving(key);
    try {
      const res = await fetch('/api/admin/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value: editValue.trim() }),
      });
      const data = await safeJson(res);
      if (data?.success) {
        await fetchVault();
        setEditingKey(null);
        setEditValue('');
        showNotice('success', data.message || `Zaszyfrowano i zapisano ${key}.`);
      } else {
        showNotice('error', data?.error || 'Błąd szyfrowania i zapisu klucza.');
      }
    } catch {
      showNotice('error', 'Błąd połączenia z serwerem podczas zapisu.');
    } finally {
      setSaving(null);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedKey = customKey.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!normalizedKey || !customValue.trim()) {
      showNotice('error', 'Podaj nazwę klucza i jego wartość.');
      return;
    }
    setSavingCustom(true);
    try {
      const res = await fetch('/api/admin/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: normalizedKey,
          value: customValue.trim(),
          label: customLabel.trim() || normalizedKey,
          description: customDescription.trim() || 'Własny klucz wdrożeniowy zaszyfrowany SHA-256',
          sensitive: customSensitive,
        }),
      });
      const data = await safeJson(res);
      if (data?.success) {
        await fetchVault();
        setCustomKey('');
        setCustomLabel('');
        setCustomDescription('');
        setCustomValue('');
        setCustomSensitive(true);
        setShowCustomForm(false);
        showNotice('success', data.message || `Wdrożono własny zaszyfrowany klucz ${normalizedKey}.`);
      } else {
        showNotice('error', data?.error || 'Nie udało się zapisać własnego klucza.');
      }
    } catch {
      showNotice('error', 'Błąd połączenia z serwerem.');
    } finally {
      setSavingCustom(false);
    }
  };

  const handleDelete = async (key: string) => {
    setDeletingKey(key);
    try {
      const res = await fetch(`/api/admin/config/${encodeURIComponent(key)}`, { method: 'DELETE' });
      const data = await safeJson(res);
      if (data?.success) {
        await fetchVault();
        setConfirmDeleteKey(null);
        showNotice('success', data.message || `Usunięto klucz ${key}.`);
      } else {
        showNotice('error', data?.error || 'Nie udało się usunąć klucza.');
      }
    } catch {
      showNotice('error', 'Błąd połączenia podczas usuwania klucza.');
    } finally {
      setDeletingKey(null);
    }
  };

  const handleVerifyVault = async () => {
    setVerifyingVault(true);
    try {
      const res = await fetch('/api/admin/config/verify-vault', { method: 'POST' });
      const data = await safeJson(res);
      if (data?.success && data.report) {
        setVerifyReport(data.report);
        if (data.report.failedKeys.length === 0) {
          showNotice('success', `Weryfikacja SHA-256 / HMAC zakończona pomyślnie (${data.report.verifiedCount}/${data.report.totalEncrypted} zaszyfrowanych wpisów).`);
        } else {
          showNotice('error', `Wykryto ${data.report.failedKeys.length} wpisów wymagających uwagi.`);
        }
      } else {
        showNotice('error', data?.error || 'Błąd weryfikacji skarbca.');
      }
    } catch {
      showNotice('error', 'Błąd serwera podczas weryfikacji.');
    } finally {
      setVerifyingVault(false);
    }
  };

  const handleRestartBot = async () => {
    setRestartingBot(true);
    setConfirmRestart(false);
    try {
      const res = await fetch('/api/admin/config/restart-bot', { method: 'POST' });
      const data = await safeJson(res);
      if (data?.success) showNotice('success', data.message || 'Bot jest restartowany z nową konfiguracją.');
      else showNotice('error', data?.error || 'Błąd restartu bota.');
    } catch {
      showNotice('error', 'Błąd serwera podczas restartu.');
    } finally {
      setRestartingBot(false);
    }
  };

  const handleGenerateSecret = async () => {
    setGeneratingSecret(true);
    setConfirmRotateJwt(false);
    try {
      const res = await fetch('/api/admin/config/generate-secret', { method: 'POST' });
      const data = await safeJson(res);
      if (data?.success) {
        await fetchVault();
        showNotice('success', data.message || 'Wygenerowano i zaszyfrowano nowy sekret JWT.');
      } else {
        showNotice('error', data?.error || 'Błąd generowania klucza JWT.');
      }
    } catch {
      showNotice('error', 'Błąd serwera podczas generowania klucza.');
    } finally {
      setGeneratingSecret(false);
    }
  };

  const copyHash = (key: string, hash: string) => {
    navigator.clipboard?.writeText(hash).catch(() => {});
    setCopiedHashKey(key);
    window.setTimeout(() => setCopiedHashKey((prev) => (prev === key ? null : prev)), 2000);
  };

  const configuredCount = items.filter((i) => i.configured).length;
  const encryptedCount = items.filter((i) => i.encrypted).length;

  const filteredItems = items.filter((item) => {
    if (activeCategory !== 'all' && item.category !== activeCategory) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.key.toLowerCase().includes(q) ||
      item.label.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="bg-[#18181B]/60 border border-white/5 rounded-3xl p-6 md:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-center shrink-0">
              <Lock className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <h3 className="text-xl font-black text-white">Wdrożenie Kluczy API & Sekretów (SHA-256)</h3>
              <p className="text-[11px] font-bold text-slate-400 mt-0.5">
                Szyfrowanie w spoczynku: <span className="text-emerald-400 font-mono">{algorithm}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowCustomForm((prev) => !prev)}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-widest rounded-xl text-[10px] transition-all flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Dodaj własny klucz
            </button>
            <button
              onClick={handleVerifyVault}
              disabled={verifyingVault}
              className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-slate-200 font-black uppercase tracking-widest rounded-xl text-[10px] transition-all border border-white/10 flex items-center gap-1.5"
            >
              {verifyingVault ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />}
              Weryfikuj SHA-256
            </button>
            {confirmRotateJwt ? (
              <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/30 rounded-xl px-2.5 py-1.5">
                <span className="text-[10px] font-bold text-amber-300">Rotować JWT?</span>
                <button
                  onClick={handleGenerateSecret}
                  disabled={generatingSecret}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white font-black uppercase rounded-lg text-[9px]"
                >
                  Tak
                </button>
                <button
                  onClick={() => setConfirmRotateJwt(false)}
                  className="px-2 py-1 bg-white/10 text-slate-300 font-bold uppercase rounded-lg text-[9px]"
                >
                  Nie
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmRotateJwt(true)}
                disabled={generatingSecret}
                className="px-4 py-2.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-black uppercase tracking-widest rounded-xl text-[10px] transition-all flex items-center gap-1.5"
              >
                {generatingSecret ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Shuffle className="w-3.5 h-3.5" />}
                Nowy Sekret JWT
              </button>
            )}
            {confirmRestart ? (
              <div className="flex items-center gap-1.5 bg-indigo-500/10 border border-indigo-500/30 rounded-xl px-2.5 py-1.5">
                <span className="text-[10px] font-bold text-indigo-300">Restartować bota?</span>
                <button
                  onClick={handleRestartBot}
                  disabled={restartingBot}
                  className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white font-black uppercase rounded-lg text-[9px]"
                >
                  Tak
                </button>
                <button
                  onClick={() => setConfirmRestart(false)}
                  className="px-2 py-1 bg-white/10 text-slate-300 font-bold uppercase rounded-lg text-[9px]"
                >
                  Nie
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmRestart(true)}
                disabled={restartingBot}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-black uppercase tracking-widest rounded-xl text-[10px] transition-all flex items-center gap-1.5"
              >
                {restartingBot ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                Restartuj Bota
              </button>
            )}
          </div>
        </div>

        {/* Summary metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-black/40 border border-white/5 rounded-2xl p-4">
            <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Wdrożone klucze</div>
            <div className="text-2xl font-black text-white mt-1">
              {configuredCount} <span className="text-xs font-bold text-slate-500">/ {items.length}</span>
            </div>
            <div className="text-[11px] text-emerald-400 mt-1">Aktywne w pamięci serwera</div>
          </div>
          <div className="bg-black/40 border border-white/5 rounded-2xl p-4">
            <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Zaszyfrowane w skarbcu</div>
            <div className="text-2xl font-black text-white mt-1">{encryptedCount}</div>
            <div className="text-[11px] text-amber-400 mt-1">AES-256-GCM + pieczęć HMAC-SHA256</div>
          </div>
          <div className="bg-black/40 border border-white/5 rounded-2xl p-4">
            <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Klucz główny skarbca</div>
            <div className="text-sm font-black text-white mt-2">
              {vaultPersistent ? 'Trwały (ENV / VAULT_MASTER_KEY)' : 'Tymczasowy (ustaw VAULT_MASTER_KEY)'}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {verifyReport
                ? `Ostatni audyt: ${verifyReport.verifiedCount}/${verifyReport.totalEncrypted} OK`
                : 'Klucze jawne nigdy nie opuszczają serwera'}
            </div>
          </div>
        </div>

        {statusNotice && (
          <div
            className={cn(
              'rounded-2xl p-4 border text-xs font-medium flex items-center gap-3',
              statusNotice.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                : 'bg-red-500/10 border-red-500/20 text-red-300',
            )}
          >
            {statusNotice.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{statusNotice.text}</span>
          </div>
        )}

        {showCustomForm && (
          <form onSubmit={handleCreateCustom} className="bg-black/50 border border-emerald-500/20 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-white uppercase tracking-widest flex items-center gap-2">
                <Key className="w-4 h-4 text-emerald-400" />
                Wdróż własny zaszyfrowany klucz / sekret (SHA-256)
              </h4>
              <button type="button" onClick={() => setShowCustomForm(false)} className="text-xs text-slate-400 hover:text-white">
                Zamknij
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Nazwa zmiennej (WIELKIE_LITERY)</label>
                <input
                  type="text"
                  value={customKey}
                  onChange={(e) => setCustomKey(e.target.value.toUpperCase())}
                  placeholder="np. OPENAI_API_KEY lub CUSTOM_WEBHOOK"
                  className="w-full bg-[#09090B] border border-white/10 text-white rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Nazwa wyświetlana</label>
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="np. OpenAI API Key"
                  className="w-full bg-[#09090B] border border-white/10 text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Opis zastosowania</label>
                <input
                  type="text"
                  value={customDescription}
                  onChange={(e) => setCustomDescription(e.target.value)}
                  placeholder="Do czego służy ten klucz lub token..."
                  className="w-full bg-[#09090B] border border-white/10 text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1.5">Wartość klucza / sekretu</label>
                <input
                  type={customSensitive ? 'password' : 'text'}
                  value={customValue}
                  onChange={(e) => setCustomValue(e.target.value)}
                  placeholder="Wklej klucz API, token lub sekret..."
                  className="w-full bg-[#09090B] border border-white/10 text-white rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:border-emerald-500"
                  required
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customSensitive}
                  onChange={(e) => setCustomSensitive(e.target.checked)}
                  className="rounded border-white/20 bg-black"
                />
                Maskuj wartość w panelu (tajny sekret)
              </label>
              <button
                type="submit"
                disabled={savingCustom}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black uppercase tracking-widest rounded-xl text-[10px] flex items-center gap-2"
              >
                {savingCustom ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                Zaszyfruj (SHA-256) i wdróż
              </button>
            </div>
          </form>
        )}

        {/* Filter bar + search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {VAULT_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={cn(
                  'px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all border',
                  activeCategory === cat.id
                    ? 'bg-indigo-600 text-white border-indigo-500'
                    : 'bg-black/40 text-slate-400 border-white/5 hover:text-white',
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Szukaj klucza (np. DISCORD, SPOTIFY, SMTP)..."
            className="w-full md:w-72 bg-[#09090B] border border-white/10 text-white rounded-xl px-4 py-2 text-xs font-mono focus:outline-none focus:border-indigo-500"
          />
        </div>

        {/* Secret list */}
        {loading ? (
          <div className="py-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Wczytywanie zaszyfrowanego skarbca...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-sm border border-dashed border-white/10 rounded-2xl">
            Brak kluczy pasujących do wybranego filtra.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => (
              <div key={item.key} className="bg-black/40 border border-white/5 rounded-2xl p-5 hover:border-white/10 transition-all">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">{item.label}</span>
                      <code className="text-[10px] font-mono text-slate-400 bg-white/5 px-2 py-0.5 rounded">{item.key}</code>
                      {item.sensitive && (
                        <span className="px-1.5 py-0.5 bg-red-500/10 text-red-400 text-[9px] font-black uppercase rounded border border-red-500/20">
                          SECRET
                        </span>
                      )}
                      {item.encrypted ? (
                        <span className="px-1.5 py-0.5 bg-emerald-500/10 text-emerald-400 text-[9px] font-black uppercase rounded border border-emerald-500/20 flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" />
                          AES-256 / SHA-256
                        </span>
                      ) : item.configured ? (
                        <span className="px-1.5 py-0.5 bg-indigo-500/10 text-indigo-300 text-[9px] font-black uppercase rounded border border-indigo-500/20">
                          ENV RUNTIME
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 bg-white/5 text-slate-500 text-[9px] font-black uppercase rounded border border-white/5">
                          NIEUSTAWIONY
                        </span>
                      )}
                      {item.isCustom && (
                        <span className="px-1.5 py-0.5 bg-amber-500/10 text-amber-300 text-[9px] font-black uppercase rounded border border-amber-500/20">
                          WŁASNY
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">{item.description}</p>
                  </div>

                  {editingKey !== item.key && (
                    <div className="flex items-center gap-2 shrink-0">
                      {item.key === 'JWT_SECRET' && (
                        <button
                          onClick={() => setConfirmRotateJwt(true)}
                          disabled={generatingSecret}
                          className="px-3 py-1.5 bg-violet-600/20 hover:bg-violet-600/30 text-violet-300 font-black uppercase tracking-widest rounded-lg text-[9px] transition-all border border-violet-500/20 flex items-center gap-1"
                        >
                          <Shuffle className="w-3 h-3" />
                          Generuj
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setEditingKey(item.key);
                          setEditValue('');
                          setConfirmDeleteKey(null);
                        }}
                        className="px-3.5 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 font-black uppercase tracking-widest rounded-lg text-[9px] transition-all border border-indigo-500/20"
                      >
                        {item.configured ? 'Zmień' : 'Wdróż'}
                      </button>
                      {item.configured && item.source === 'vault' && (
                        confirmDeleteKey === item.key ? (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleDelete(item.key)}
                              disabled={deletingKey === item.key}
                              className="px-2.5 py-1.5 bg-red-600 hover:bg-red-500 text-white font-black uppercase rounded-lg text-[9px]"
                            >
                              {deletingKey === item.key ? '...' : 'Potwierdź'}
                            </button>
                            <button
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-2 py-1.5 bg-white/10 text-slate-300 font-bold uppercase rounded-lg text-[9px]"
                            >
                              Anuluj
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteKey(item.key)}
                            className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                            title="Usuń klucz ze skarbca"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>

                {editingKey === item.key ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1 relative">
                      <input
                        type={item.sensitive && !showSecret[item.key] ? 'password' : 'text'}
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        placeholder={`Wklej nową wartość dla ${item.key}...`}
                        className="w-full bg-[#09090B] border border-indigo-500/40 text-white rounded-xl px-4 py-2.5 text-sm font-mono pr-10 focus:outline-none focus:border-indigo-500"
                        autoFocus
                      />
                      {item.sensitive && (
                        <button
                          type="button"
                          onClick={() => setShowSecret((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white transition-colors"
                        >
                          {showSecret[item.key] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      )}
                    </div>
                    <button
                      onClick={() => handleSave(item.key)}
                      disabled={saving === item.key || !editValue.trim()}
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black uppercase rounded-xl text-[10px] transition-all flex items-center justify-center gap-1.5"
                    >
                      {saving === item.key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Zaszyfruj i zapisz
                    </button>
                    <button
                      onClick={() => {
                        setEditingKey(null);
                        setEditValue('');
                      }}
                      className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-slate-400 font-black uppercase rounded-xl text-[10px] transition-all"
                    >
                      Anuluj
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#09090B] border border-white/5 rounded-xl px-4 py-2.5">
                    <code className="text-xs font-mono text-slate-300 break-all">
                      {item.maskedValue || <span className="text-slate-600 italic">Nie ustawiono</span>}
                    </code>
                    {item.sha256 && (
                      <button
                        type="button"
                        onClick={() => copyHash(item.key, item.sha256)}
                        className="shrink-0 flex items-center gap-1.5 text-[10px] font-mono text-emerald-400/90 hover:text-emerald-300 bg-emerald-500/5 border border-emerald-500/15 px-2.5 py-1 rounded-lg transition-colors"
                        title={`Kliknij, aby skopiować pełny skrót SHA-256: ${item.sha256}`}
                      >
                        {copiedHashKey === item.key ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        SHA-256: {item.sha256.slice(0, 12)}…{item.sha256.slice(-6)}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const AdminTab: React.FC<AdminTabProps> = ({
  adminTab, setAdminTab, systemLogs, systemStats, voucherType, setVoucherType, voucherDuration, setVoucherDuration, voucherMaxUses, setVoucherMaxUses, handleCreateVoucher, createdVoucher, setCreatedVoucher, vouchers, adminUsers, handleAdminUserPremium, analyzingLogId, handleAnalyzeWithAI, aiAnalysis, bugReports, handleUpdateBugStatus, versionInfo, checkingVersion, fetchVersionInfo, handleTriggerUpdate, isUpdating, handleSystemRepair, isRepairing, fetchAdminLogs, diagData, handleDeleteVoucher, handleSendAnnouncement
}) => {
  const [newsTitle, setNewsTitle] = React.useState('');
  const [newsBody, setNewsBody] = React.useState('');
  const [pastAnnouncements, setPastAnnouncements] = React.useState<any[]>([]);

  React.useEffect(() => {
    if (adminTab === 'news') {
      fetch('/api/admin/broadcasts')
        .then(res => safeJson(res))
        .then(data => {
            if (data?.success) setPastAnnouncements(data.broadcasts);
        })
        .catch(() => {});
    }
  }, [adminTab]);

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-32">
      <div className="bg-[#111114] border border-white/5 rounded-[40px] p-8 shadow-2xl overflow-hidden relative">
        <div className="absolute top-0 right-0 p-8 opacity-5">
           <Settings className="w-48 h-48 rotate-12" />
        </div>
        <div className="relative z-10">
          <div className="flex items-center gap-4 mb-8">
            <div className="w-14 h-14 bg-indigo-600 rounded-3xl flex items-center justify-center shadow-lg shadow-indigo-600/30">
               <Settings className="w-7 h-7 text-white" />
            </div>
            <div>
               <h2 className="text-3xl font-black text-white">Centralny Panel Sterowania</h2>
               <p className="text-sm text-slate-500 font-bold uppercase tracking-widest mt-1">Narzędzia Administracyjne & Diagnostics</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 mb-10">
            <div className="bg-[#18181B] border border-emerald-500/20 rounded-2xl p-6 shadow-sm">
               <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-400"><Cpu className="w-5 h-5" /></div>
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-widest text-[10px]">Uptime Systemu</div>
               </div>
               <div className="text-2xl font-black text-white">{diagData ? `${Math.floor(diagData.system.uptime / 3600)}h ${Math.floor((diagData.system.uptime % 3600) / 60)}m` : '...'}</div>
               <div className="text-[10px] text-emerald-400 mt-1">CPU: Stabilne</div>
            </div>
            <div className="bg-[#18181B] border border-red-500/20 rounded-2xl p-6 shadow-sm">
               <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-red-500/10 rounded-lg text-red-400"><AlertCircle className="w-5 h-5" /></div>
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-widest text-[10px]">Błędy (24h)</div>
               </div>
               <div className="text-2xl font-black text-white">{systemLogs.filter(l => l.level === 'error').length}</div>
               <div className="text-[10px] text-red-400 mt-1">Krytyczne: {systemLogs.filter(l => l.level === 'error' && l.source === 'system').length}</div>
            </div>
            <div className="bg-[#18181B] border border-indigo-500/20 rounded-2xl p-6 shadow-sm">
               <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-400"><Users className="w-5 h-5" /></div>
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-widest text-[10px]">Serwery Bot</div>
               </div>
               <div className="text-2xl font-black text-white">{diagData?.discord?.guilds || 0}</div>
               <div className="text-[10px] text-indigo-400 mt-1">Aktywne: {systemStats.active_sessions || 0}</div>
            </div>
            <div className="bg-[#18181B] border border-indigo-500/30 rounded-2xl p-6 shadow-sm relative overflow-hidden group">
               <div className="absolute -right-4 -top-4 opacity-5 group-hover:opacity-10 transition-all rotate-12">
                  <Zap className="w-24 h-24 text-indigo-400" />
               </div>
               <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-400"><HardDrive className="w-5 h-5" /></div>
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-widest text-[10px]">Pamięć RAM (3GB Limit)</div>
               </div>
               <div className="text-2xl font-black text-white flex items-center gap-2">
                  {diagData ? `${Math.floor(diagData.system.memory.rss / 1024 / 1024)}MB` : '...'}
                  <span className="text-[10px] bg-indigo-500 text-white px-1.5 py-0.5 rounded-md font-black uppercase tracking-tighter">Ultra Mode</span>
               </div>
               <div className="text-[10px] text-slate-500 mt-1 flex justify-between items-center">
                  <span>Heap: {diagData ? `${Math.floor(diagData.system.memory.heapUsed / 1024 / 1024)}MB` : '...'}</span>
                  <span className="text-indigo-400 font-black">Optymalizacja Aktywna</span>
               </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 bg-[#18181B] rounded-2xl p-2 border border-white/5 mb-8">
            {[
              { id: 'config', label: 'Klucze API & Sekrety (SHA-256)', icon: Lock },
              { id: 'plugins', label: 'Pluginy Audio', icon: Cpu },
              { id: 'export', label: 'Pobierz Kod (.ZIP)', icon: Download },
              { id: 'logs', label: 'System Logs', icon: Terminal },
              { id: 'diag', label: 'Diagnostyka', icon: ShieldCheck },
              { id: 'players', label: 'Aktywni Gracze', icon: Music },
              { id: 'vouchers', label: 'Vouchery', icon: List },
              { id: 'users', label: 'Użytkownicy', icon: Activity },
              { id: 'news', label: 'Ogłoszenia', icon: Bell },
              { id: 'bugs', label: 'Zgłoszenia Błędów', icon: Activity },
              { id: 'updates', label: 'Co nowego', icon: Sparkles },
            ].map(tab => (
              <button key={tab.id} onClick={() => setAdminTab(tab.id as any)} className={cn("px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center gap-2", adminTab === tab.id ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20" : "text-slate-400 hover:text-white hover:bg-white/5")}>
                 <tab.icon className="w-3.5 h-3.5" />
                 {tab.label}
              </button>
            ))}
          </div>

          {adminTab === 'vouchers' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
               <div className="bg-[#18181B]/50 border border-white/5 rounded-3xl p-8">
                  <h3 className="text-lg font-bold text-white mb-6">Generuj vouchery premium</h3>
                  <form onSubmit={handleCreateVoucher} className="space-y-6">
                    <div>
                       <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Typ Nagrody</label>
                       <select value={voucherType} onChange={e => setVoucherType(e.target.value)} className="w-full bg-[#09090B] border border-white/10 text-white rounded-xl px-4 py-3.5 text-sm font-bold">
                          <option value="user_premium">User Premium (Global)</option>
                          <option value="guild_premium">Guild Premium (Serwer)</option>
                       </select>
                    </div>
                    <div>
                       <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Czas Trwania</label>
                       <div className="flex flex-wrap gap-2 mb-3">
                          {['7d','30d','90d','1y','lifetime'].map(d => (
                            <button key={d} type="button" onClick={() => setVoucherDuration(d)} className={cn("px-4 py-2 rounded-lg text-[10px] font-black border uppercase transition-all", voucherDuration === d ? "bg-indigo-500 text-white border-transparent" : "bg-black/40 text-slate-500 border-white/5")}>{d}</button>
                          ))}
                       </div>
                       <input type="text" value={voucherDuration} onChange={e => setVoucherDuration(e.target.value)} className="w-full bg-[#09090B] border border-white/10 text-white rounded-xl px-4 py-3.5 text-sm font-bold" placeholder="Inny czas (np. 14d, 2y)" />
                    </div>
                    <div>
                       <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Maksymalna Liczba Użyć</label>
                       <input type="number" min="1" value={voucherMaxUses} onChange={e => setVoucherMaxUses(parseInt(e.target.value) || 1)} className="w-full bg-[#09090B] border border-white/10 text-white rounded-xl px-4 py-3.5 text-sm font-bold" />
                    </div>
                    <button type="submit" className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 text-white font-black uppercase tracking-widest rounded-xl text-xs transition-all shadow-xl shadow-indigo-600/20">Generuj Kod</button>
                  </form>
               </div>
               <div className="space-y-4">
                  {createdVoucher ? (
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-3xl p-8 relative overflow-hidden group">
                       <h4 className="text-emerald-500 font-black uppercase tracking-widest text-[10px] mb-2">Success! Kod wygenerowany:</h4>
                       <div className="bg-black/60 border border-white/5 p-6 rounded-2xl text-center mb-4">
                          <code className="text-4xl font-mono font-black text-white tracking-widest select-all">{createdVoucher.code}</code>
                       </div>
                       <button onClick={() => setCreatedVoucher(null)} className="text-[10px] font-black text-slate-500 uppercase hover:text-white transition-colors">Wyczyść</button>
                    </div>
                  ) : (
                    <div className="bg-[#18181B]/30 border border-dashed border-white/10 rounded-3xl p-12 text-center flex flex-col items-center justify-center h-full opacity-50">
                       <Plus className="w-10 h-10 text-slate-600 mb-4" />
                       <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Tutaj pojawi się kod</p>
                    </div>
                  )}
                  <div className="bg-[#18181B]/50 border border-white/5 rounded-3xl p-6">
                    <h4 className="text-xs font-bold text-white uppercase tracking-widest mb-4">Ostatnio wygenerowane</h4>
                    <div className="space-y-2 max-h-[200px] overflow-y-auto pr-2 custom-scrollbar">
                       {vouchers.slice(0, 10).map((v, i) => (
                         <div key={i} className="flex justify-between items-center bg-black/40 p-3 rounded-xl border border-white/5 group">
                            <div>
                               <code className="text-xs font-mono font-bold text-slate-300">{v.code}</code>
                               <div className="text-[9px] text-slate-500 uppercase font-black">{v.uses}/{v.max_uses} użyć</div>
                            </div>
                            <button onClick={() => handleDeleteVoucher(v.code)} className="p-2 text-slate-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all">
                               <Trash2 className="w-3.5 h-3.5" />
                            </button>
                         </div>
                       ))}
                    </div>
                  </div>
               </div>
            </div>
          )}

          {adminTab === 'users' && (
             <div className="bg-[#18181B]/50 border border-white/5 rounded-3xl overflow-hidden shadow-2xl">
                <table className="w-full text-left">
                   <thead>
                      <tr className="bg-black/40 border-b border-white/5">
                         <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Użytkownik</th>
                         <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">ID</th>
                         <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Premium</th>
                         <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Zarządzaj</th>
                      </tr>
                   </thead>
                   <tbody className="divide-y divide-white/5">
                      {adminUsers.map(u => (
                        <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                           <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                 <div className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-500/20 flex items-center justify-center font-bold text-indigo-400 text-xs">{u.username?.[0] || '?'}</div>
                                 <span className="font-bold text-sm text-white">{u.username}</span>
                              </div>
                           </td>
                           <td className="px-6 py-4 text-xs font-mono text-slate-500">{u.id}</td>
                           <td className="px-6 py-4">
                              <span className={cn("px-2 py-0.5 rounded-full text-[9px] font-black uppercase border", u.premium === 1 ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" : "bg-slate-500/10 text-slate-500 border-slate-500/20")}>
                                 {u.premium === 1 ? 'Active' : 'No'}
                              </span>
                           </td>
                           <td className="px-6 py-4">
                              <div className="flex gap-2">
                                 <button onClick={() => handleAdminUserPremium(u.id, u.premium === 1 ? 'revoke' : 'grant')} className={cn("px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all", u.premium === 1 ? "bg-red-500/10 text-red-500 border border-red-500/20" : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20")}>
                                    {u.premium === 1 ? 'Revoke' : 'Grant Premium'}
                                 </button>
                              </div>
                           </td>
                        </tr>
                      ))}
                   </tbody>
                </table>
             </div>
          )}

          {adminTab === 'news' && (
             <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="bg-[#18181B]/50 border border-white/5 rounded-3xl p-8">
                   <h3 className="text-xl font-black text-white mb-6 flex items-center gap-3">
                     <Bell className="w-6 h-6 text-indigo-400" />
                     Globalne Ogłoszenie
                   </h3>
                   <div className="space-y-4">
                      <div>
                         <label className="block text-[10px] font-black text-slate-500 uppercase mb-2">Tytuł</label>
                         <input type="text" value={newsTitle} onChange={e => setNewsTitle(e.target.value)} className="w-full bg-black/40 border border-white/10 text-white rounded-xl px-4 py-3 text-sm font-bold" placeholder="np. Nowa Aktualizacja!" />
                      </div>
                      <div>
                         <label className="block text-[10px] font-black text-slate-500 uppercase mb-2">Wiadomość</label>
                         <textarea rows={5} value={newsBody} onChange={e => setNewsBody(e.target.value)} className="w-full bg-black/40 border border-white/10 text-white rounded-xl px-4 py-3 text-sm font-medium resize-none" placeholder="Treść ogłoszenia..." />
                      </div>
                      <button 
                        onClick={() => { handleSendAnnouncement(newsTitle, newsBody); setNewsTitle(''); setNewsBody(''); }}
                        className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 text-white font-black uppercase tracking-widest rounded-2xl text-xs transition-all shadow-xl shadow-indigo-600/20"
                      >
                         Wyślij do wszystkich serwerów
                      </button>
                   </div>
                </div>

                <div className="bg-indigo-500/5 border border-indigo-500/10 rounded-3xl p-8 relative overflow-hidden">
                   <div className="absolute top-0 right-0 p-8 opacity-10">
                     <ShieldCheck className="w-32 h-32" />
                   </div>
                   <h4 className="text-xs font-black text-indigo-400 uppercase tracking-widest mb-4">Informacja</h4>
                   <p className="text-sm text-slate-400 leading-relaxed mb-6">
                      Wysłanie ogłoszenia wyśle sformatowany Embed do domyślnych kanałów tekstowych na każdym serwerze, na którym znajduje się bot. 
                      Używaj tej funkcji tylko do ważnych komunikatów technicznych lub nowości.
                   </p>
                   <div className="bg-black/40 p-4 rounded-2xl border border-white/5 space-y-2">
                       <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-indigo-500" />
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Podgląd Odbiorców</span>
                       </div>
                       <div className="text-2xl font-black text-white">{diagData?.discord?.guilds || 0} serwerów</div>
                   </div>
                </div>

                <div className="md:col-span-2 bg-[#18181B]/50 border border-white/5 rounded-3xl p-8">
                   <h3 className="text-xl font-black text-white mb-6 flex items-center gap-3">
                     <List className="w-6 h-6 text-slate-400" />
                     Historia Wysłanych Ogłoszeń
                   </h3>
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {pastAnnouncements.length === 0 ? (
                        <div className="md:col-span-2 py-12 text-center text-slate-600 font-bold italic border border-dashed border-white/5 rounded-3xl">Brak historii ogłoszeń.</div>
                      ) : (
                        pastAnnouncements.map(ann => (
                          <div key={ann.id} className="bg-black/40 border border-white/5 rounded-2xl p-6 relative overflow-hidden group">
                             <div className="absolute top-0 right-0 p-4 opacity-5">
                                <Bell className="w-12 h-12" />
                             </div>
                             <div className="flex justify-between items-start mb-3">
                                <h4 className="text-white font-bold">{ann.title}</h4>
                                <span className="text-[10px] font-mono text-slate-500">{new Date(ann.created_at).toLocaleString()}</span>
                             </div>
                             <p className="text-xs text-slate-400 leading-relaxed mb-4 line-clamp-3">{ann.body}</p>
                             <div className="pt-3 border-t border-white/5 flex items-center justify-between text-[9px] font-black uppercase text-slate-600 tracking-widest">
                                <span>Autor ID: {ann.created_by}</span>
                                <span className="text-indigo-400">Broadcast Success</span>
                             </div>
                          </div>
                        ))
                      )}
                   </div>
                </div>
             </div>
          )}

          {adminTab === 'bugs' && (
            <div className="space-y-4">
               {bugReports.length === 0 ? (
                 <div className="bg-[#18181B]/50 border border-white/5 rounded-3xl p-12 text-center text-slate-600 font-bold italic">Brak aktywnych zgłoszeń błędów.</div>
               ) : (
                 bugReports.map(bug => (
                   <div key={bug.id} className="bg-[#18181B]/50 border border-white/5 rounded-3xl p-6">
                      <div className="flex justify-between items-start mb-4">
                         <div className="flex items-center gap-3">
                            <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-black uppercase", bug.priority === 'high' ? 'bg-red-500 text-white' : bug.priority === 'medium' ? 'bg-amber-500 text-white' : 'bg-indigo-500 text-white')}>{bug.priority}</span>
                            <h4 className="text-white font-bold">{bug.title}</h4>
                         </div>
                         <div className="flex gap-2">
                            <button onClick={() => handleUpdateBugStatus(bug.id, 'fixed')} className="px-3 py-1.5 bg-emerald-500/10 text-emerald-400 rounded-lg text-[10px] font-black uppercase hover:bg-emerald-500/20">Resolved</button>
                            <button onClick={() => handleUpdateBugStatus(bug.id, 'closed')} className="px-3 py-1.5 bg-white/5 text-slate-500 rounded-lg text-[10px] font-black uppercase hover:bg-white/10">Archive</button>
                         </div>
                      </div>
                      <p className="text-sm text-slate-400 mb-4">{bug.description}</p>
                      <div className="flex items-center justify-between pt-4 border-t border-white/5 text-[10px] font-bold text-slate-600 uppercase tracking-widest">
                         <span>Zgłosił ID: {bug.user_id}</span>
                         <span>Status: <span className="text-indigo-400">{bug.status}</span> • {new Date(bug.created_at).toLocaleString()}</span>
                      </div>
                   </div>
                 ))
               )}
            </div>
          )}

          {adminTab === 'updates' && (
             <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="bg-[#18181B]/50 border border-white/5 rounded-3xl p-8 relative overflow-hidden group">
                   <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-all rotate-12">
                      <Sparkles className="w-32 h-32" />
                   </div>
                   <h3 className="text-xl font-black text-white mb-6">Aktualizacja Systemu & Naprawa</h3>
                   <div className="space-y-4 mb-10">
                      <div className="flex justify-between items-center p-4 bg-black/40 rounded-2xl border border-white/5">
                         <span className="text-[10px] font-black text-slate-500 uppercase">Aktualna Wersja</span>
                         <span className="text-sm font-mono font-bold text-emerald-400">{versionInfo?.current || 'Scanning...'}</span>
                      </div>
                      <div className="flex justify-between items-center p-4 bg-black/40 rounded-2xl border border-white/5">
                         <span className="text-[10px] font-black text-slate-500 uppercase">Najnowsza Dostępna</span>
                         <span className="text-sm font-mono font-bold text-white">{versionInfo?.latest || 'Connecting...'}</span>
                      </div>
                   </div>
                   <div className="space-y-3">
                      <button onClick={handleTriggerUpdate} disabled={isUpdating} className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-600/50 text-white font-black uppercase tracking-widest rounded-2xl text-xs transition-all shadow-xl shadow-indigo-600/20 flex items-center justify-center gap-3">
                         {isUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                         Wymuś Aktualizację Extractors
                      </button>
                      <button onClick={handleSystemRepair} disabled={isRepairing} className="w-full py-4 bg-white/5 hover:bg-white/10 text-white font-black uppercase tracking-widest rounded-2xl text-xs transition-all border border-white/5 flex items-center justify-center gap-3">
                         {isRepairing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                         Procedura Autonaprawy Systemu
                      </button>
                   </div>
                </div>

                <div className="bg-[#18181B]/30 border border-white/5 rounded-3xl p-8">
                   <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2">
                     <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                     Ostatnie Aktualizacje (v{CHANGELOG[0].version})
                   </h4>
                   <div className="space-y-5">
                      {CHANGELOG[0].features.slice(0, 4).map((f, i) => (
                        <div key={i} className="flex gap-4 group">
                           <div className={cn(
                             "shrink-0 w-10 h-10 rounded-xl flex items-center justify-center transition-all",
                             f.type === 'new' ? "bg-emerald-500/10 text-emerald-400 group-hover:bg-emerald-500/20" : 
                             f.type === 'fix' ? "bg-red-500/10 text-red-400 group-hover:bg-red-500/20" : 
                             "bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500/20"
                           )}>
                              {f.type === 'new' ? <Plus className="w-5 h-5" /> : f.type === 'fix' ? <AlertCircle className="w-5 h-5" /> : <Zap className="w-5 h-5" />}
                           </div>
                           <div className="flex-1">
                              <div className={cn("text-[10px] font-black uppercase tracking-wider mb-0.5", 
                                f.type === 'new' ? "text-emerald-500" : f.type === 'fix' ? "text-red-500" : "text-indigo-500"
                              )}>
                                 {f.type === 'new' ? 'Nowość' : f.type === 'fix' ? 'Poprawka' : 'Ulepszenie'}
                              </div>
                              <p className="text-xs text-slate-300 font-medium leading-relaxed">{f.text}</p>
                           </div>
                        </div>
                      ))}
                   </div>
                   <div className="mt-8 pt-6 border-t border-white/5">
                      <p className="text-[10px] text-slate-500 font-bold italic">
                        Pełna historia zmian dostępna jest w oknie powitalnym przy starcie aplikacji.
                      </p>
                   </div>
                </div>

                <div className="md:col-span-2 bg-[#18181B]/50 border border-white/5 rounded-3xl p-8">
                   <h3 className="text-xl font-black text-white mb-6">Historia Zmian (Full Changelog)</h3>
                   <div className="space-y-8 max-h-[500px] overflow-y-auto pr-4 custom-scrollbar">
                      {CHANGELOG.map((entry) => (
                        <div key={entry.version} className="relative pl-8 border-l border-white/5">
                           <div className="absolute left-0 top-1.5 -translate-x-1/2 w-2 h-2 rounded-full bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.5)]" />
                           <div className="flex items-center gap-3 mb-3">
                              <span className="text-xs font-black text-white px-2 py-1 bg-white/5 rounded-lg border border-white/5">v{entry.version}</span>
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{entry.date}</span>
                           </div>
                           <ul className="space-y-2">
                              {entry.features.map((f, i) => (
                                <li key={i} className="flex items-start gap-3 text-xs text-slate-400 leading-relaxed">
                                   <div className={cn("mt-1 w-1.5 h-1.5 rounded-full shrink-0", f.type === 'new' ? 'bg-emerald-500' : f.type === 'fix' ? 'bg-red-500' : 'bg-indigo-500')} />
                                   {f.text}
                                </li>
                              ))}
                           </ul>
                        </div>
                      ))}
                   </div>
                </div>
             </div>
          )}

          {adminTab === 'players' && (
             <div className="bg-[#18181B]/50 border border-white/5 rounded-3xl overflow-hidden shadow-2xl">
                <table className="w-full text-left">
                   <thead>
                      <tr className="bg-black/40 border-b border-white/5">
                         <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Serwer (Guild)</th>
                         <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Status</th>
                         <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Kolejka</th>
                         <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Teraz Gra</th>
                      </tr>
                   </thead>
                   <tbody className="divide-y divide-white/5">
                      {diagData?.players?.length === 0 ? (
                        <tr><td colSpan={4} className="px-6 py-12 text-center text-slate-500 font-bold italic">Brak aktywnych odtwarzaczy.</td></tr>
                      ) : (
                        (diagData?.activePlayers || []).map((p: any) => (
                           <tr key={p.guildId} className="hover:bg-white/[0.02] transition-colors">
                              <td className="px-6 py-4">
                                 <div>
                                    <div className="font-bold text-sm text-white">{p.guildName}</div>
                                    <div className="text-[10px] text-slate-500 font-mono">{p.guildId}</div>
                                 </div>
                              </td>
                              <td className="px-6 py-4">
                                 <span className={cn("px-2 py-0.5 rounded-full text-[9px] font-black uppercase", p.state === 'playing' ? "bg-emerald-500/10 text-emerald-500" : "bg-amber-500/10 text-amber-500")}>
                                    {p.state}
                                 </span>
                              </td>
                              <td className="px-6 py-4">
                                 <div className="text-xs text-white font-bold">{p.queueLength} utworów</div>
                                 <div className="text-[10px] text-slate-500">Vol: {p.volume}%</div>
                              </td>
                              <td className="px-6 py-4 max-w-xs">
                                 {p.nowPlaying ? (
                                    <div className="truncate">
                                       <span className="text-indigo-400 font-bold text-xs">{p.nowPlaying.title}</span>
                                       <span className="text-slate-500 text-[10px] ml-2">by {p.nowPlaying.author}</span>
                                    </div>
                                 ) : (
                                    <span className="text-slate-600 text-[10px] italic">Nic nie gra</span>
                                 )}
                              </td>
                           </tr>
                        ))
                      )}
                   </tbody>
                </table>
             </div>
          )}

          {adminTab === 'plugins' && (
            <PluginsTab />
          )}

          {adminTab === 'export' && (
            <div className="bg-[#18181B]/50 border border-white/5 rounded-3xl p-8 space-y-6">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-red-500/10 rounded-2xl text-red-400">
                  <Download className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white uppercase tracking-widest">Eksport i Pobieranie Kodu (Tylko Właściciel)</h3>
                  <p className="text-xs text-slate-500 font-bold uppercase tracking-widest mt-1">Pobierz kompletną, zabezpieczoną paczkę źródłową bota i panelu WWW</p>
                </div>
              </div>

              <div className="p-6 bg-black/40 rounded-2xl border border-white/5 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-xl">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white text-base font-mono">snajperrr-music-bot-complete.zip</span>
                    <span className="text-[11px] text-emerald-400 font-mono">· Dostęp chroniony sesją właściciela</span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Archiwum zawiera kompletny kod źródłowy: silnik bota Discord, 38 autorskich i opatentowanych pluginów muzycznych, serwer Express API, bazę SQLite, dashboard React 19 oraz konfiguracje wdrożeniowe.
                  </p>
                  <div className="flex flex-wrap gap-4 pt-1 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Bez ciężkiego node_modules</span>
                    <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Zawiera 38 pluginów i rejestr patentów</span>
                    <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Gotowy szablon .env.example</span>
                  </div>
                </div>

                <a
                  href="/api/download"
                  download="snajperrr-music-bot-complete.zip"
                  className="w-full md:w-auto shrink-0 flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-bold text-sm shadow-xl shadow-red-600/25 transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Download className="w-4 h-4" />
                  Pobierz Cały Kod (.ZIP)
                </a>
              </div>
            </div>
          )}

          {adminTab === 'config' && (
            <ConfigPanel />
          )}

          {adminTab === 'diag' && (
            <DiagnosticView data={diagData} handleSystemRepair={handleSystemRepair} isRepairing={isRepairing} />
          )}

          {adminTab === 'logs' && (
             <div className="space-y-4">
                <div className="bg-[#18181B]/50 border border-white/5 rounded-3xl overflow-hidden shadow-2xl">
                   <div className="bg-black/40 px-6 py-4 border-b border-white/5 flex justify-between items-center">
                      <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Ostatnie Logi Systemowe</span>
                      <button onClick={fetchAdminLogs} className="p-2 text-slate-500 hover:text-white transition-colors"><RefreshCw className="w-4 h-4" /></button>
                   </div>
                   <div className="max-h-[600px] overflow-y-auto custom-scrollbar">
                      <table className="w-full text-left">
                         <thead>
                            <tr className="bg-black/20 text-[10px] font-black text-slate-600 uppercase border-b border-white/5">
                               <th className="px-6 py-3">Typ</th>
                               <th className="px-6 py-3">Źródło</th>
                               <th className="px-6 py-3">Wiadomość</th>
                               <th className="px-6 py-3">AI / Diagnostic</th>
                            </tr>
                         </thead>
                         <tbody className="divide-y divide-white/5">
                            {systemLogs.map(log => (
                               <React.Fragment key={log.id}>
                                  <tr className={cn("hover:bg-white/[0.01] transition-colors text-[11px]", log.level === 'error' ? 'bg-red-500/[0.02]' : '')}>
                                     <td className="px-6 py-4">
                                        <span className={cn("px-2 py-0.5 rounded font-black uppercase text-[9px]", log.level === 'error' ? "bg-red-500 text-white" : (log.level === 'warn' ? "bg-amber-500 text-white" : "bg-indigo-500 text-white"))}>{log.level}</span>
                                     </td>
                                     <td className="px-6 py-4 font-mono font-bold text-slate-500 tracking-tighter">{log.source}</td>
                                     <td className="px-6 py-4 text-slate-300 max-w-xs truncate">{log.message}</td>
                                     <td className="px-6 py-4">
                                        {log.level === 'error' && !log.solution && !aiAnalysis[log.id] && (
                                           <button onClick={() => handleAnalyzeWithAI(log.id)} disabled={analyzingLogId === log.id} className="text-indigo-400 font-black uppercase text-[10px] hover:text-white flex items-center gap-2">
                                              {analyzingLogId === log.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                                              Analyze
                                           </button>
                                        )}
                                        {(log.solution || aiAnalysis[log.id]) && <span className="text-emerald-400 font-bold text-[10px] uppercase">Solution OK</span>}
                                     </td>
                                  </tr>
                                  {(log.solution || aiAnalysis[log.id]) && (
                                     <tr className="bg-indigo-500/[0.03]">
                                        <td colSpan={4} className="px-6 py-4">
                                           <div className="bg-[#09090B] p-4 rounded-xl border border-indigo-500/10 text-[11px] text-slate-400">
                                              <ReactMarkdown>{log.solution || aiAnalysis[log.id]}</ReactMarkdown>
                                           </div>
                                        </td>
                                     </tr>
                                  )}
                               </React.Fragment>
                            ))}
                         </tbody>
                      </table>
                   </div>
                </div>
             </div>
          )}
        </div>
      </div>
    </div>
  );
};
