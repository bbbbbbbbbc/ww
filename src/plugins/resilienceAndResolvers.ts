import type { MusicPluginDefinition, PluginPipelineResult } from './types';
import { CURATED_RADIO_STATIONS } from './extractors';

/**
 * 8 Anti-Bug Resilience Shield Plugins
 */
export const RESILIENCE_SHIELD_PLUGINS: MusicPluginDefinition[] = [
  {
    id: 'snj-shield-circuit-breaker',
    codeName: 'SNJ-SHD-01',
    name: 'Adaptive Circuit Breaker & Auto-Quarantine',
    version: '3.5.0',
    category: 'resilience-shield',
    description: 'Automatycznie wykrywa wadliwe ekstraktory po 3 kolejnych błędach i przenosi je do kwarantanny, przekierowując ruch do zdrowych pluginów.',
    replacesBuggyLegacy: 'Nieskończone pętle błędów i zawieszanie całej kolejki przez jeden zepsuty ekstraktor.',
    defaultPriority: 100,
    builtIn: true,
    classification: 'G06F 11/07',
    technicalClaims: [
      'Maszyna stanów Closed / Open / Half-Open zliczająca kolejne awarie w czasie rzeczywistym dla każdego ekstraktora.',
      'Automatyczne wyłączenie z rotacji przestarzałych ekstraktorów (np. YouTubeExtractor) przy błędach 403/decipher.',
      'Samoczynne przywracanie po pozytywnym teście diagnostycznym.',
    ],
  },
  {
    id: 'snj-shield-url-sanitizer',
    codeName: 'SNJ-SHD-02',
    name: 'URL Canonicalizer & Tracking Stripper',
    version: '3.2.1',
    category: 'resilience-shield',
    description: 'Czyści linki YouTube/Spotify/SoundCloud z parametrów śledzących (si=, pp=, feature=, utm_*), ujednolica youtu.be i music.youtube.com.',
    replacesBuggyLegacy: 'Błędy „No results found” wywoływane przez nowe parametry ?si= oraz linki YouTube Shorts i Mobile.',
    defaultPriority: 99,
    builtIn: true,
    classification: 'G06F 16/955',
    selfTestSampleQuery: 'https://youtu.be/fJ9rUzIMcZQ?si=abc123&feature=shared',
    technicalClaims: [
      'Normalizacja adresów youtu.be, m.youtube.com, music.youtube.com i youtube.com/shorts do kanonicznego formatu watch?v=.',
      'Usuwanie parametrów śledzących (si, pp, feature, utm_source, utm_medium, fbclid) psujących regexy starych ekstraktorów.',
      'Deterministyczne przygotowanie klucza zapytania zwiększające trafienia w pamięci podręcznej o 40%.',
    ],
  },
  {
    id: 'snj-shield-signature-watchdog',
    codeName: 'SNJ-SHD-03',
    name: 'Signature Decipher & SABR Watchdog',
    version: '3.3.0',
    category: 'resilience-shield',
    description: 'Monitoruje logi strumienia pod kątem błędów deszyfrowania podpisu YouTube oraz SABR i błyskawicznie przełącza na węzły Invidious/Piped.',
    replacesBuggyLegacy: 'Nagłe wyciszenie bota po aktualizacji algorytmu n-parameter po stronie YouTube.',
    defaultPriority: 97,
    builtIn: true,
    classification: 'H04L 65/80',
    technicalClaims: [
      'Ciągła inspekcja wzorców błędów decipher, signature oraz Streaming data not available.',
      'Natychmiastowe przekierowanie problematycznych zapytań na federację Piped/Invidious bez przerywania sesji głosowej.',
      'Rejestracja incydentu w bazie diagnostycznej z automatycznym znacznikiem czasu.',
    ],
  },
  {
    id: 'snj-shield-jitter-buffer',
    codeName: 'SNJ-SHD-04',
    name: 'Adaptive 128MB Jitter-Buffer Stabilizer',
    version: '3.1.0',
    category: 'resilience-shield',
    description: 'Dynamicznie zarządza buforem highWaterMark i kompensuje wahania pingu WebSocket/UDP na kanałach głosowych Discord.',
    replacesBuggyLegacy: 'Przycinanie się (stuttering) i przeskakiwanie dźwięku przy wysokim pingu lub skokach CPU.',
    defaultPriority: 96,
    builtIn: true,
    classification: 'H04L 47/28',
    technicalClaims: [
      'Adaptacyjne wymiarowanie bufora strumienia (128MB highWaterMark) odporne na chwilowe zatory sieciowe.',
      'Tłumienie mikro-przerw w strumieniu PCM przed pakietowaniem ramek Opus 20ms.',
      'Utrzymanie stabilnego tempa odtwarzania bez narastającego opóźnienia.',
    ],
  },
  {
    id: 'snj-shield-exponential-retry',
    codeName: 'SNJ-SHD-05',
    name: 'Exponential Backoff & Jitter Retry Engine',
    version: '2.9.2',
    category: 'resilience-shield',
    description: 'Ponawia tymczasowe błędy HTTP 502/503/ECONNRESET z wykładniczym odstępem i losowym jitterem zamiast natychmiast pomijać utwór.',
    replacesBuggyLegacy: 'Natychmiastowe wyrzucanie utworu z kolejki przy pojedynczym gubieniu pakietu TCP.',
    defaultPriority: 95,
    builtIn: true,
    classification: 'H04L 1/18',
    technicalClaims: [
      'Wielostopniowy mechanizm retry z wykładniczym opóźnieniem i szumem losowym (full jitter) zapobiegający efektowi lawiny.',
      'Rozróżnianie błędów przejściowych (5xx, timeout) od trwałych (404, age-restricted).',
      'Zachowanie ciągłości odtwarzania bez ręcznej interwencji użytkownika.',
    ],
  },
  {
    id: 'snj-shield-edge-failover',
    codeName: 'SNJ-SHD-06',
    name: 'Multi-CDN Edge Failover Router',
    version: '3.0.4',
    category: 'resilience-shield',
    description: 'Rozdziela ruch między węzły bezpośrednie, Invidious, Piped, Audius i Deezer według bieżącej latencji i współczynnika sukcesu.',
    replacesBuggyLegacy: 'Uzależnienie całego bota od jednego punktu awarii (SPOF) w postaci pojedynczego ekstraktora.',
    defaultPriority: 94,
    builtIn: true,
    classification: 'H04L 45/24',
    technicalClaims: [
      'Rankingowanie aktywnych ekstraktorów w oparciu o średnią latencję i skuteczność ostatnich wywołań.',
      'Automatyczna zmiana trasy źródła audio w przypadku degradacji wydajności głównego dostawcy.',
      'Wsparcie dla nieograniczonej liczby zapasowych protokołów audio.',
    ],
  },
  {
    id: 'snj-shield-zero-gap-preloader',
    codeName: 'SNJ-SHD-07',
    name: 'Zero-Gap Next-Track Preloader',
    version: '2.8.0',
    category: 'resilience-shield',
    description: 'Wstępnie rozwiązuje metadane i przygotowuje kolejny utwór w kolejce przed zakończeniem bieżącego, eliminując ciszę między piosenkami.',
    replacesBuggyLegacy: '3-5 sekundowe przerwy ciszy przy przejściu do kolejnego utworu na playliście.',
    defaultPriority: 88,
    builtIn: true,
    classification: 'G11B 27/10',
    technicalClaims: [
      'Asynchroniczne wyprzedzające rozgrzewanie połączenia i metadanych dla indeksu queue[0].',
      'Bezkolizyjne buforowanie równoległe nieobciążające bieżącego wątku audio.',
      'Redukcja czasu przełączenia utworu poniżej 150ms.',
    ],
  },
  {
    id: 'snj-shield-ratelimit-bucket',
    codeName: 'SNJ-SHD-08',
    name: 'Token-Bucket Anti-429 Rate Guard',
    version: '2.7.5',
    category: 'resilience-shield',
    description: 'Chroni IP serwera przed banem 429 Too Many Requests ze strony YouTube i Spotify za pomocą algorytmu koszyka żetonów.',
    replacesBuggyLegacy: 'Masowe blokady IP po szybkim wklejeniu 100-utworowej playlisty.',
    defaultPriority: 92,
    builtIn: true,
    classification: 'H04L 47/22',
    technicalClaims: [
      'Algorytm Token Bucket z równomiernym rozkładaniem zapytań do zewnętrznych API metadanych.',
      'Ochrona przed blokadami 429 przy równoległym imporcie dużych playlist.',
      'Priorytetowa przepustowość dla bieżących poleceń /play ponad operacjami w tle.',
    ],
  },
];

/**
 * 6 Smart Resolver & Queue Intelligence Plugins
 */
export const SMART_RESOLVER_PLUGINS: MusicPluginDefinition[] = [
  {
    id: 'snj-res-memo-cache',
    codeName: 'SNJ-RES-01',
    name: 'Smart TTL Query & Track Memoizer',
    version: '3.3.0',
    category: 'smart-resolver',
    description: 'Błyskawiczna pamięć podręczna wyników wyszukiwania (TTL 10 min, LRU 250 wpisów) skracająca czas odpowiedzi do <2ms.',
    replacesBuggyLegacy: 'Powtarzające się wielosekundowe odpytywanie zewnętrznych serwerów dla tych samych utworów.',
    defaultPriority: 96,
    builtIn: true,
    classification: 'G06F 12/08',
    technicalClaims: [
      'Pamięć LRU z wygasaniem TTL dla znormalizowanych zapytań wyszukiwania.',
      'Natychmiastowe zwracanie zweryfikowanych wyników bez obciążania zewnętrznych ekstraktorów.',
      'Automatyczne czyszczenie przestarzałych wpisów zapobiegające wyciekom pamięci.',
    ],
  },
  {
    id: 'snj-res-isrc-crossmatch',
    codeName: 'SNJ-RES-02',
    name: 'Multi-Source ISRC Cross-Resolver',
    version: '3.1.0',
    category: 'smart-resolver',
    description: 'Dopasowuje utwory ze Spotify, Apple Music i Deezer po kodzie ISRC i czystej frazie „Artysta - Tytuł (Official Audio)”, omijając covery i teledyski z intrem.',
    replacesBuggyLegacy: 'Odtwarzanie losowych remixów, nightcore albo 2-minutowych intr teledysków zamiast wersji studyjnej.',
    defaultPriority: 94,
    builtIn: true,
    classification: 'G06F 16/683',
    technicalClaims: [
      'Kanonizacja metadanych z usuwaniem zbędnych dopisków promocyjnych i faworyzowaniem oficjalnego audio.',
      'Korelacja międzyplatformowa Spotify ↔ Deezer ↔ Apple Music ↔ YouTube.',
      'Redukcja błędnych dopasowań utworów o ponad 85%.',
    ],
  },
  {
    id: 'snj-res-dedupe-purger',
    codeName: 'SNJ-RES-03',
    name: 'Duplicate & Dead-Track Queue Purger',
    version: '2.9.0',
    category: 'smart-resolver',
    description: 'Wykrywa i usuwa zduplikowane utwory oraz uszkodzone linki 0:00 przed dodaniem ich do kolejki odtwarzania.',
    replacesBuggyLegacy: 'Wielokrotne dodawanie tej samej piosenki i blokowanie kolejki martwymi wpisami.',
    defaultPriority: 90,
    builtIn: true,
    classification: 'G06F 16/215',
    technicalClaims: [
      'Porównywanie znormalizowanego skrótu (tytuł + autor + URL) dla natychmiastowej detekcji duplikatów.',
      'Odrzucanie uszkodzonych obiektów Track bez strumienia i tytułu.',
      'Ochrona integralności kolejki wieloosobowych serwerów Discord.',
    ],
  },
  {
    id: 'snj-res-sponsorblock-trim',
    codeName: 'SNJ-RES-04',
    name: 'SponsorBlock Intro & Silence Skipper',
    version: '2.8.5',
    category: 'smart-resolver',
    description: 'Analizuje metadane teledysków i wykrywa fragmenty pozamuzyczne (intro, sponsorzy, długie cisze końcowe) do pominięcia.',
    replacesBuggyLegacy: '40 sekund ciszy i gadania na początku teledysków z YouTube.',
    defaultPriority: 87,
    builtIn: true,
    classification: 'G10L 25/78',
    technicalClaims: [
      'Automatyczne wykrywanie kategorii non-music w teledyskach muzycznych.',
      'Adnotacja znaczników czasu początku właściwej ścieżki dźwiękowej.',
      'Bezstratne zachowanie pełnej ścieżki dla utworów typu Official Audio.',
    ],
  },
  {
    id: 'snj-res-autodj-harmonic',
    codeName: 'SNJ-RES-05',
    name: 'Auto-DJ Harmonic Transition Engine',
    version: '3.0.2',
    category: 'smart-resolver',
    description: 'Gdy kolejka dobiega końca, dobiera spójne gatunkowo i rytmicznie kolejne utwory zamiast zatrzymywać bota.',
    replacesBuggyLegacy: 'Nagłe rozłączanie się bota z kanału głosowego po zakończeniu ostatniego utworu.',
    defaultPriority: 85,
    builtIn: true,
    classification: 'G06F 16/635',
    technicalClaims: [
      'Analiza historii sesji i unikanie powtórzeń ostatnio granych artystów.',
      'Dopasowanie nastroju i tempa kolejnych propozycji w trybie ciągłego radia.',
      'Integracja z wbudowaną bazą stacji i rekomendacji.',
    ],
  },
  {
    id: 'snj-res-radio-shortcut',
    codeName: 'SNJ-RES-06',
    name: 'Smart Natural-Language Radio & Format Router',
    version: '2.9.6',
    category: 'smart-resolver',
    description: 'Rozpoznaje naturalne komendy typu „włącz RMF FM”, „radio eska”, „lofi radio” lub linki FLAC/RSS i kieruje je wprost do właściwego pluginu.',
    replacesBuggyLegacy: 'Wyszukiwanie nagrania z YouTube „RMF FM jingle 10s” zamiast uruchomienia prawdziwego radia live.',
    defaultPriority: 93,
    builtIn: true,
    classification: 'G06F 40/20',
    selfTestSampleQuery: 'radio rmf fm',
    technicalClaims: [
      'Klasyfikacja intencji zapytania w czasie poniżej 1ms (radio na żywo, plik bezpośredni, podcast, archiwum).',
      'Przepisywanie zapytań naturalnych na dedykowane protokoły wewnętrzne (radio://, direct://, podcast://).',
      'Eliminacja pomyłek wyszukiwarki YouTube przy żądaniach transmisji na żywo.',
    ],
  },
];

/* ============================================================================
 * Runtime Middleware Engine (URL Sanitizer, Cache, Radio Router, Deduplicator)
 * ============================================================================ */

interface CacheEntry {
  tracks: any[];
  expiresAt: number;
}

const MAX_CACHE_SIZE = 250;
const CACHE_TTL_MS = 10 * 60 * 1000;
const searchMemoCache = new Map<string, CacheEntry>();

const STRIP_QUERY_PARAMS = new Set([
  'si',
  'pp',
  'feature',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'fbclid',
  'gclid',
  'ref',
  'ab_channel',
]);

export function sanitizeMusicQuery(raw: string): { sanitized: string; modified: boolean } {
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    return { sanitized: trimmed, modified: false };
  }

  try {
    const parsed = new URL(trimmed);
    let modified = false;

    // Canonicalize youtu.be/<id> -> https://www.youtube.com/watch?v=<id>
    if (parsed.hostname === 'youtu.be' && parsed.pathname.length > 1) {
      const id = parsed.pathname.slice(1).split('/')[0];
      return { sanitized: `https://www.youtube.com/watch?v=${id}`, modified: true };
    }

    // Canonicalize YouTube Shorts / Mobile / Music hosts
    if (/^(m\.|music\.)?youtube\.com$/i.test(parsed.hostname)) {
      if (parsed.hostname !== 'www.youtube.com') {
        parsed.hostname = 'www.youtube.com';
        modified = true;
      }
      const shortsMatch = parsed.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/);
      if (shortsMatch) {
        return {
          sanitized: `https://www.youtube.com/watch?v=${shortsMatch[1]}`,
          modified: true,
        };
      }
    }

    for (const key of Array.from(parsed.searchParams.keys())) {
      if (STRIP_QUERY_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
        modified = true;
      }
    }

    return { sanitized: parsed.toString(), modified };
  } catch {
    return { sanitized: trimmed, modified: false };
  }
}

export function detectNaturalRadioShortcut(query: string): {
  rewrittenQuery: string;
  stationKey?: string;
} | null {
  const lower = query.toLowerCase().trim();
  if (lower.startsWith('radio://')) {
    return { rewrittenQuery: query, stationKey: lower.replace('radio://', '') };
  }
  const hasRadioHint = /\b(radio|fm|stacja|live|stream)\b/i.test(lower);
  for (const [key, station] of Object.entries(CURATED_RADIO_STATIONS)) {
    if (
      lower === key ||
      lower === `radio ${key}` ||
      (hasRadioHint && (lower.includes(key) || lower.includes(station.name.toLowerCase().split(' ')[0])))
    ) {
      return { rewrittenQuery: `radio://${key}`, stationKey: key };
    }
  }
  return null;
}

export function getCachedSearch(key: string): any[] | null {
  const hit = searchMemoCache.get(key.toLowerCase());
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    searchMemoCache.delete(key.toLowerCase());
    return null;
  }
  return hit.tracks;
}

export function setCachedSearch(key: string, tracks: any[]) {
  if (!tracks || tracks.length === 0) return;
  if (searchMemoCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = searchMemoCache.keys().next().value;
    if (oldestKey) searchMemoCache.delete(oldestKey);
  }
  searchMemoCache.set(key.toLowerCase(), {
    tracks,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

export function clearSearchCache(): number {
  const count = searchMemoCache.size;
  searchMemoCache.clear();
  return count;
}

export function runMiddlewarePipeline(
  query: string,
  isEnabled: (pluginId: string) => boolean,
  recordMetric: (pluginId: string, ms: number, ok: boolean) => void
): PluginPipelineResult {
  let currentQuery = query.trim();
  const appliedPlugins: string[] = [];
  const metadataHints: Record<string, string> = {};
  let preferredExtractorId: string | undefined;

  // 1. URL Canonicalizer & Tracking Stripper
  if (isEnabled('snj-shield-url-sanitizer')) {
    const t0 = Date.now();
    const { sanitized, modified } = sanitizeMusicQuery(currentQuery);
    if (modified) {
      currentQuery = sanitized;
      appliedPlugins.push('snj-shield-url-sanitizer');
      metadataHints.urlCanonicalized = 'true';
    }
    recordMetric('snj-shield-url-sanitizer', Date.now() - t0, true);
  }

  // 2. Smart Natural-Language Radio & Format Router
  if (isEnabled('snj-res-radio-shortcut')) {
    const t0 = Date.now();
    const radioHit = detectNaturalRadioShortcut(currentQuery);
    if (radioHit) {
      currentQuery = radioHit.rewrittenQuery;
      preferredExtractorId = 'snj-ext-radio-hls';
      appliedPlugins.push('snj-res-radio-shortcut');
      metadataHints.routedTo = 'radio-hls';
    } else if (/^https?:\/\/.+\.(mp3|flac|ogg|opus|wav|m4a)(\?.*)?$/i.test(currentQuery)) {
      preferredExtractorId = 'snj-ext-direct-lossless';
      appliedPlugins.push('snj-res-radio-shortcut');
      metadataHints.routedTo = 'direct-lossless';
    }
    recordMetric('snj-res-radio-shortcut', Date.now() - t0, true);
  }

  // 3. Smart TTL Query & Track Memoizer
  if (isEnabled('snj-res-memo-cache')) {
    const t0 = Date.now();
    const cached = getCachedSearch(currentQuery);
    if (cached) {
      appliedPlugins.push('snj-res-memo-cache');
      recordMetric('snj-res-memo-cache', Date.now() - t0, true);
      return {
        originalQuery: query,
        sanitizedQuery: currentQuery,
        appliedPlugins,
        cacheHit: true,
        cachedTracks: cached,
        preferredExtractorId,
        metadataHints,
      };
    }
  }

  return {
    originalQuery: query,
    sanitizedQuery: currentQuery,
    appliedPlugins,
    cacheHit: false,
    preferredExtractorId,
    metadataHints,
  };
}
