import crypto from 'node:crypto';

export interface VaultDatabase {
  prepare: (sql: string) => {
    run: (...params: unknown[]) => unknown;
    get: (...params: unknown[]) => unknown;
    all: (...params: unknown[]) => unknown[];
  };
}

export type SecretCategory =
  | 'discord'
  | 'audio'
  | 'ai_payments'
  | 'smtp_webhooks'
  | 'system'
  | 'custom';

export interface SecretFieldMeta {
  key: string;
  label: string;
  description: string;
  category: SecretCategory;
  sensitive: boolean;
}

export const BUILTIN_SECRET_FIELDS: SecretFieldMeta[] = [
  // Discord & Bot
  { key: 'DISCORD_TOKEN', label: 'Discord Bot Token', description: 'Token bota Discord z Developer Portal', category: 'discord', sensitive: true },
  { key: 'DISCORD_CLIENT_ID', label: 'Discord Client ID', description: 'Client ID aplikacji Discord OAuth2', category: 'discord', sensitive: false },
  { key: 'DISCORD_CLIENT_SECRET', label: 'Discord Client Secret', description: 'Client Secret aplikacji Discord OAuth2', category: 'discord', sensitive: true },
  { key: 'DISCORD_SERVER_INVITE', label: 'Link zaproszenia Discord', description: 'Zaproszenie na serwer wsparcia bota', category: 'discord', sensitive: false },

  // Muzyka & Audio API
  { key: 'SPOTIFY_CLIENT_ID', label: 'Spotify Client ID', description: 'Client ID ze Spotify Developer Dashboard', category: 'audio', sensitive: false },
  { key: 'SPOTIFY_CLIENT_SECRET', label: 'Spotify Client Secret', description: 'Client Secret ze Spotify Developer Dashboard', category: 'audio', sensitive: true },
  { key: 'YOUTUBE_COOKIES', label: 'YouTube Cookies', description: 'Ciasteczka YouTube dla stabilnego strumieniowania i omijania blokad', category: 'audio', sensitive: true },
  { key: 'SOUNDCLOUD_CLIENT_ID', label: 'SoundCloud Client ID', description: 'Opcjonalny klucz API SoundCloud dla ekstraktorów', category: 'audio', sensitive: true },
  { key: 'GENIUS_API_KEY', label: 'Genius Lyrics API Key', description: 'Klucz API do pobierania tekstów piosenek na żywo', category: 'audio', sensitive: true },

  // AI & Płatności
  { key: 'GEMINI_API_KEY', label: 'Gemini API Key', description: 'Klucz API Google Gemini (diagnostyka AI i analiza logów)', category: 'ai_payments', sensitive: true },
  { key: 'STRIPE_SECRET_KEY', label: 'Stripe Secret Key', description: 'Klucz tajny Stripe do obsługi płatności Premium', category: 'ai_payments', sensitive: true },
  { key: 'STRIPE_PRICE_ID', label: 'Stripe Price ID', description: 'Identyfikator planu cenowego Stripe (price_...)', category: 'ai_payments', sensitive: false },
  { key: 'STRIPE_WEBHOOK_SECRET', label: 'Stripe Webhook Secret', description: 'Sekret podpisu webhooków Stripe (whsec_...)', category: 'ai_payments', sensitive: true },

  // SMTP & Webhooki
  { key: 'SMTP_HOST', label: 'SMTP Host', description: 'Adres serwera poczty wychodzącej SMTP', category: 'smtp_webhooks', sensitive: false },
  { key: 'SMTP_PORT', label: 'SMTP Port', description: 'Port serwera SMTP (np. 465 lub 587)', category: 'smtp_webhooks', sensitive: false },
  { key: 'SMTP_USER', label: 'SMTP Użytkownik', description: 'Login konta pocztowego SMTP', category: 'smtp_webhooks', sensitive: false },
  { key: 'SMTP_PASS', label: 'SMTP Hasło', description: 'Hasło lub hasło aplikacji SMTP', category: 'smtp_webhooks', sensitive: true },
  { key: 'DISCORD_WEBHOOK_URL', label: 'Discord Alert Webhook URL', description: 'Webhook Discord do powiadomień o krytycznych zdarzeniach', category: 'smtp_webhooks', sensitive: true },

  // System & Bezpieczeństwo
  { key: 'JWT_SECRET', label: 'JWT Secret', description: 'Sekret podpisywania sesji JWT — można wygenerować kryptograficznie', category: 'system', sensitive: true },
  { key: 'APP_URL', label: 'App URL', description: 'Publiczny adres URL panelu (np. https://twoja-domena.run.app)', category: 'system', sensitive: false },
  { key: 'ADMIN_EMAIL', label: 'Admin E-mail', description: 'Adres e-mail konta z uprawnieniami właściciela', category: 'system', sensitive: false },
];

const BUILTIN_KEY_MAP = new Map(BUILTIN_SECRET_FIELDS.map((f) => [f.key, f]));

const BLOCKED_ENV_KEYS = new Set([
  'PATH',
  'HOME',
  'SHELL',
  'PWD',
  'USER',
  'PORT',
  'NODE_ENV',
  'NODE_OPTIONS',
  'LD_PRELOAD',
  'LD_LIBRARY_PATH',
  'UV_THREADPOOL_SIZE',
  'VAULT_MASTER_KEY',
  'FFMPEG_PATH',
  'TMPDIR',
  'TEMP',
  'TMP',
]);

export interface EncryptedEnvelope {
  v: 1;
  alg: 'AES-256-GCM+HKDF-SHA256';
  iv: string;
  tag: string;
  ct: string;
  sha256: string;
  hmac: string;
  last4: string;
  updatedAt: number;
  label?: string;
  description?: string;
  sensitive?: boolean;
  isCustom?: boolean;
}

export interface SecretPublicView {
  key: string;
  label: string;
  description: string;
  category: SecretCategory;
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

const EPHEMERAL_FALLBACK_SEED = crypto.randomBytes(32).toString('hex');

function getMasterSeed(): { seed: string; persistent: boolean } {
  const explicit = process.env.VAULT_MASTER_KEY?.trim();
  if (explicit) return { seed: explicit, persistent: true };

  // Derive deterministically from configured environment secrets when VAULT_MASTER_KEY is omitted
  const envAnchor = [
    process.env.DISCORD_CLIENT_SECRET?.trim() || '',
    process.env.DISCORD_CLIENT_ID?.trim() || '',
  ]
    .filter(Boolean)
    .join(':');

  if (envAnchor.length >= 16) {
    return { seed: envAnchor, persistent: true };
  }

  return { seed: EPHEMERAL_FALLBACK_SEED, persistent: false };
}

function deriveVaultKeys(): { encKey: Buffer; macKey: Buffer; persistent: boolean } {
  const { seed, persistent } = getMasterSeed();
  const ikm = Buffer.from(seed, 'utf8');
  const salt = crypto.createHash('sha256').update('snajperbot-vault-salt-v1').digest();

  const encKey = Buffer.from(
    crypto.hkdfSync('sha256', ikm, salt, Buffer.from('aes-256-gcm-encryption-key'), 32),
  );
  const macKey = Buffer.from(
    crypto.hkdfSync('sha256', ikm, salt, Buffer.from('hmac-sha256-integrity-key'), 32),
  );

  return { encKey, macKey, persistent };
}

export function computeSha256Fingerprint(keyName: string, plaintext: string): string {
  return crypto
    .createHash('sha256')
    .update(`snajperbot-secret-v1:${keyName}:${plaintext}`, 'utf8')
    .digest('hex');
}

function computeEnvelopeHmac(
  macKey: Buffer,
  keyName: string,
  iv: string,
  tag: string,
  ct: string,
  sha256: string,
): string {
  return crypto
    .createHmac('sha256', macKey)
    .update(`${keyName}|${iv}|${tag}|${ct}|${sha256}`, 'utf8')
    .digest('hex');
}

export function isValidSecretKeyName(key: string): { valid: boolean; isCustom: boolean; error?: string } {
  if (typeof key !== 'string' || !key.trim()) {
    return { valid: false, isCustom: false, error: 'Nazwa klucza jest wymagana.' };
  }
  const normalized = key.trim();
  if (BLOCKED_ENV_KEYS.has(normalized)) {
    return { valid: false, isCustom: false, error: 'Ten klucz systemowy jest zastrzeżony ze względów bezpieczeństwa.' };
  }
  if (BUILTIN_KEY_MAP.has(normalized)) {
    return { valid: true, isCustom: false };
  }
  if (!/^[A-Z][A-Z0-9_]{2,47}$/.test(normalized)) {
    return {
      valid: false,
      isCustom: true,
      error: 'Nazwa własnego klucza musi składać się z wielkich liter, cyfr i podkreśleń (np. CUSTOM_API_KEY, 3–48 znaków).',
    };
  }
  return { valid: true, isCustom: true };
}

export function encryptSecret(
  keyName: string,
  plaintext: string,
  meta?: { label?: string; description?: string; sensitive?: boolean; isCustom?: boolean },
): EncryptedEnvelope {
  const { encKey, macKey } = deriveVaultKeys();
  const ivBuf = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encKey, ivBuf);
  cipher.setAAD(Buffer.from(keyName, 'utf8'));

  const encryptedBuf = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tagBuf = cipher.getAuthTag();

  const iv = ivBuf.toString('hex');
  const tag = tagBuf.toString('hex');
  const ct = encryptedBuf.toString('hex');
  const sha256 = computeSha256Fingerprint(keyName, plaintext);
  const hmac = computeEnvelopeHmac(macKey, keyName, iv, tag, ct, sha256);

  const builtIn = BUILTIN_KEY_MAP.get(keyName);
  const sensitive = meta?.sensitive ?? builtIn?.sensitive ?? true;
  const last4 = plaintext.length > 4 ? plaintext.slice(-4) : '****';

  return {
    v: 1,
    alg: 'AES-256-GCM+HKDF-SHA256',
    iv,
    tag,
    ct,
    sha256,
    hmac,
    last4,
    updatedAt: Date.now(),
    label: meta?.label || builtIn?.label || keyName,
    description: meta?.description || builtIn?.description || 'Własny zaszyfrowany klucz wdrożeniowy',
    sensitive,
    isCustom: meta?.isCustom ?? !builtIn,
  };
}

export function parseEnvelope(raw: string): EncryptedEnvelope | null {
  try {
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.v === 1 &&
      parsed.alg === 'AES-256-GCM+HKDF-SHA256' &&
      typeof parsed.iv === 'string' &&
      typeof parsed.tag === 'string' &&
      typeof parsed.ct === 'string' &&
      typeof parsed.sha256 === 'string' &&
      typeof parsed.hmac === 'string'
    ) {
      return parsed as EncryptedEnvelope;
    }
    return null;
  } catch {
    return null;
  }
}

export function decryptSecret(
  keyName: string,
  envelope: EncryptedEnvelope,
): { ok: true; plaintext: string } | { ok: false; reason: string } {
  try {
    const { encKey, macKey } = deriveVaultKeys();
    const expectedHmac = computeEnvelopeHmac(
      macKey,
      keyName,
      envelope.iv,
      envelope.tag,
      envelope.ct,
      envelope.sha256,
    );

    const actualBuf = Buffer.from(envelope.hmac, 'hex');
    const expectedBuf = Buffer.from(expectedHmac, 'hex');
    if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
      return { ok: false, reason: 'Niezgodność podpisu HMAC-SHA256 (klucz główny zmieniony lub naruszenie integralności).' };
    }

    const decipher = crypto.createDecipheriv('aes-256-gcm', encKey, Buffer.from(envelope.iv, 'hex'));
    decipher.setAAD(Buffer.from(keyName, 'utf8'));
    decipher.setAuthTag(Buffer.from(envelope.tag, 'hex'));

    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(envelope.ct, 'hex')),
      decipher.final(),
    ]).toString('utf8');

    const actualSha = computeSha256Fingerprint(keyName, plaintext);
    if (actualSha !== envelope.sha256) {
      return { ok: false, reason: 'Niezgodność sumy kontrolnej SHA-256 po odszyfrowaniu.' };
    }

    return { ok: true, plaintext };
  } catch {
    return { ok: false, reason: 'Błąd deszyfrowania AES-256-GCM.' };
  }
}

export function maskSecretValue(keyName: string, value: string, sensitive: boolean): string {
  if (!value) return '';
  if (!sensitive) return value;
  if (keyName === 'YOUTUBE_COOKIES') return `•••••• (${value.length} znaków)`;
  const tail = value.length > 4 ? value.slice(-4) : '••••';
  return `••••••••${tail}`;
}

export function saveEncryptedSecret(
  db: VaultDatabase,
  keyName: string,
  plaintext: string,
  meta?: { label?: string; description?: string; sensitive?: boolean; isCustom?: boolean },
): EncryptedEnvelope {
  const envelope = encryptSecret(keyName, plaintext, meta);
  db.prepare('INSERT OR REPLACE INTO global_settings (key, value) VALUES (?, ?)').run(
    `config_${keyName}`,
    JSON.stringify(envelope),
  );
  return envelope;
}

export function deleteEncryptedSecret(db: VaultDatabase, keyName: string): void {
  db.prepare('DELETE FROM global_settings WHERE key = ?').run(`config_${keyName}`);
  delete process.env[keyName];
}

export function restoreAndMigrateSecrets(db: VaultDatabase): {
  restored: number;
  migratedPlaintext: number;
  failed: number;
} {
  let restored = 0;
  let migratedPlaintext = 0;
  let failed = 0;

  const rows = db
    .prepare("SELECT key, value FROM global_settings WHERE key LIKE 'config_%'")
    .all() as Array<{ key: string; value: string }>;

  for (const row of rows) {
    const envKey = row.key.replace(/^config_/, '');
    const check = isValidSecretKeyName(envKey);
    if (!check.valid) continue;

    const envelope = parseEnvelope(row.value);
    if (envelope) {
      const dec = decryptSecret(envKey, envelope);
      if (dec.ok) {
        process.env[envKey] = dec.plaintext;
        restored++;
      } else {
        failed++;
      }
    } else if (typeof row.value === 'string' && row.value.length > 0) {
      // Seamless automatic migration of legacy plaintext rows into AES-256-GCM + SHA-256 envelopes
      process.env[envKey] = row.value;
      saveEncryptedSecret(db, envKey, row.value);
      migratedPlaintext++;
      restored++;
    }
  }

  return { restored, migratedPlaintext, failed };
}

export function listSecretViews(db: VaultDatabase): {
  vaultPersistent: boolean;
  algorithm: string;
  items: SecretPublicView[];
} {
  const { persistent } = getMasterSeed();
  const rows = db
    .prepare("SELECT key, value FROM global_settings WHERE key LIKE 'config_%'")
    .all() as Array<{ key: string; value: string }>;

  const vaultMap = new Map<string, EncryptedEnvelope>();
  for (const row of rows) {
    const envKey = row.key.replace(/^config_/, '');
    const env = parseEnvelope(row.value);
    if (env) vaultMap.set(envKey, env);
  }

  const items: SecretPublicView[] = [];
  const addedKeys = new Set<string>();

  for (const field of BUILTIN_SECRET_FIELDS) {
    addedKeys.add(field.key);
    const envelope = vaultMap.get(field.key);
    const liveVal = process.env[field.key] || '';

    if (envelope) {
      const dec = decryptSecret(field.key, envelope);
      const effectiveVal = dec.ok ? dec.plaintext : liveVal;
      items.push({
        key: field.key,
        label: field.label,
        description: field.description,
        category: field.category,
        sensitive: field.sensitive,
        isCustom: false,
        configured: Boolean(effectiveVal || envelope.ct),
        encrypted: true,
        algorithm: envelope.alg,
        maskedValue: field.sensitive
          ? (field.key === 'YOUTUBE_COOKIES' ? '•••••• (zaszyfrowane)' : `••••••••${envelope.last4}`)
          : effectiveVal,
        sha256: envelope.sha256,
        verified: dec.ok,
        updatedAt: envelope.updatedAt,
        source: 'vault',
      });
    } else if (liveVal) {
      items.push({
        key: field.key,
        label: field.label,
        description: field.description,
        category: field.category,
        sensitive: field.sensitive,
        isCustom: false,
        configured: true,
        encrypted: false,
        algorithm: 'ENV (runtime)',
        maskedValue: maskSecretValue(field.key, liveVal, field.sensitive),
        sha256: computeSha256Fingerprint(field.key, liveVal),
        verified: true,
        updatedAt: null,
        source: 'env',
      });
    } else {
      items.push({
        key: field.key,
        label: field.label,
        description: field.description,
        category: field.category,
        sensitive: field.sensitive,
        isCustom: false,
        configured: false,
        encrypted: false,
        algorithm: 'AES-256-GCM+HKDF-SHA256',
        maskedValue: '',
        sha256: '',
        verified: false,
        updatedAt: null,
        source: 'unset',
      });
    }
  }

  // Append any custom deployed keys saved in the encrypted vault
  for (const [envKey, envelope] of vaultMap.entries()) {
    if (addedKeys.has(envKey)) continue;
    const dec = decryptSecret(envKey, envelope);
    const sensitive = envelope.sensitive ?? true;
    const effectiveVal = dec.ok ? dec.plaintext : (process.env[envKey] || '');
    items.push({
      key: envKey,
      label: envelope.label || envKey,
      description: envelope.description || 'Własny zaszyfrowany klucz wdrożeniowy',
      category: 'custom',
      sensitive,
      isCustom: true,
      configured: true,
      encrypted: true,
      algorithm: envelope.alg,
      maskedValue: sensitive ? `••••••••${envelope.last4}` : effectiveVal,
      sha256: envelope.sha256,
      verified: dec.ok,
      updatedAt: envelope.updatedAt,
      source: 'vault',
    });
  }

  return {
    vaultPersistent: persistent,
    algorithm: 'AES-256-GCM + HKDF-SHA256 + HMAC-SHA256',
    items,
  };
}

export function verifyVaultIntegrity(db: VaultDatabase): {
  totalEncrypted: number;
  verifiedCount: number;
  failedKeys: Array<{ key: string; reason: string }>;
  checkedAt: number;
} {
  const rows = db
    .prepare("SELECT key, value FROM global_settings WHERE key LIKE 'config_%'")
    .all() as Array<{ key: string; value: string }>;

  let totalEncrypted = 0;
  let verifiedCount = 0;
  const failedKeys: Array<{ key: string; reason: string }> = [];

  for (const row of rows) {
    const envKey = row.key.replace(/^config_/, '');
    const envelope = parseEnvelope(row.value);
    if (!envelope) {
      failedKeys.push({ key: envKey, reason: 'Wpis niezaszyfrowany — wymaga migracji.' });
      continue;
    }
    totalEncrypted++;
    const dec = decryptSecret(envKey, envelope);
    if (dec.ok) {
      verifiedCount++;
    } else {
      failedKeys.push({ key: envKey, reason: dec.reason });
    }
  }

  return {
    totalEncrypted,
    verifiedCount,
    failedKeys,
    checkedAt: Date.now(),
  };
}
