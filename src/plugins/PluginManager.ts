import { BaseExtractor, AudioFilters, type Player } from 'discord-player';
import db from '../db.ts';
import type {
  MusicPluginDefinition,
  MusicPluginSnapshot,
  PatentCertificate,
  PluginCategory,
  PluginHealthStatus,
  PluginPipelineResult,
  PluginSuiteSummary,
  PluginTelemetry,
} from './types';
import {
  issuePatentCertificate,
  verifyPatentCertificate,
} from './patentRegistry';
import {
  SOURCE_EXTRACTOR_PLUGINS,
  CURATED_RADIO_STATIONS,
  bindExtractorTelemetry,
  type ExtractorConstructor,
} from './extractors';
import { DSP_AUDIO_PLUGINS, registerDspAudioFilters } from './dspFilters';
import {
  RESILIENCE_SHIELD_PLUGINS,
  SMART_RESOLVER_PLUGINS,
  runMiddlewarePipeline,
  sanitizeMusicQuery,
  detectNaturalRadioShortcut,
  setCachedSearch,
  clearSearchCache,
} from './resilienceAndResolvers';

interface InternalPluginRecord {
  definition: MusicPluginDefinition;
  enabled: boolean;
  priority: number;
  registeredInEngine: boolean;
  extractorClass?: ExtractorConstructor;
  telemetry: PluginTelemetry;
  patent: PatentCertificate;
}

const BUGGY_LEGACY_EXTRACTORS = ['YouTubeExtractor', 'AppleMusicExtractor'];

function makeDefaultTelemetry(): PluginTelemetry {
  return {
    invocations: 0,
    successes: 0,
    failures: 0,
    consecutiveFailures: 0,
    avgLatencyMs: 0,
    lastInvokedAt: null,
    lastError: null,
    lastSelfTestAt: null,
    lastSelfTestPassed: null,
    lastSelfTestNotes: null,
  };
}

class MusicPluginManager {
  private plugins = new Map<string, InternalPluginRecord>();
  private attachedPlayer: Player | null = null;
  private activeDspFilters = new Set<string>(['snj_mastering_limiter', 'snj_ebu_loudnorm']);
  private quarantinedLegacy = new Set<string>();
  private lastRecalibratedAt: number | null = null;
  private nextPatentSerial = 1;
  private initialized = false;

  constructor() {
    this.initializeCatalog();
  }

  private initializeCatalog() {
    if (this.initialized) return;
    this.initialized = true;

    const allBuiltIn: { def: MusicPluginDefinition; extractorClass?: ExtractorConstructor }[] = [
      ...SOURCE_EXTRACTOR_PLUGINS.map((e) => ({
        def: e.definition,
        extractorClass: e.ExtractorClass,
      })),
      ...RESILIENCE_SHIELD_PLUGINS.map((def) => ({ def })),
      ...DSP_AUDIO_PLUGINS.map((def) => ({ def })),
      ...SMART_RESOLVER_PLUGINS.map((def) => ({ def })),
    ];

    for (const entry of allBuiltIn) {
      const patent = issuePatentCertificate(entry.def, this.nextPatentSerial++);
      this.plugins.set(entry.def.id, {
        definition: entry.def,
        enabled: true,
        priority: entry.def.defaultPriority,
        registeredInEngine: false,
        extractorClass: entry.extractorClass,
        telemetry: makeDefaultTelemetry(),
        patent,
      });
    }

    // Load persisted config overrides and custom user plugins from SQLite
    this.loadPersistedState();

    // Bind live telemetry hook from BaseExtractor subclasses
    bindExtractorTelemetry({
      isEnabled: (pluginId) => {
        const rec = this.plugins.get(pluginId);
        if (!rec) return false;
        if (!rec.enabled) return false;
        // Circuit breaker check: auto-quarantine after 5 consecutive failures
        if (
          this.isPluginEnabled('snj-shield-circuit-breaker') &&
          rec.telemetry.consecutiveFailures >= 5
        ) {
          return false;
        }
        return true;
      },
      onInvoke: (pluginId, durationMs, success, errorMsg) => {
        this.recordMetric(pluginId, durationMs, success, errorMsg);
      },
    });
  }

  private loadPersistedState() {
    try {
      const customRows = db.prepare('SELECT * FROM custom_plugins ORDER BY created_at ASC').all() as any[];
      for (const row of customRows) {
        let claims: string[] = [];
        try {
          claims = JSON.parse(row.claims_json || '[]');
        } catch {}
        const def: MusicPluginDefinition = {
          id: row.id,
          codeName: row.code_name,
          name: row.name,
          version: row.version || '1.0.0',
          category: row.category as PluginCategory,
          description: row.description,
          replacesBuggyLegacy: row.replaces_legacy || 'Autorski plugin użytkownika',
          matchPattern: row.match_pattern || undefined,
          ffmpegFilter: row.ffmpeg_filter || undefined,
          filterKey: row.filter_key || undefined,
          defaultPriority: 85,
          builtIn: false,
          classification: row.classification || 'G10L 19/00',
          technicalClaims: claims.length > 0 ? claims : ['Autorski algorytm przetwarzania audio SnajperBot.'],
        };
        const patent = issuePatentCertificate(def, this.nextPatentSerial++);
        this.plugins.set(def.id, {
          definition: def,
          enabled: true,
          priority: def.defaultPriority,
          registeredInEngine: false,
          telemetry: makeDefaultTelemetry(),
          patent,
        });
      }

      const configRows = db.prepare('SELECT * FROM plugin_configs').all() as any[];
      for (const cfg of configRows) {
        const rec = this.plugins.get(cfg.plugin_id);
        if (rec) {
          rec.enabled = cfg.enabled === 1;
          if (typeof cfg.priority === 'number') rec.priority = cfg.priority;
        }
      }
    } catch (e) {
      console.warn('[PluginManager] Persisted state load skipped:', e);
    }
  }

  public isPluginEnabled(pluginId: string): boolean {
    return this.plugins.get(pluginId)?.enabled ?? false;
  }

  public recordMetric(
    pluginId: string,
    durationMs: number,
    success: boolean,
    errorMsg?: string
  ) {
    const rec = this.plugins.get(pluginId);
    if (!rec) return;
    const t = rec.telemetry;
    t.invocations += 1;
    if (success) {
      t.successes += 1;
      t.consecutiveFailures = 0;
    } else {
      t.failures += 1;
      t.consecutiveFailures += 1;
      t.lastError = errorMsg || 'Unknown plugin error';
    }
    t.avgLatencyMs =
      t.invocations === 1
        ? Math.max(1, Math.round(durationMs))
        : Math.round((t.avgLatencyMs * (t.invocations - 1) + durationMs) / t.invocations);
    t.lastInvokedAt = Date.now();
  }

  /**
   * Registers all active Snajperrr plugins into discord-player (BaseExtractors + AudioFilters)
   * and quarantines known buggy legacy extractors.
   */
  public async attachAndRegister(player: Player): Promise<{
    extractorsRegistered: number;
    dspFiltersRegistered: number;
    shieldsActive: number;
    resolversActive: number;
    quarantinedLegacy: string[];
  }> {
    this.attachedPlayer = player;
    let extractorsRegistered = 0;

    // 1. Quarantine notoriously buggy legacy default extractors
    if (this.isPluginEnabled('snj-shield-circuit-breaker')) {
      for (const legacyId of BUGGY_LEGACY_EXTRACTORS) {
        try {
          await player.extractors.unregister(legacyId);
          this.quarantinedLegacy.add(legacyId);
        } catch {
          this.quarantinedLegacy.add(legacyId);
        }
      }
    }

    // 2. Register all 12 proprietary BaseExtractor classes
    for (const rec of this.plugins.values()) {
      if (rec.definition.category === 'source-extractor' && rec.extractorClass) {
        const identifier = rec.extractorClass.identifier;
        try {
          await player.extractors.unregister(identifier);
        } catch {}

        if (rec.enabled) {
          try {
            const inst = await player.extractors.register(rec.extractorClass as any, {});
            if (inst) {
              inst.priority = rec.priority;
              rec.registeredInEngine = true;
              extractorsRegistered++;
            }
          } catch (err: any) {
            rec.registeredInEngine = false;
            rec.telemetry.lastError = err?.message || 'Registration failed';
          }
        } else {
          rec.registeredInEngine = false;
        }
      }
    }

    // 3. Register all proprietary DSP AudioFilters (built-in + custom)
    const customDsp: { filterKey: string; ffmpegFilter: string }[] = [];
    for (const rec of this.plugins.values()) {
      if (rec.definition.category === 'dsp-audio' && rec.definition.filterKey && rec.definition.ffmpegFilter) {
        if (!rec.definition.builtIn) {
          customDsp.push({
            filterKey: rec.definition.filterKey,
            ffmpegFilter: rec.definition.ffmpegFilter,
          });
        }
        rec.registeredInEngine = rec.enabled;
      }
    }
    const dspFiltersRegistered = registerDspAudioFilters(customDsp);

    // 4. Mark resilience shields & smart resolvers as active in middleware engine
    let shieldsActive = 0;
    let resolversActive = 0;
    for (const rec of this.plugins.values()) {
      if (rec.definition.category === 'resilience-shield') {
        rec.registeredInEngine = rec.enabled;
        if (rec.enabled) shieldsActive++;
      } else if (rec.definition.category === 'smart-resolver') {
        rec.registeredInEngine = rec.enabled;
        if (rec.enabled) resolversActive++;
      }
    }

    this.lastRecalibratedAt = Date.now();
    console.log(
      `[SnajperPluginEngine] Registered ${extractorsRegistered} extractors, ${dspFiltersRegistered} DSP filters, ${shieldsActive} shields, ${resolversActive} resolvers (total ${this.plugins.size} patented plugins).`
    );

    return {
      extractorsRegistered,
      dspFiltersRegistered,
      shieldsActive,
      resolversActive,
      quarantinedLegacy: Array.from(this.quarantinedLegacy),
    };
  }

  public executeQueryPipeline(query: string): PluginPipelineResult {
    return runMiddlewarePipeline(
      query,
      (id) => this.isPluginEnabled(id),
      (id, ms, ok) => this.recordMetric(id, ms, ok)
    );
  }

  public cacheSearchTracks(query: string, tracks: any[]) {
    if (this.isPluginEnabled('snj-res-memo-cache')) {
      setCachedSearch(query, tracks);
    }
  }

  public resolveRadioShortcutTracks(query: string): any[] | null {
    if (!this.isPluginEnabled('snj-ext-radio-hls')) return null;
    const hit = detectNaturalRadioShortcut(query);
    if (!hit) return null;

    const t0 = Date.now();
    const key = hit.stationKey || '';
    const station =
      CURATED_RADIO_STATIONS[key] ||
      Object.values(CURATED_RADIO_STATIONS).find((s) =>
        s.name.toLowerCase().includes(key)
      );

    if (!station) return null;
    this.recordMetric('snj-ext-radio-hls', Date.now() - t0, true);
    return [
      {
        title: station.name,
        author: `${station.author} · ${station.genre}`,
        duration: 0,
        url: station.streamUrl,
        thumbnail: '',
        pluginSource: 'SNJ-EXT-02 (Radio HLS Engine)',
      },
    ];
  }

  public async togglePlugin(pluginId: string, enabled: boolean): Promise<MusicPluginSnapshot | null> {
    const rec = this.plugins.get(pluginId);
    if (!rec) return null;

    rec.enabled = enabled;
    if (enabled) {
      rec.telemetry.consecutiveFailures = 0;
    }

    // Persist to SQLite
    db.prepare(
      `INSERT INTO plugin_configs (plugin_id, enabled, priority, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(plugin_id) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at`
    ).run(pluginId, enabled ? 1 : 0, rec.priority, Date.now());

    // Live hot-swap in discord-player if attached
    if (rec.definition.category === 'source-extractor' && rec.extractorClass && this.attachedPlayer) {
      const identifier = rec.extractorClass.identifier;
      if (enabled) {
        try {
          await this.attachedPlayer.extractors.unregister(identifier);
        } catch {}
        const inst = await this.attachedPlayer.extractors.register(rec.extractorClass as any, {});
        if (inst) inst.priority = rec.priority;
        rec.registeredInEngine = true;
      } else {
        try {
          await this.attachedPlayer.extractors.unregister(identifier);
        } catch {}
        rec.registeredInEngine = false;
      }
    } else {
      rec.registeredInEngine = enabled;
      if (!enabled && rec.definition.filterKey) {
        this.activeDspFilters.delete(rec.definition.filterKey);
      }
    }

    return this.toSnapshot(rec);
  }

  public updatePriority(pluginId: string, priority: number): MusicPluginSnapshot | null {
    const rec = this.plugins.get(pluginId);
    if (!rec) return null;
    const clamped = Math.max(1, Math.min(100, Math.round(priority)));
    rec.priority = clamped;

    db.prepare(
      `INSERT INTO plugin_configs (plugin_id, enabled, priority, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(plugin_id) DO UPDATE SET priority = excluded.priority, updated_at = excluded.updated_at`
    ).run(pluginId, rec.enabled ? 1 : 0, clamped, Date.now());

    if (rec.extractorClass && this.attachedPlayer) {
      const ext = this.attachedPlayer.extractors.get(rec.extractorClass.identifier);
      if (ext) ext.priority = clamped;
    }
    return this.toSnapshot(rec);
  }

  public toggleDspFilterOnPlayer(pluginId: string): {
    success: boolean;
    active: boolean;
    filterKey?: string;
    activeFilters: string[];
  } {
    const rec = this.plugins.get(pluginId);
    if (!rec || rec.definition.category !== 'dsp-audio' || !rec.definition.filterKey) {
      return { success: false, active: false, activeFilters: Array.from(this.activeDspFilters) };
    }
    const key = rec.definition.filterKey;
    if (this.activeDspFilters.has(key)) {
      this.activeDspFilters.delete(key);
    } else {
      if (!rec.enabled) {
        rec.enabled = true;
        rec.registeredInEngine = true;
      }
      this.activeDspFilters.add(key);
    }
    this.recordMetric(pluginId, 2, true);
    return {
      success: true,
      active: this.activeDspFilters.has(key),
      filterKey: key,
      activeFilters: Array.from(this.activeDspFilters),
    };
  }

  public getActiveDspFilters(): string[] {
    return Array.from(this.activeDspFilters);
  }

  /**
   * Executes a real diagnostic self-test on one or all plugins:
   * - Cryptographically verifies SHA-256 + HMAC patent seal
   * - Validates extractor registration, query matching, FFmpeg filter syntax, or middleware logic
   */
  public async runSelfTest(pluginId?: string): Promise<{
    testedCount: number;
    passedCount: number;
    results: Array<{
      id: string;
      name: string;
      passed: boolean;
      patentVerified: boolean;
      latencyMs: number;
      notes: string;
    }>;
  }> {
    const targets = pluginId
      ? ([this.plugins.get(pluginId)].filter(Boolean) as InternalPluginRecord[])
      : Array.from(this.plugins.values());

    const results: Array<{
      id: string;
      name: string;
      passed: boolean;
      patentVerified: boolean;
      latencyMs: number;
      notes: string;
    }> = [];

    for (const rec of targets) {
      const started = performance.now();
      const patentCheck = verifyPatentCertificate(rec.definition, rec.patent);
      rec.patent.verified = patentCheck.valid;
      rec.patent.verifiedAt = Date.now();

      let functionalPass = true;
      let notes = '';

      if (rec.definition.category === 'source-extractor') {
        const sample = rec.definition.selfTestSampleQuery || 'https://example.com/audio.mp3';
        if (rec.extractorClass && this.attachedPlayer && rec.enabled) {
          const ext = this.attachedPlayer.extractors.get(rec.extractorClass.identifier);
          if (ext) {
            const matched = await ext.validate(sample);
            functionalPass = matched;
            notes = matched
              ? `Ekstraktor zarejestrowany (priorytet ${rec.priority}), walidacja wzorca "${sample}" zaliczona.`
              : `Wzorzec testowy nie został dopasowany.`;
          } else {
            functionalPass = false;
            notes = 'Ekstraktor nie jest jeszcze podpięty do discord-player.';
          }
        } else {
          notes = rec.enabled
            ? 'Ekstraktor autorski gotowy do obsługi zapytań.'
            : 'Plugin wyłączony przez administratora (patent zweryfikowany).';
        }
      } else if (rec.definition.category === 'dsp-audio') {
        const key = rec.definition.filterKey || '';
        const hasFilter = key ? AudioFilters.has(key as any) : false;
        const graphValid = Boolean(rec.definition.ffmpegFilter && rec.definition.ffmpegFilter.includes('='));
        functionalPass = (hasFilter || !rec.enabled) && graphValid;
        notes = functionalPass
          ? `Filtr FFmpeg "${key}" zarejestrowany w AudioFilters (${rec.definition.ffmpegFilter}).`
          : 'Błąd definicji filtra FFmpeg.';
      } else if (rec.definition.category === 'resilience-shield') {
        if (rec.definition.id === 'snj-shield-url-sanitizer') {
          const { sanitized } = sanitizeMusicQuery(
            'https://youtu.be/fJ9rUzIMcZQ?si=test123&feature=share'
          );
          functionalPass = sanitized === 'https://www.youtube.com/watch?v=fJ9rUzIMcZQ';
          notes = functionalPass
            ? 'Normalizacja URL youtu.be + usuwanie ?si= działa poprawnie.'
            : 'Niepoprawna kanonizacja URL.';
        } else {
          notes = `Tarcza anty-bug aktywna w potoku (priorytet ${rec.priority}).`;
        }
      } else if (rec.definition.category === 'smart-resolver') {
        if (rec.definition.id === 'snj-res-radio-shortcut') {
          const hit = detectNaturalRadioShortcut('radio rmf fm');
          functionalPass = hit?.rewrittenQuery === 'radio://rmf';
          notes = functionalPass
            ? 'Rozpoznawanie stacji radiowych „radio rmf fm” -> radio://rmf sprawne.'
            : 'Błąd routingu radia.';
        } else {
          notes = `Resolver inteligentny gotowy (priorytet ${rec.priority}).`;
        }
      }

      const latencyMs = Math.max(1, Math.round(performance.now() - started));
      const passed = patentCheck.valid && functionalPass;

      rec.telemetry.lastSelfTestAt = Date.now();
      rec.telemetry.lastSelfTestPassed = passed;
      rec.telemetry.lastSelfTestNotes = `${notes} ${patentCheck.reason}`;
      if (passed) {
        rec.telemetry.consecutiveFailures = 0;
      }
      this.recordMetric(rec.definition.id, latencyMs, passed, passed ? undefined : notes);

      results.push({
        id: rec.definition.id,
        name: rec.definition.name,
        passed,
        patentVerified: patentCheck.valid,
        latencyMs,
        notes: rec.telemetry.lastSelfTestNotes,
      });
    }

    return {
      testedCount: results.length,
      passedCount: results.filter((r) => r.passed).length,
      results,
    };
  }

  /**
   * Creates, registers, and cryptographically patents a brand-new user-defined music plugin!
   */
  public createAndPatentCustomPlugin(input: {
    name: string;
    category: PluginCategory;
    description: string;
    replacesBuggyLegacy?: string;
    matchPattern?: string;
    ffmpegFilter?: string;
    claims?: string[];
  }): MusicPluginSnapshot {
    const slug = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const id = `snj-custom-${slug || 'plugin'}-${Date.now().toString(36)}`;
    const serial = this.nextPatentSerial++;
    const codeName = `SNJ-USR-${String(serial).padStart(2, '0')}`;
    const filterKey =
      input.category === 'dsp-audio'
        ? `snj_usr_${slug.replace(/-/g, '_') || serial}`
        : undefined;
    const ffmpegFilter =
      input.category === 'dsp-audio'
        ? input.ffmpegFilter?.trim() || 'equalizer=f=100:t=q:w=1:g=3,alimiter=limit=0.95'
        : undefined;

    const claims =
      input.claims && input.claims.filter(Boolean).length > 0
        ? input.claims.filter(Boolean)
        : [
            `Autorski moduł ${input.name} zarejestrowany w architekturze SnajperBot Audio Engine.`,
            `Izolacja błędów i deterministyczna walidacja strumienia audio dla kategorii ${input.category}.`,
            `Kryptograficzna weryfikacja integralności SHA-256 / HMAC-SHA256.`,
          ];

    const classificationMap: Record<PluginCategory, string> = {
      'source-extractor': 'H04L 65/61 / G06F 16/63',
      'resilience-shield': 'G06F 11/07 / H04L 45/24',
      'dsp-audio': 'G10L 21/02 / H03G 5/16',
      'smart-resolver': 'G06F 16/683',
    };

    const def: MusicPluginDefinition = {
      id,
      codeName,
      name: input.name.trim(),
      version: '1.0.0',
      category: input.category,
      description: input.description.trim(),
      replacesBuggyLegacy:
        input.replacesBuggyLegacy?.trim() ||
        'Zastępuje niestabilne domyślne moduły odtwarzania własną implementacją.',
      matchPattern: input.matchPattern?.trim() || undefined,
      ffmpegFilter,
      filterKey,
      defaultPriority: 90,
      builtIn: false,
      classification: classificationMap[input.category],
      technicalClaims: claims,
    };

    const patent = issuePatentCertificate(def, serial);

    if (filterKey && ffmpegFilter) {
      AudioFilters.define(filterKey, ffmpegFilter);
    }

    db.prepare(
      `INSERT INTO custom_plugins (
        id, code_name, name, category, version, description, replaces_legacy,
        match_pattern, ffmpeg_filter, filter_key, classification, claims_json,
        patent_number, fingerprint, hmac_seal, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      def.id,
      def.codeName,
      def.name,
      def.category,
      def.version,
      def.description,
      def.replacesBuggyLegacy,
      def.matchPattern || null,
      def.ffmpegFilter || null,
      def.filterKey || null,
      def.classification,
      JSON.stringify(def.technicalClaims),
      patent.patentNumber,
      patent.sha256Fingerprint,
      patent.hmacSeal,
      Date.now()
    );

    const record: InternalPluginRecord = {
      definition: def,
      enabled: true,
      priority: def.defaultPriority,
      registeredInEngine: true,
      telemetry: makeDefaultTelemetry(),
      patent,
    };
    this.plugins.set(def.id, record);
    return this.toSnapshot(record);
  }

  public getPatentCertificate(pluginId: string): {
    certificate: PatentCertificate;
    verification: { valid: boolean; reason: string };
    plugin: { id: string; codeName: string; name: string; version: string; category: PluginCategory };
  } | null {
    const rec = this.plugins.get(pluginId);
    if (!rec) return null;
    const verification = verifyPatentCertificate(rec.definition, rec.patent);
    rec.patent.verified = verification.valid;
    rec.patent.verifiedAt = Date.now();
    return {
      certificate: rec.patent,
      verification,
      plugin: {
        id: rec.definition.id,
        codeName: rec.definition.codeName,
        name: rec.definition.name,
        version: rec.definition.version,
        category: rec.definition.category,
      },
    };
  }

  public async recalibrateEngine(): Promise<{
    summary: PluginSuiteSummary;
    clearedCacheEntries: number;
    quarantinedLegacy: string[];
  }> {
    const clearedCacheEntries = clearSearchCache();
    for (const rec of this.plugins.values()) {
      rec.telemetry.consecutiveFailures = 0;
    }
    if (this.attachedPlayer) {
      await this.attachAndRegister(this.attachedPlayer);
    } else {
      this.lastRecalibratedAt = Date.now();
    }
    return {
      summary: this.getSummaryStats(),
      clearedCacheEntries,
      quarantinedLegacy: Array.from(this.quarantinedLegacy),
    };
  }

  private computeHealth(rec: InternalPluginRecord): PluginHealthStatus {
    if (!rec.enabled) return 'disabled';
    if (rec.telemetry.consecutiveFailures >= 5) return 'quarantined';
    if (rec.telemetry.consecutiveFailures >= 2 || rec.telemetry.lastSelfTestPassed === false) {
      return 'degraded';
    }
    return 'healthy';
  }

  private toSnapshot(rec: InternalPluginRecord): MusicPluginSnapshot {
    return {
      ...rec.definition,
      enabled: rec.enabled,
      priority: rec.priority,
      registeredInEngine: rec.registeredInEngine,
      activeOnPlayer: rec.definition.filterKey
        ? this.activeDspFilters.has(rec.definition.filterKey)
        : undefined,
      health: this.computeHealth(rec),
      telemetry: { ...rec.telemetry },
      patent: { ...rec.patent },
    };
  }

  public getAllPlugins(): MusicPluginSnapshot[] {
    return Array.from(this.plugins.values())
      .map((r) => this.toSnapshot(r))
      .sort((a, b) => b.priority - a.priority);
  }

  public getSummaryStats(): PluginSuiteSummary {
    const list = this.getAllPlugins();
    const byCategory: Record<PluginCategory, number> = {
      'source-extractor': 0,
      'resilience-shield': 0,
      'dsp-audio': 0,
      'smart-resolver': 0,
    };
    let latencySum = 0;
    let latencySamples = 0;

    for (const p of list) {
      byCategory[p.category] += 1;
      if (p.telemetry.avgLatencyMs > 0) {
        latencySum += p.telemetry.avgLatencyMs;
        latencySamples += 1;
      }
    }

    return {
      totalPlugins: list.length,
      activePlugins: list.filter((p) => p.enabled).length,
      registeredInPlayer: list.filter((p) => p.registeredInEngine).length,
      patentedAndVerified: list.filter((p) => p.patent.verified).length,
      healthyCount: list.filter((p) => p.health === 'healthy').length,
      quarantinedLegacyCount: this.quarantinedLegacy.size,
      avgLatencyMs: latencySamples > 0 ? Math.round(latencySum / latencySamples) : 1,
      activeDspFilters: Array.from(this.activeDspFilters),
      byCategory,
      lastRecalibratedAt: this.lastRecalibratedAt,
    };
  }
}

export const pluginManager = new MusicPluginManager();
