import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { FFmpeg } from 'discord-player';

export interface ResolvedFFmpegInfo {
  path: string;
  version: string;
  source: string;
}

const nodeRequire = createRequire(path.join(process.cwd(), 'package.json'));

function tryRequireModulePath(moduleName: string): string | null {
  try {
    const mod = nodeRequire(moduleName);
    const resolved = mod?.default?.path || mod?.path || (typeof mod === 'string' ? mod : null);
    return typeof resolved === 'string' && resolved.trim().length > 0 ? resolved.trim() : null;
  } catch {
    return null;
  }
}

function testFFmpegBinary(binaryPath: string): { ok: boolean; version: string } {
  const isBareCommand = !binaryPath.includes('/') && !binaryPath.includes('\\');

  if (!isBareCommand) {
    if (!fs.existsSync(binaryPath)) {
      return { ok: false, version: '' };
    }
    try {
      fs.accessSync(binaryPath, fs.constants.X_OK);
    } catch {
      try {
        fs.chmodSync(binaryPath, 0o755);
      } catch {
        // Ignore chmod failure on read-only filesystems; spawnSync will verify execution.
      }
    }
  }

  try {
    const check = spawnSync(binaryPath, ['-v'], { windowsHide: true, timeout: 5000 });
    if (check.error || check.stdout == null || check.stderr == null) {
      return { ok: false, version: '' };
    }
    const combined = `${check.stderr.toString()}\n${check.stdout.toString()}`;
    const verMatch = /version\s+([^\s]+)/i.exec(combined);
    return { ok: true, version: verMatch?.[1] || 'unknown' };
  } catch {
    return { ok: false, version: '' };
  }
}

/**
 * Discovers a working FFmpeg executable across OS paths, env overrides,
 * ffmpeg-static, and @ffmpeg-installer/ffmpeg (which ships platform binaries
 * without requiring npm postinstall scripts), then registers and caches it
 * directly in @discord-player/ffmpeg before Player initialization.
 */
export function ensureFFmpegConfigured(): ResolvedFFmpegInfo | null {
  const candidates: Array<{ source: string; binary: string }> = [];

  if (process.env.FFMPEG_PATH?.trim()) {
    candidates.push({ source: 'env:FFMPEG_PATH', binary: process.env.FFMPEG_PATH.trim() });
  }

  const staticPath = tryRequireModulePath('ffmpeg-static');
  if (staticPath) {
    candidates.push({ source: 'ffmpeg-static', binary: staticPath });
  }

  candidates.push(
    { source: 'system:/usr/bin/ffmpeg', binary: '/usr/bin/ffmpeg' },
    { source: 'system:/usr/local/bin/ffmpeg', binary: '/usr/local/bin/ffmpeg' },
    { source: 'PATH:ffmpeg', binary: 'ffmpeg' },
  );

  const installerPath = tryRequireModulePath('@ffmpeg-installer/ffmpeg');
  if (installerPath) {
    candidates.push({ source: '@ffmpeg-installer/ffmpeg', binary: installerPath });
  }

  candidates.push(
    { source: 'homebrew:/opt/homebrew/bin/ffmpeg', binary: '/opt/homebrew/bin/ffmpeg' },
    { source: 'local:./ffmpeg', binary: './ffmpeg' },
  );

  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (seen.has(candidate.binary)) continue;
    seen.add(candidate.binary);

    const probe = testFFmpegBinary(candidate.binary);
    if (!probe.ok) continue;

    process.env.FFMPEG_PATH = candidate.binary;

    try {
      // Remove any existing entry with the same name and prepend the verified executable
      // so @discord-player/ffmpeg resolves it first on every call.
      const sources = (FFmpeg as any).sources as Array<{ name: string; module: boolean }> | undefined;
      if (Array.isArray(sources)) {
        const existingIdx = sources.findIndex((s) => s.name === candidate.binary && !s.module);
        if (existingIdx !== -1) {
          sources.splice(existingIdx, 1);
        }
        sources.unshift({ name: candidate.binary, module: false });
      }

      const resolved = FFmpeg.resolve(true);
      console.log(`[FFmpeg] Załadowano i zweryfikowano FFmpeg (${candidate.source}): ${resolved.command} | v${resolved.version || probe.version}`);
      return {
        path: resolved.command,
        version: resolved.version || probe.version,
        source: candidate.source,
      };
    } catch (err: any) {
      console.warn(`[FFmpeg] Kandydat ${candidate.source} (${candidate.binary}) nie przeszedł resolve(): ${err?.message || err}`);
    }
  }

  console.error('[FFmpeg] Nie udało się znaleźć działającej binarki FFmpeg w żadnym ze źródeł (PATH, /usr/bin/ffmpeg, ffmpeg-static, @ffmpeg-installer/ffmpeg).');
  return null;
}
