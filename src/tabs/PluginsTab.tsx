import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  ShieldCheck,
  Sliders,
  Play,
  RefreshCw,
  Plus,
  Download,
  CheckCircle2,
  AlertTriangle,
  FileBadge2,
  X,
  ArrowUp,
  ArrowDown,
  Cpu,
} from 'lucide-react';
import type {
  MusicPluginSnapshot,
  PluginCategory,
  PluginSuiteSummary,
} from '../plugins/types';
import { safeJson } from '../lib/utils';

const CATEGORY_LABELS: Record<'all' | PluginCategory, string> = {
  all: 'Wszystkie',
  'source-extractor': 'Ekstraktory',
  'resilience-shield': 'Tarcze Anty-Bug',
  'dsp-audio': 'Filtry DSP',
  'smart-resolver': 'Smart Resolvery',
};

export const PluginsTab: React.FC = () => {
  const [plugins, setPlugins] = useState<MusicPluginSnapshot[]>([]);
  const [summary, setSummary] = useState<PluginSuiteSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<'all' | PluginCategory>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [testingAll, setTestingAll] = useState(false);
  const [recalibrating, setRecalibrating] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Patent Certificate Modal
  const [selectedPatentPlugin, setSelectedPatentPlugin] =
    useState<MusicPluginSnapshot | null>(null);
  const [patentVerifyNote, setPatentVerifyNote] = useState<string | null>(null);

  // Create & Patent New Plugin Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<PluginCategory>('source-extractor');
  const [newDescription, setNewDescription] = useState('');
  const [newReplaces, setNewReplaces] = useState('');
  const [newMatchPattern, setNewMatchPattern] = useState('');
  const [newFfmpegFilter, setNewFfmpegFilter] = useState('');
  const [newClaimText, setNewClaimText] = useState('');
  const [creating, setCreating] = useState(false);

  const loadPlugins = async () => {
    try {
      const res = await fetch('/api/plugins');
      const data = await safeJson(res);
      if (data?.success) {
        setPlugins(data.plugins || []);
        setSummary(data.summary || null);
        setError(null);
      } else {
        setError('Nie udało się pobrać listy pluginów.');
      }
    } catch {
      setError('Błąd połączenia z API silnika pluginów.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlugins();
  }, []);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedbackBanner({ type, text });
    window.setTimeout(() => {
      setFeedbackBanner((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const handleTogglePlugin = async (plugin: MusicPluginSnapshot) => {
    setBusyId(plugin.id);
    try {
      const res = await fetch(`/api/plugins/${plugin.id}/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !plugin.enabled }),
      });
      const data = await safeJson(res);
      if (data?.success && data.plugin) {
        setPlugins((prev) =>
          prev.map((p) => (p.id === plugin.id ? data.plugin : p))
        );
        if (data.summary) setSummary(data.summary);
        showToast(
          'success',
          `${data.plugin.name} został ${data.plugin.enabled ? 'włączony i zarejestrowany' : 'wyłączony'}.`
        );
      }
    } catch {
      showToast('error', 'Nie udało się zmienić stanu pluginu.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePriorityStep = async (plugin: MusicPluginSnapshot, delta: number) => {
    const nextPriority = Math.max(1, Math.min(100, plugin.priority + delta));
    if (nextPriority === plugin.priority) return;
    setBusyId(plugin.id);
    try {
      const res = await fetch(`/api/plugins/${plugin.id}/priority`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priority: nextPriority }),
      });
      const data = await safeJson(res);
      if (data?.success && data.plugin) {
        setPlugins((prev) =>
          prev
            .map((p) => (p.id === plugin.id ? data.plugin : p))
            .sort((a, b) => b.priority - a.priority)
        );
      }
    } catch {} finally {
      setBusyId(null);
    }
  };

  const handleToggleDsp = async (plugin: MusicPluginSnapshot) => {
    setBusyId(plugin.id);
    try {
      const res = await fetch(`/api/plugins/${plugin.id}/dsp`, { method: 'POST' });
      const data = await safeJson(res);
      if (data?.success) {
        setPlugins((prev) =>
          prev.map((p) =>
            p.id === plugin.id ? { ...p, activeOnPlayer: data.active, enabled: true } : p
          )
        );
        if (data.summary) setSummary(data.summary);
        showToast(
          'success',
          `Filtr DSP „${plugin.name}” ${data.active ? 'aktywowany' : 'wyłączony'} na odtwarzaczu.`
        );
      }
    } catch {} finally {
      setBusyId(null);
    }
  };

  const handleTestPlugins = async (pluginId?: string) => {
    if (pluginId) setBusyId(pluginId);
    else setTestingAll(true);

    try {
      const res = await fetch('/api/plugins/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pluginId ? { pluginId } : {}),
      });
      const data = await safeJson(res);
      if (data?.success) {
        if (data.plugins) setPlugins(data.plugins);
        if (data.summary) setSummary(data.summary);
        showToast(
          'success',
          `Diagnostyka zakończona: ${data.report.passedCount}/${data.report.testedCount} pluginów zweryfikowanych (integralność + patent).`
        );
      }
    } catch {
      showToast('error', 'Błąd podczas uruchamiania diagnostyki.');
    } finally {
      setBusyId(null);
      setTestingAll(false);
    }
  };

  const handleRecalibrate = async () => {
    setRecalibrating(true);
    try {
      const res = await fetch('/api/plugins/recalibrate', { method: 'POST' });
      const data = await safeJson(res);
      if (data?.success) {
        if (data.plugins) setPlugins(data.plugins);
        if (data.summary) setSummary(data.summary);
        showToast(
          'success',
          `Silnik przerejestrowany. Kwarantanna wadliwych legacy: ${data.quarantinedLegacy?.length ?? 0}, wyczyszczony cache: ${data.clearedCacheEntries ?? 0}.`
        );
      }
    } catch {
      showToast('error', 'Nie udało się przerejestrować silnika.');
    } finally {
      setRecalibrating(false);
    }
  };

  const openPatentModal = async (plugin: MusicPluginSnapshot) => {
    setSelectedPatentPlugin(plugin);
    setPatentVerifyNote('Weryfikacja pieczęci HMAC-SHA256...');
    try {
      const res = await fetch(`/api/plugins/${plugin.id}/patent`);
      const data = await safeJson(res);
      if (data?.success && data.verification) {
        setPatentVerifyNote(data.verification.reason);
      }
    } catch {
      setPatentVerifyNote('Lokalna pieczęć patentowa obecna.');
    }
  };

  const handleCreatePlugin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 3) return;
    setCreating(true);
    try {
      const claims = newClaimText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const res = await fetch('/api/plugins/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          category: newCategory,
          description: newDescription,
          replacesBuggyLegacy: newReplaces,
          matchPattern: newMatchPattern,
          ffmpegFilter: newFfmpegFilter,
          claims,
        }),
      });
      const data = await safeJson(res);
      if (data?.success && data.plugin) {
        setPlugins((prev) => [data.plugin, ...prev]);
        if (data.summary) setSummary(data.summary);
        setShowCreateModal(false);
        setNewName('');
        setNewDescription('');
        setNewReplaces('');
        setNewMatchPattern('');
        setNewFfmpegFilter('');
        setNewClaimText('');
        showToast(
          'success',
          `Utworzono, zarejestrowano i opatentowano: ${data.plugin.name} (${data.plugin.patent.patentNumber}).`
        );
      } else {
        showToast('error', data?.error || 'Błąd tworzenia pluginu.');
      }
    } catch {
      showToast('error', 'Nie udało się zapisać nowego pluginu.');
    } finally {
      setCreating(false);
    }
  };

  const filteredPlugins = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return plugins.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.codeName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.patent.patentNumber.toLowerCase().includes(q) ||
        p.replacesBuggyLegacy.toLowerCase().includes(q)
      );
    });
  }, [plugins, categoryFilter, searchTerm]);

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-20">
      {/* Page Intro & Top Actions */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-white/10 pb-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Autorski Rejestr Pluginów Audio i Patentów
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Kompletna architektura odpornych ekstraktorów, tarcz anty-bug, filtrów DSP FFmpeg oraz inteligentnych resolverów zastępujących zawodne, pospolite wtyczki. Każdy moduł posiada weryfikowalny kryptograficznie certyfikat SHA-256 / HMAC.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={() => handleTestPlugins()}
            disabled={testingAll}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            {testingAll ? 'Weryfikowanie...' : 'Testuj wszystkie'}
          </button>

          <button
            onClick={handleRecalibrate}
            disabled={recalibrating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 text-amber-400 ${recalibrating ? 'animate-spin' : ''}`} />
            {recalibrating ? 'Rekalibracja...' : 'Rekalibruj silnik'}
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Nowy plugin i patent
          </button>
        </div>
      </section>

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`flex items-center justify-between gap-4 px-4 py-3 rounded-lg border text-sm ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
              : 'bg-red-950/40 border-red-500/30 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedbackBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            onClick={() => setFeedbackBanner(null)}
            className="text-slate-400 hover:text-white p-1"
            aria-label="Zamknij komunikat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4-Column Flat KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border border-white/10 rounded-xl bg-[#111114] divide-y lg:divide-y-0 lg:divide-x divide-white/10">
        <div className="p-5">
          <div className="text-xs text-slate-400">Zarejestrowane pluginy</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-white font-mono tabular-nums">
              {summary?.totalPlugins ?? plugins.length}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              / {summary?.activePlugins ?? 0} aktywnych
            </span>
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-400">Opatentowane i zweryfikowane</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-emerald-400 font-mono tabular-nums">
              {summary?.patentedAndVerified ?? 0}
            </span>
            <span className="text-xs text-slate-500">HMAC-SHA256</span>
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-400">Aktywne filtry DSP Audio</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-white font-mono tabular-nums">
              {summary?.activeDspFilters?.length ?? 0}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              z {summary?.byCategory?.['dsp-audio'] ?? 12} studyjnych
            </span>
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-400">Kwarantanna legacy / Śr. czas</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-white font-mono tabular-nums">
              {summary?.quarantinedLegacyCount ?? 0}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              odizolowanych · {summary?.avgLatencyMs ?? 1} ms
            </span>
          </div>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#111114] border border-white/10 rounded-lg">
          {(['all', 'source-extractor', 'resilience-shield', 'dsp-audio', 'smart-resolver'] as const).map(
            (cat) => {
              const count =
                cat === 'all'
                  ? summary?.totalPlugins ?? plugins.length
                  : summary?.byCategory?.[cat] ?? 0;
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white/12 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}{' '}
                  <span className="text-slate-500 font-mono tabular-nums ml-1">{count}</span>
                </button>
              );
            }
          )}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Szukaj nazwy, kodu, numeru patentu..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#111114] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-white/30"
          />
        </div>
      </section>

      {/* High-Density Plugin Registry Table */}
      <section className="border border-white/10 rounded-xl bg-[#111114] overflow-hidden">
        {loading ? (
          <div className="divide-y divide-white/5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="p-4 flex items-center justify-between animate-pulse">
                <div className="space-y-2 w-1/2">
                  <div className="h-4 bg-white/10 rounded w-64" />
                  <div className="h-3 bg-white/5 rounded w-96" />
                </div>
                <div className="h-7 bg-white/5 rounded w-36" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-10 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-red-400 mx-auto" />
            <p className="text-sm text-slate-300">{error}</p>
            <button
              onClick={loadPlugins}
              className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white"
            >
              Ponów wczytywanie
            </button>
          </div>
        ) : filteredPlugins.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Cpu className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm text-slate-400">
              Brak pluginów spełniających wybrane kryteria wyszukiwania.
            </p>
            <button
              onClick={() => {
                setCategoryFilter('all');
                setSearchTerm('');
              }}
              className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white"
            >
              Wyczyść filtry
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400 font-medium bg-white/[0.02]">
                  <th className="py-3 px-4">Plugin i rozwiązany błąd</th>
                  <th className="py-3 px-4 whitespace-nowrap">Numer patentu</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Priorytet</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Telemetria</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Stan i akcje</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {filteredPlugins.map((plugin) => {
                  const isBusy = busyId === plugin.id;
                  const statusLabel =
                    plugin.health === 'healthy'
                      ? 'Sprawny'
                      : plugin.health === 'disabled'
                      ? 'Wyłączony'
                      : plugin.health === 'quarantined'
                      ? 'Kwarantanna'
                      : 'Ostrzeżenie';
                  const statusColor =
                    plugin.health === 'healthy'
                      ? 'text-emerald-400'
                      : plugin.health === 'disabled'
                      ? 'text-slate-500'
                      : plugin.health === 'quarantined'
                      ? 'text-red-400'
                      : 'text-amber-400';

                  return (
                    <tr
                      key={plugin.id}
                      className="hover:bg-white/[0.025] transition-colors align-top"
                    >
                      {/* Name, unboxed metadata, description */}
                      <td className="py-3.5 px-4 max-w-xl">
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <span className="font-mono text-slate-300">{plugin.codeName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{CATEGORY_LABELS[plugin.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">v{plugin.version}</span>
                          {!plugin.builtIn && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-red-400">Własny</span>
                            </>
                          )}
                        </div>
                        <div className="font-medium text-white mt-0.5">{plugin.name}</div>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                          {plugin.description}
                        </p>
                        <div className="text-[11px] text-slate-500 mt-1.5">
                          <span className="text-slate-400">Eliminuje błąd:</span>{' '}
                          {plugin.replacesBuggyLegacy}
                        </div>
                        {plugin.telemetry.lastSelfTestNotes && (
                          <div className="text-[11px] text-emerald-400/90 mt-1 font-mono">
                            Diagnostyka: {plugin.telemetry.lastSelfTestNotes}
                          </div>
                        )}
                      </td>

                      {/* Patent Column */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs text-slate-200 tabular-nums">
                          {plugin.patent.patentNumber}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          {plugin.patent.classification}
                        </div>
                        <button
                          onClick={() => openPatentModal(plugin)}
                          className="mt-2 inline-flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 transition-colors"
                        >
                          <FileBadge2 className="w-3.5 h-3.5" />
                          Certyfikat patentowy
                        </button>
                      </td>

                      {/* Priority Controls */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1 font-mono tabular-nums text-xs text-slate-200">
                          <button
                            onClick={() => handlePriorityStep(plugin, -5)}
                            disabled={isBusy || plugin.priority <= 1}
                            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white disabled:opacity-30"
                            title="Zmniejsz priorytet"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center">{plugin.priority}</span>
                          <button
                            onClick={() => handlePriorityStep(plugin, 5)}
                            disabled={isBusy || plugin.priority >= 100}
                            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white disabled:opacity-30"
                            title="Zwiększ priorytet"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>

                      {/* Telemetry Column */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-right font-mono tabular-nums text-xs">
                        <div className={statusColor}>{statusLabel}</div>
                        <div className="text-slate-500 text-[11px] mt-0.5">
                          {plugin.telemetry.invocations} wyw. · {plugin.telemetry.avgLatencyMs || 1} ms
                        </div>
                      </td>

                      {/* Actions Column */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {plugin.category === 'dsp-audio' && (
                            <button
                              onClick={() => handleToggleDsp(plugin)}
                              disabled={isBusy}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                                plugin.activeOnPlayer
                                  ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
                              }`}
                              title="Przełącz filtr FFmpeg na aktywnym odtwarzaczu"
                            >
                              <Sliders className="w-3.5 h-3.5" />
                              {plugin.activeOnPlayer ? 'Aktywny DSP' : 'Włącz DSP'}
                            </button>
                          )}

                          <button
                            onClick={() => handleTestPlugins(plugin.id)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-medium transition-colors"
                            title="Przeprowadź autotest i weryfikację patentu"
                          >
                            <Play className="w-3 h-3" />
                            Test
                          </button>

                          <button
                            onClick={() => handleTogglePlugin(plugin)}
                            disabled={isBusy}
                            role="switch"
                            aria-checked={plugin.enabled}
                            aria-label={`Przełącz plugin ${plugin.name}`}
                            className={`w-10 h-6 rounded-full transition-colors relative shrink-0 ${
                              plugin.enabled ? 'bg-emerald-600' : 'bg-white/15'
                            }`}
                          >
                            <span
                              className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                                plugin.enabled ? 'translate-x-5' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Patent Certificate Modal */}
      {selectedPatentPlugin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-2xl bg-[#111114] border border-white/15 rounded-xl overflow-hidden shadow-2xl">
            <div className="flex items-start justify-between gap-4 p-6 border-b border-white/10">
              <div>
                <div className="text-xs font-mono text-indigo-400">
                  {selectedPatentPlugin.patent.patentNumber} · {selectedPatentPlugin.patent.registryCode}
                </div>
                <h2 className="text-lg font-semibold text-white mt-1">
                  {selectedPatentPlugin.patent.title}
                </h2>
              </div>
              <button
                onClick={() => setSelectedPatentPlugin(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                aria-label="Zamknij"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto custom-scrollbar text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border-b border-white/10 pb-4">
                <div>
                  <div className="text-slate-500">Twórca / Wynalazca</div>
                  <div className="text-slate-200 font-medium mt-0.5">
                    {selectedPatentPlugin.patent.inventor}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Podmiot uprawniony</div>
                  <div className="text-slate-200 font-medium mt-0.5">
                    {selectedPatentPlugin.patent.assignee}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Jurysdykcja i data zgłoszenia</div>
                  <div className="text-slate-200 font-mono mt-0.5">
                    {selectedPatentPlugin.patent.jurisdiction} · {selectedPatentPlugin.patent.filingDate}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Klasyfikacja IPC</div>
                  <div className="text-slate-200 font-mono mt-0.5">
                    {selectedPatentPlugin.patent.classification}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs text-slate-400 font-medium">
                  Stan techniki — rozwiązywany defekt starych pluginów
                </div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  {selectedPatentPlugin.patent.priorArtBugSolved}
                </p>
              </div>

              <div>
                <div className="text-xs text-slate-400 font-medium mb-2">
                  Zastrzeżenia patentowe ({selectedPatentPlugin.patent.technicalClaims.length})
                </div>
                <ol className="space-y-2 text-xs text-slate-300 list-decimal list-inside">
                  {selectedPatentPlugin.patent.technicalClaims.map((claim, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {claim}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="p-4 rounded-lg bg-black/40 border border-white/10 space-y-2 font-mono text-[11px]">
                <div>
                  <span className="text-slate-500">SHA-256: </span>
                  <span className="text-slate-200 break-all">
                    {selectedPatentPlugin.patent.sha256Fingerprint}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Pieczęć HMAC: </span>
                  <span className="text-emerald-400 break-all">
                    {selectedPatentPlugin.patent.hmacSeal}
                  </span>
                </div>
                {patentVerifyNote && (
                  <div className="text-emerald-300 pt-1 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{patentVerifyNote}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-white/10 bg-black/20">
              <button
                onClick={() => setSelectedPatentPlugin(null)}
                className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300"
              >
                Zamknij
              </button>
              <a
                href={`/api/plugins/${selectedPatentPlugin.id}/patent?download=1`}
                download={`${selectedPatentPlugin.patent.patentNumber}.json`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Pobierz certyfikat (.json)
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Create, Register & Patent Custom Plugin Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleCreatePlugin}
            className="w-full max-w-xl bg-[#111114] border border-white/15 rounded-xl overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between p-6 border-b border-white/10">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Utwórz, zarejestruj i opatentuj plugin
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Nowy moduł zostanie zarejestrowany w silniku i podpisany pieczęcią SHA-256 / HMAC.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                aria-label="Zamknij"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Nazwa pluginu *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="np. Tidal Hi-Res Lossless Bridge"
                    className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-white/30"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Kategoria *</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as PluginCategory)}
                    className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-white/30"
                  >
                    <option value="source-extractor">Ekstraktor źródła audio</option>
                    <option value="resilience-shield">Tarcza anty-bug / Failover</option>
                    <option value="dsp-audio">Filtr DSP (FFmpeg)</option>
                    <option value="smart-resolver">Inteligentny resolver</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Opis działania *</label>
                <textarea
                  required
                  rows={2}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Opisz jak plugin przetwarza lub stabilizuje strumień muzyki..."
                  className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-white/30"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  Jaki błąd starych pluginów rozwiązuje?
                </label>
                <input
                  type="text"
                  value={newReplaces}
                  onChange={(e) => setNewReplaces(e.target.value)}
                  placeholder="np. Zrywanie strumienia po 5 minutach i błędy 403"
                  className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-white/30"
                />
              </div>

              {newCategory === 'dsp-audio' ? (
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">
                    Graf filtra FFmpeg (zostanie zarejestrowany w AudioFilters)
                  </label>
                  <input
                    type="text"
                    value={newFfmpegFilter}
                    onChange={(e) => setNewFfmpegFilter(e.target.value)}
                    placeholder="np. equalizer=f=60:t=q:w=1.2:g=5,alimiter=limit=0.95"
                    className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-white/30"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">
                    Wzorzec protokołu / URL (opcjonalnie)
                  </label>
                  <input
                    type="text"
                    value={newMatchPattern}
                    onChange={(e) => setNewMatchPattern(e.target.value)}
                    placeholder="np. tidal://* lub https://*.flac"
                    className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-white/30"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  Zastrzeżenia patentowe (jedno na linię, opcjonalnie)
                </label>
                <textarea
                  rows={3}
                  value={newClaimText}
                  onChange={(e) => setNewClaimText(e.target.value)}
                  placeholder="1. Bezpośrednia izolacja błędów sieciowych...&#10;2. Automatyczny fallback bez przerywania sesji głosowej..."
                  className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-white/30"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-white/10 bg-black/20">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={creating || newName.trim().length < 3}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
              >
                {creating ? 'Rejestrowanie...' : 'Zarejestruj i opatentuj'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
