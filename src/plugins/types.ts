export type PluginCategory =
  | 'source-extractor'
  | 'resilience-shield'
  | 'dsp-audio'
  | 'smart-resolver';

export type PluginHealthStatus = 'healthy' | 'degraded' | 'quarantined' | 'disabled';

export interface PatentCertificate {
  patentNumber: string;
  registryCode: string;
  title: string;
  inventor: string;
  assignee: string;
  jurisdiction: string;
  filingDate: string;
  classification: string; // IPC audio/software class e.g. G10L 19/00, H04L 65/60
  priorArtBugSolved: string;
  technicalClaims: string[];
  sha256Fingerprint: string;
  hmacSeal: string;
  verified: boolean;
  verifiedAt: number;
}

export interface PluginTelemetry {
  invocations: number;
  successes: number;
  failures: number;
  consecutiveFailures: number;
  avgLatencyMs: number;
  lastInvokedAt: number | null;
  lastError: string | null;
  lastSelfTestAt: number | null;
  lastSelfTestPassed: boolean | null;
  lastSelfTestNotes: string | null;
}

export interface MusicPluginDefinition {
  id: string;
  codeName: string;
  name: string;
  version: string;
  category: PluginCategory;
  description: string;
  replacesBuggyLegacy: string;
  protocols?: string[];
  matchPattern?: string;
  ffmpegFilter?: string;
  filterKey?: string;
  defaultPriority: number;
  builtIn: boolean;
  classification: string;
  technicalClaims: string[];
  selfTestSampleQuery?: string;
}

export interface MusicPluginSnapshot extends MusicPluginDefinition {
  enabled: boolean;
  priority: number;
  registeredInEngine: boolean;
  activeOnPlayer?: boolean;
  health: PluginHealthStatus;
  telemetry: PluginTelemetry;
  patent: PatentCertificate;
}

export interface PluginPipelineResult {
  originalQuery: string;
  sanitizedQuery: string;
  appliedPlugins: string[];
  cacheHit: boolean;
  cachedTracks?: any[];
  blockedReason?: string;
  preferredExtractorId?: string;
  metadataHints: Record<string, string>;
}

export interface PluginSuiteSummary {
  totalPlugins: number;
  activePlugins: number;
  registeredInPlayer: number;
  patentedAndVerified: number;
  healthyCount: number;
  quarantinedLegacyCount: number;
  avgLatencyMs: number;
  activeDspFilters: string[];
  byCategory: Record<PluginCategory, number>;
  lastRecalibratedAt: number | null;
}
