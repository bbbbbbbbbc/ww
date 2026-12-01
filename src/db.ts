// Robust in-memory SQLite store using Node.js built-in node:sqlite
import { DatabaseSync } from 'node:sqlite';

let rawDb: DatabaseSync;
try {
  rawDb = new DatabaseSync(':memory:');
} catch (e) {
  console.warn('[DB] Failed to initialize DatabaseSync, falling back:', e);
}

// Initialize tables
if (rawDb!) {
  rawDb.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT,
      avatar TEXT,
      is_admin INTEGER DEFAULT 0,
      premium INTEGER DEFAULT 0,
      premium_expires_at INTEGER,
      audio_quality TEXT,
      premium_settings TEXT,
      spotify_access_token TEXT,
      spotify_refresh_token TEXT,
      spotify_token_expires_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS global_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS system_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT,
      source TEXT,
      message TEXT,
      details TEXT,
      solution TEXT,
      created_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS system_stats (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS vouchers (
      code TEXT PRIMARY KEY,
      type TEXT,
      duration INTEGER,
      max_uses INTEGER DEFAULT 1,
      uses INTEGER DEFAULT 0,
      created_by TEXT,
      created_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS redeemed_vouchers (
      code TEXT,
      user_id TEXT,
      redeemed_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS guilds_premium (
      guild_id TEXT PRIMARY KEY,
      added_by TEXT,
      active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS bug_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      title TEXT,
      description TEXT,
      priority TEXT,
      status TEXT DEFAULT 'open',
      created_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT,
      body TEXT,
      created_at INTEGER,
      created_by TEXT
    );

    CREATE TABLE IF NOT EXISTS plugin_configs (
      plugin_id TEXT PRIMARY KEY,
      enabled INTEGER DEFAULT 1,
      priority INTEGER DEFAULT 50,
      custom_config TEXT,
      updated_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS custom_plugins (
      id TEXT PRIMARY KEY,
      code_name TEXT,
      name TEXT,
      category TEXT,
      version TEXT,
      description TEXT,
      replaces_legacy TEXT,
      match_pattern TEXT,
      ffmpeg_filter TEXT,
      filter_key TEXT,
      classification TEXT,
      claims_json TEXT,
      patent_number TEXT,
      fingerprint TEXT,
      hmac_seal TEXT,
      created_at INTEGER
    );

    -- Seed sample vouchers
    INSERT OR IGNORE INTO vouchers (code, type, duration, max_uses, uses, created_by, created_at)
    VALUES 
      ('SNAJPER-VIP', 'user_premium', 2592000000, 10, 1, 'system', unixepoch() * 1000),
      ('GUILD-BOOST', 'guild_premium', 2592000000, 5, 0, 'system', unixepoch() * 1000);

    -- Seed sample system logs
    INSERT OR IGNORE INTO system_logs (id, level, source, message, details, solution, created_at)
    VALUES
      (1, 'info', 'system', 'Silnik audio TV_EMBEDDED pomyślnie zainicjalizowany', 'Buffer: 128MB, NodeOptions: ADVANCED', 'Optymalizacja profilu TV_EMBEDDED i ogromnego bufora pamięci.', unixepoch() * 1000 - 3600000),
      (2, 'info', 'discord', 'Połączono bramę WebSocket (Shard 0: Heartbeat 24ms)', 'Gateway v10, intents: Guilds, Voice, Messages', 'Brak akcji - połączenie stabilne.', unixepoch() * 1000 - 1800000),
      (3, 'warn', 'spotify', 'Wykorzystano pamięć podręczną publicznych playlist Spotify', 'Cachowanie 24h dla szybkiego renderowania UI', 'Automatyczne odświeżenie nastąpi w zaplanowanym interwale.', unixepoch() * 1000 - 600000);

    -- Seed sample bug report
    INSERT OR IGNORE INTO bug_reports (id, user_id, title, description, priority, status, created_at)
    VALUES
      (1, 'demo-user-202', 'Lekkie opóźnienie przy pomijaniu utworów FLAC', 'Przy strumieniowaniu lossless z YouTube, pominięcie trwa ok. 1.2s.', 'low', 'closed', unixepoch() * 1000 - 7200000);

    -- Seed default stats
    INSERT OR IGNORE INTO system_stats (key, value)
    VALUES ('last_repair', strftime('%s', 'now') || '000');
  `);
}

const db = {
  pragma: (s: string) => {
    try { rawDb?.exec(`PRAGMA ${s}`); } catch {}
  },
  exec: (s: string) => {
    try { rawDb?.exec(s); } catch {}
  },
  prepare: (sql: string) => {
    try {
      const stmt = rawDb?.prepare(sql);
      return {
        run: (...params: any[]) => {
          try {
            const res = stmt.run(...params);
            return {
              changes: Number(res.changes ?? 0),
              lastInsertRowid: Number(res.lastInsertRowid ?? 0)
            };
          } catch (err) {
            console.error('[DB run error]:', sql, err);
            return { changes: 0, lastInsertRowid: 0 };
          }
        },
        get: (...params: any[]) => {
          try {
            const res = stmt.get(...params);
            return res ?? null;
          } catch (err) {
            console.error('[DB get error]:', sql, err);
            return null;
          }
        },
        all: (...params: any[]) => {
          try {
            return stmt.all(...params) ?? [];
          } catch (err) {
            console.error('[DB all error]:', sql, err);
            return [];
          }
        }
      };
    } catch (e) {
      console.error('[DB prepare error]:', sql, e);
      return {
        run: (..._p: any[]) => ({ changes: 0, lastInsertRowid: 0 }),
        get: (..._p: any[]) => null,
        all: (..._p: any[]) => []
      };
    }
  },
  transaction: (fn: any) => {
    return (...args: any[]) => {
      try {
        rawDb?.exec('BEGIN');
        const res = fn(...args);
        rawDb?.exec('COMMIT');
        return res;
      } catch (e) {
        try { rawDb?.exec('ROLLBACK'); } catch {}
        throw e;
      }
    };
  }
};

export default db;

