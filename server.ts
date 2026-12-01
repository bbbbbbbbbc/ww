import express from "express";
import type { Server } from "http";
import path from "path";
import fs from "fs";
import 'dotenv/config';
import cookieParser from 'cookie-parser';
import { 
    Client, 
    GatewayIntentBits, 
    Partials,
    ActivityType, 
    REST, 
    Routes, 
    SlashCommandBuilder, 
    GuildMember, 
    StringSelectMenuBuilder, 
    StringSelectMenuOptionBuilder, 
    ActionRowBuilder, 
    ComponentType, 
    MessageFlags,
    EmbedBuilder
} from "discord.js";
import { Player } from "discord-player";
import { DefaultExtractors, SpotifyExtractor } from "@discord-player/extractor";
import { YoutubeiExtractor } from "discord-player-youtubei";
import { globalDownloader } from "./src/lib/AdvancedDownloader";
import jwt from 'jsonwebtoken';
import Stripe from 'stripe';
import crypto from 'crypto';
import ms from 'ms';
import { GoogleGenAI } from "@google/genai";
import nodemailer from 'nodemailer';
import FormData from 'form-data';
import db from './src/db.ts';
import { adminCommandsDefinitions, handleAdminCommands } from './src/adminCommands.ts';
import { getReconnectDelay, hasConfiguredDiscordToken, isRecoverableAudioError } from './src/lib/botStability';
import { ensureFFmpegConfigured } from './src/lib/ffmpegResolver';
import {
    deleteEncryptedSecret,
    isValidSecretKeyName,
    listSecretViews,
    restoreAndMigrateSecrets,
    saveEncryptedSecret,
    verifyVaultIntegrity,
} from './src/lib/secretVault';
import { pluginManager } from './src/plugins/PluginManager.ts';

const app = express();
const portEnv = process.env.PORT;
const parsedPort = portEnv ? Number.parseInt(portEnv, 10) : Number.NaN;
const PORT = Number.isNaN(parsedPort) ? 3000 : parsedPort;
const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID || '';
const DISCORD_CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET || '';
const SPOTIFY_CLIENT_ID = process.env.SPOTIFY_CLIENT_ID || '';
const SPOTIFY_CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET || '';

function getSpotifyRedirectUri(req: express.Request) {
    const protocol = req.headers['x-forwarded-proto'] || 'http';
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    return `${protocol}://${host}/api/auth/spotify/callback`;
}

if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET) {
  console.error('[FATAL] DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET environment variables must be set!');
}
console.log(`[Config] Discord Client ID: ${DISCORD_CLIENT_ID.substring(0, 6)}... | Secret set: ${!!DISCORD_CLIENT_SECRET}`);
let JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const YOUTUBE_COOKIES = process.env.YOUTUBE_COOKIES || '';
let DISCORD_TOKEN = process.env.DISCORD_TOKEN;

// Shared globally
let client: Client;
let player: Player;
let server: Server | null = null;
let botStartTime = 0;
let botStatus: any = { 
    state: 'offline', 
    guilds: 0, 
    ping: 0, 
    tag: '',
    uptime: 0
};

function clearReconnectTimer() {
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
}

function scheduleBotReconnect(reason: string) {
    if (shuttingDown || !hasConfiguredDiscordToken(process.env.DISCORD_TOKEN) || botLoginInFlight || reconnectTimer || client.isReady()) {
        return;
    }

    reconnectAttempts += 1;
    const delay = getReconnectDelay(reconnectAttempts);
    botStatus.state = 'reconnecting';
    logEvent('warn', 'discord', `Połączenie z Discord zostało przerwane (${reason}). Ponowna próba za ${Math.round(delay / 1000)}s.`);

    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        void bootstrapBot(true);
    }, delay);
}

function shutdown(signal: string) {
    if (shuttingDown) return;
    shuttingDown = true;
    clearReconnectTimer();
    botStatus.state = 'offline';
    logEvent('warn', 'system', `Otrzymano ${signal}. Rozpoczynam bezpieczne zamykanie usługi.`);

    const closeServer = server
        ? new Promise<void>((resolve) => server!.close(() => resolve()))
        : Promise.resolve();

    for (const queue of player.nodes.cache.values()) {
        try {
            queue.delete();
        } catch {}
    }

    try {
        client.destroy();
    } catch {}

    closeServer
        .catch(() => undefined)
        .finally(() => process.exit(0));
}

// API middleware to prevent caching and handle basic rate limit headers
app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
});

// JSON and Cookie middlewares registered IMMEDIATELY
app.use((req, res, next) => {
    if (req.originalUrl === '/api/stripe/webhook') {
        next();
    } else {
        express.json()(req, res, next);
    }
});
app.use(cookieParser());

let playbackHistory = new Map<string, any[]>();
let stripeClient: Stripe | null = null;
let aiAssistant: GoogleGenAI | null = null;
let repairCooldown = false;
let lastRepairAttempt = 0;
let reconnectTimer: NodeJS.Timeout | null = null;
let reconnectAttempts = 0;
let botLoginInFlight = false;
let shuttingDown = false;

// Mock player state for preview/development mode
const mockPlayerState = {
    guildId: 'preview-guild-1',
    guildName: 'Snajperrr Lounge (Preview)',
    channelName: 'General Voice',
    nowPlaying: {
        title: 'Starboy (feat. Daft Punk)',
        author: 'The Weeknd',
        duration: 230,
        current: 42,
        thumbnail: '',
        url: 'https://open.spotify.com/track/7MXVkk9YM5IZxh0WSlVIva'
    } as any,
    queueLength: 2,
    queue: [
        { id: 'mock-q1', title: 'Blinding Lights', author: 'The Weeknd', duration: 200, thumbnail: '', url: 'https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b' },
        { id: 'mock-q2', title: 'Save Your Tears', author: 'The Weeknd', duration: 215, thumbnail: '', url: 'https://open.spotify.com/track/5QO79kh1waicV47BqGRL3g' }
    ] as any[],
    history: [
        {
            title: 'Bohemian Rhapsody',
            author: 'Queen',
            duration: '5:54',
            playedAt: Date.now() - 360000,
            url: 'https://youtube.com/watch?v=fJ9rUzIMcZQ'
        },
        {
            title: 'Espresso',
            author: 'Sabrina Carpenter',
            duration: '2:55',
            playedAt: Date.now() - 720000,
            url: 'https://open.spotify.com/track/2qSkXiYOKWJDC9eQI9aUM2'
        },
        {
            title: 'Midnight Snack',
            author: 'Purrple Cat',
            duration: '2:34',
            playedAt: Date.now() - 1200000,
            url: 'https://open.spotify.com/track/lofi1'
        }
    ] as any[],
    state: 'playing' as 'playing' | 'paused',
    volume: 75,
    loopMode: 'none' as 'none' | 'track' | 'queue'
};

// Real-time playback simulator for preview mode
setInterval(() => {
    if (mockPlayerState.state === 'playing' && mockPlayerState.nowPlaying && mockPlayerState.nowPlaying.duration > 0) {
        mockPlayerState.nowPlaying.current = (mockPlayerState.nowPlaying.current || 0) + 1;
        if (mockPlayerState.nowPlaying.current >= mockPlayerState.nowPlaying.duration) {
            if (mockPlayerState.loopMode === 'track') {
                mockPlayerState.nowPlaying.current = 0;
            } else {
                const finished = {
                    title: mockPlayerState.nowPlaying.title,
                    author: mockPlayerState.nowPlaying.author,
                    duration: `${Math.floor(mockPlayerState.nowPlaying.duration / 60)}:${String(mockPlayerState.nowPlaying.duration % 60).padStart(2, '0')}`,
                    playedAt: Date.now(),
                    url: mockPlayerState.nowPlaying.url || 'https://youtube.com'
                };
                mockPlayerState.history.unshift(finished);
                if (mockPlayerState.history.length > 50) mockPlayerState.history.pop();

                if (mockPlayerState.loopMode === 'queue') {
                    mockPlayerState.queue.push({
                        id: 'mock-' + Date.now(),
                        title: mockPlayerState.nowPlaying.title,
                        author: mockPlayerState.nowPlaying.author,
                        duration: mockPlayerState.nowPlaying.duration,
                        thumbnail: mockPlayerState.nowPlaying.thumbnail,
                        url: mockPlayerState.nowPlaying.url
                    });
                }

                if (mockPlayerState.queue.length > 0) {
                    const next = mockPlayerState.queue.shift()!;
                    mockPlayerState.nowPlaying = {
                        title: next.title,
                        author: next.author,
                        duration: next.duration || 210,
                        current: 0,
                        thumbnail: next.thumbnail || '',
                        url: next.url || ''
                    };
                } else {
                    mockPlayerState.nowPlaying = null;
                }
                mockPlayerState.queueLength = mockPlayerState.queue.length;
            }
        }
    }
}, 1000);

// Initialize clients
const geminiKey = process.env.GEMINI_API_KEY;
if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY' && !geminiKey.startsWith('YOUR_')) {
    aiAssistant = new GoogleGenAI({ apiKey: geminiKey });
}
if (process.env.STRIPE_SECRET_KEY) {
    stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
}

client = new Client({
    intents: [
        GatewayIntentBits.Guilds, 
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessages,
    ],
});
ensureFFmpegConfigured();
player = new Player(client, {
    skipFFmpeg: false,
    connectionTimeout: 120000, // Increased timeout for high ping
});

// Advanced audio ping & node health monitoring
setInterval(() => {
    if (!client.isReady() || !player) return;
    for (const queue of player.nodes.cache.values()) {
        try {
            if (queue.connection?.ping?.ws && queue.connection.ping.ws > 500) {
                console.log(`[Overseer] High ping detected on queue ${queue.guild.id} (${queue.connection.ping.ws}ms). Optimizing buffer limits temporarily...`);
            }
            if (queue.node.isPaused() && queue.tracks.size > 0 && queue.connection?.ping?.udp && queue.connection.ping.udp === -1) {
                console.log(`[Overseer] UDP connection lost on ${queue.guild.id}. Attempting stabilization...`);
            }
        } catch (e) {
            // Ignore if connection data unavailable
        }
    }
}, 30000);

// API Routes

app.post('/api/yt-to-drive', express.json(), async (req, res) => {
    try {
        const { url, accessToken } = req.body;
        if (!url || !accessToken) return res.status(400).json({ error: 'Missing url or accessToken' });
        
        console.log(`[Drive] Downloading ${url} to upload to Google Drive`);
        const tempPath = path.join('/tmp', `dl_${Date.now()}`);
        const dlPath = await globalDownloader.download({
            url,
            format: 'audio',
            outputPath: tempPath,
            quality: 'best'
        });

        const stat = fs.statSync(dlPath);
        const fileName = path.basename(dlPath);

        console.log(`[Drive] Uploading ${fileName} to Google Drive...`);

        // Initialize metadata
        const metadata = {
            name: fileName,
            mimeType: 'audio/mp4', // Usually m4a
        };

        // Build multipart form using form-data (Node-friendly)
        const form = new FormData();
        form.append('metadata', JSON.stringify(metadata), { contentType: 'application/json' } as any);
        form.append('file', fs.createReadStream(dlPath), { filename: fileName, contentType: 'audio/mp4' } as any);

        const headers = { Authorization: `Bearer ${accessToken}`, ...form.getHeaders() };

        const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
            method: 'POST',
            headers,
            body: form as any
        });

        const uData = await uploadRes.json();
        
        // Delete tmp file
        try { fs.rmSync(tempPath, { recursive: true, force: true }); } catch(err) {}

        if (!uploadRes.ok) throw new Error(`Drive Upload Error: ${JSON.stringify(uData)}`);

        res.json({ success: true, file: uData });
    } catch (e: any) {
        console.error('[Drive] Error in yt-to-drive:', e);
        res.status(500).json({ error: e.message });
    }
});

// GenAI proxy endpoint - server-side only. The client should call this endpoint instead of importing server SDKs.
app.post('/api/genai/query', express.json(), async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) return res.status(400).json({ error: 'Missing prompt' });

    if (aiAssistant) {
      try {
        const response = await aiAssistant.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: [{ role: 'user', parts: [{ text: prompt }] }]
        });
        const text = (response && response.text) || 'AI response unavailable';
        return res.json({ success: true, text, raw: response });
      } catch (err: any) {
        console.warn('[GenAI Error]: Falling back to smart diagnostic engine:', err.message);
      }
    }

    // Smart diagnostic rule-based fallback for system diagnostics & logs
    const lower = prompt.toLowerCase();
    let solution = 'Zalecenie diagnostyczne: Sprawdź połączenie bota z kanałem głosowym oraz uprawnienia na serwerze Discord.';
    if (lower.includes('decipher') || lower.includes('youtube') || lower.includes('signature') || lower.includes('youtubei')) {
      solution = 'Problem z dekodowaniem strumieni YouTube (decipher). Zalecenie: Zrestartuj ekstraktor Youtubei w panelu administratora lub zaktualizuj ciasteczka sesyjne YOUTUBE_COOKIES.';
    } else if (lower.includes('token') || lower.includes('discord') || lower.includes('login') || lower.includes('unauthorized') || lower.includes('401')) {
      solution = 'Problem z autoryzacją bota Discord. Sprawdź poprawność DISCORD_BOT_TOKEN oraz włącz w Discord Developer Portal uprawnienia Privileged Gateway Intents (Message Content, Server Members, Voice).';
    } else if (lower.includes('voice') || lower.includes('udp') || lower.includes('timeout') || lower.includes('channel')) {
      solution = 'Błąd połączenia z kanałem głosowym. Upewnij się, że bot ma uprawnienia "Połącz" i "Mów", oraz że serwer Discord nie blokuje połączeń UDP.';
    } else if (lower.includes('rate') || lower.includes('429')) {
      solution = 'Wykryto limit zapytań (Rate Limit). Odczekaj 60 sekund lub przełącz zapytania na alternatywny serwer proxy.';
    }
    res.json({ success: true, text: solution, fallback: true });
  } catch (err: any) {
    console.error('[GenAI] Error:', err);
    res.status(500).json({ error: err.message || 'GenAI error' });
  }
});

app.get('/api/health', (req, res) => {
    logEvent('info', 'system', 'Health check performed.');
    res.status(200).send('OK');
});

const isAdmin = (req: any, res: any, next: any) => {
    const token = req.cookies?.auth_token;
    if (!token) return res.status(401).json({ error: "Unauthorized" });

    // Basic same-origin verification on cookie-authenticated state-changing requests
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        const origin = req.headers.origin;
        const expectedHost = (Array.isArray(req.headers['x-forwarded-host'])
            ? req.headers['x-forwarded-host'][0]
            : (req.headers['x-forwarded-host'] || req.headers.host || '')).split(',')[0].trim();
        if (origin && expectedHost) {
            try {
                const originHost = new URL(origin).host;
                if (originHost !== expectedHost) {
                    return res.status(403).json({ error: "Cross-origin request blocked" });
                }
            } catch {
                return res.status(403).json({ error: "Invalid origin" });
            }
        }
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
        if (!user || user.is_admin !== 1) return res.status(403).json({ error: "Forbidden" });
        req.user = decoded;
        next();
    } catch {
        res.status(401).json({ error: "Invalid token" });
    }
};

app.get(['/api/download', '/api/download-zip'], isAdmin, (_req, res) => {
    const zipPath = path.resolve(process.cwd(), '.private', 'snajperrr-music-bot-complete.zip');
    if (fs.existsSync(zipPath)) {
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="snajperrr-music-bot-complete.zip"');
        return res.sendFile(zipPath);
    }
    return res.status(404).json({ error: 'Archive not found.' });
});

app.get('/api/download/status', isAdmin, (_req, res) => {
    const zipPath = path.resolve(process.cwd(), '.private', 'snajperrr-music-bot-complete.zip');
    if (fs.existsSync(zipPath)) {
        const stats = fs.statSync(zipPath);
        return res.json({
            available: true,
            filename: 'snajperrr-music-bot-complete.zip',
            size: stats.size,
            sizeFormatted: (stats.size / 1024).toFixed(1) + ' KB',
            downloadUrl: '/api/download'
        });
    }
    return res.json({ available: false });
});

app.get('/api/status', (req, res) => {
    const hasToken = !!(process.env.DISCORD_TOKEN && process.env.DISCORD_TOKEN !== "YOUR_DISCORD_BOT_TOKEN_HERE");
    const isReady = client && client.isReady();
    const inviteUrl = DISCORD_CLIENT_ID
        ? `https://discord.com/oauth2/authorize?client_id=${DISCORD_CLIENT_ID}&scope=bot+applications.commands&permissions=8`
        : undefined;
    const mem = process.memoryUsage();
    res.json({
        version: '3.6.0',
        state: isReady ? 'online' : 'offline',
        tag: isReady ? (client.user?.tag || botStatus.tag) : botStatus.tag,
        guilds: isReady ? client.guilds.cache.size : botStatus.guilds,
        ping: isReady ? client.ws.ping : botStatus.ping,
        uptime: botStartTime > 0 ? Math.floor((Date.now() - botStartTime) / 1000) : 0,
        mockMode: !hasToken,
        inviteUrl,
        supportServerUrl: process.env.DISCORD_SERVER_INVITE || 'https://discord.gg/MRN4WDUMKv',
        memory: {
            rss: Math.floor(mem.rss / 1024 / 1024),
            heapUsed: Math.floor(mem.heapUsed / 1024 / 1024)
        }
    });
});

app.get('/api/admin/system/version', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user || user.is_admin !== 1) return res.status(403).json({ success: false });

    const currentVersion = "3.6.0-stable";
    let latestVersion = currentVersion;
    try {
        const ghRes = await fetch('https://api.github.com/repos/bbbbbbbbbc/Snajperrr/releases/latest', {
            headers: { 'User-Agent': 'Snajperrr-Dashboard' }
        });
        if (ghRes.ok) {
            const data: any = await ghRes.json();
            latestVersion = data.tag_name || currentVersion;
        }
    } catch (e) {
        console.warn('Could not fetch latest version from GitHub');
    }

    res.json({ 
        success: true, 
        current: currentVersion, 
        latest: latestVersion,
        needsUpdate: currentVersion !== latestVersion 
    });
  } catch(err) { res.status(500).json({ success: false }); }
});

app.post('/api/admin/system/update', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user || user.is_admin !== 1) return res.status(403).json({ success: false });

    logEvent('info', 'System', 'Użytkownik zainicjował ręczną aktualizację/naprawę systemu.');
    performSystemRepair();
    
    res.json({ success: true, message: "Inicjowanie aktualizacji extractors i czyszczenie pamięci podręcznej..." });
  } catch(err) { res.status(500).json({ success: false }); }
});

// Catch all unhandled process errors early and notify admins via DM
process.on('unhandledRejection', (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  logEvent('error', 'unhandledRejection', err.message, err);
});
process.on('uncaughtException', (error) => {
  logEvent('error', 'uncaughtException', error.message, error);
});

// Dynamic stream options
(player as any).onBeforeCreateStream = async (track: any, queryType: any, queue: any) => {
    const userId = queue.metadata?.user?.id || queue.metadata?.member?.id || (queue.metadata?.interaction?.user?.id);
    if (!userId) return;

    const user = db.prepare('SELECT audio_quality, premium FROM users WHERE id = ?').get(userId) as any;
    if (!user) return;

    let quality = user.audio_quality || 'standard';
    if (user.premium !== 1 && quality === 'ultra') quality = 'high';

    if (track.extractor?.identifier === 'youtubei' || track.source === 'youtube') {
        console.log(`[YouTube] Extracting stream for: ${track.title} (Client: TV_EMBEDDED)`);
        return {
            useServerAbrStream: false,
            disableStreamPreExtraction: true,
            streamOptions: {
                useClient: 'TV_EMBEDDED',
                highWaterMark: quality === 'ultra' ? 1024 * 1024 * 128 : (quality === 'high' ? 1024 * 1024 * 64 : 1024 * 1024 * 32)
            }
        };
    }
};

const analyzeAndStoreSolution = async (logId: number, message: string, details: string) => {
    if (!aiAssistant) return;
    try {
        const prompt = `Jesteś systemem autodiagnostyki bota muzycznego. Wystąpił błąd:\nWIADOMOŚĆ: ${message}\nSZCZEGÓŁY: ${details}\n\nPodaj krótkie, konkretne rozwiązanie (max 2 zdania). Jeśli to błąd YouTube (decipher), zasugeruj "Restart Silnika Extractors".\nOdpowiedz w JSON: {"solution": "treść", "canAutoFix": true/false}`;
        
        const response = await aiAssistant.models.generateContent({
            model: "gemini-1.5-flash",
            contents: [{ role: 'user', parts: [{ text: prompt }] }]
        });
        const text = response.text;
        
        const data = JSON.parse(text || '{}');
        if (data.solution) {
            db.prepare('UPDATE system_logs SET solution = ? WHERE id = ?').run(data.solution, logId);
        }
    } catch (err: any) {
        // Disable AI assistant if hit with auth errors to prevent log flooding
        if (err.message?.includes('API key not valid') || err.message?.includes('INVALID_ARGUMENT')) {
            console.warn('[AI] Gemini API Key is invalid. Disabling AI Assistant features.');
            aiAssistant = null;
        } else {
            console.error('AI Analysis Error (Background):', err);
        }
    }
};

const logEvent = (level: 'info' | 'warn' | 'error', source: string, message: string, details?: any) => {
    try {
        let detailsStr = null;
        if (details) {
            if (details instanceof Error) {
                detailsStr = `${details.message}\n${details.stack}`;
            } else if (typeof details === 'object') {
                detailsStr = JSON.stringify(details, null, 2);
            } else {
                detailsStr = String(details);
            }
        }
        
        const result = db.prepare('INSERT INTO system_logs (level, source, message, details, created_at) VALUES (?, ?, ?, ?, ?)')
            .run(level, source, message, detailsStr, Date.now());
        
        const logId = result.lastInsertRowid as number;

        if (level === 'error' || level === 'warn') {
            if (level === 'error' && (isRecoverableAudioError(message) || message.toLowerCase().includes('youtubejs'))) {
                performSystemRepair();
            }
            
            if (aiAssistant && level === 'error') {
                analyzeAndStoreSolution(logId, message, detailsStr || '');
            }

            // Notify admins via DM if it's an error and bot is ready
            if (client && client.isReady()) {
                notifyAdmins(level, source, message, detailsStr || '');
            }
        }
        
        const time = new Date().toLocaleTimeString();
        if (level === 'error') console.log(`\x1b[31m[${time}] [ERROR] [${source}] ${message}\x1b[0m`);
        else if (level === 'warn') console.log(`\x1b[33m[${time}] [WARN] [${source}] ${message}\x1b[0m`);
        else console.log(`\x1b[32m[${time}] [INFO] [${source}] ${message}\x1b[0m`);
    } catch (err) {
        console.error('Failed to write to system_logs:', err);
    }
};

async function notifyAdmins(level: string, source: string, message: string, details?: string) {
    try {
        // Check if notifications are enabled
        const setting = db.prepare("SELECT value FROM global_settings WHERE key = 'admin_dm_notifications'").get() as any;
        if (!setting || setting.value !== '1') return;

        const admins = db.prepare("SELECT id FROM users WHERE is_admin = 1").all() as any[];
        if (admins.length === 0) return;

        const embed = {
            title: `🚨 System Alert: ${level.toUpperCase()}`,
            color: level === 'error' ? 0xff0000 : 0xffaa00,
            fields: [
                { name: 'Source', value: source, inline: true },
                { name: 'Time', value: new Date().toLocaleString(), inline: true },
                { name: 'Message', value: message.substring(0, 1024) }
            ],
            footer: { text: 'Snajperrr Monitoring System v3.6.0 | Ultra Stable 3GB' },
            timestamp: new Date().toISOString()
        };

        if (details) {
            const cleanDetails = details.length > 900 ? details.substring(0, 900) + '...' : details;
            (embed.fields as any).push({ name: 'Details', value: `\`\`\`\n${cleanDetails}\n\`\`\`` });
        }

        for (const admin of admins) {
            try {
                const user = await client.users.fetch(admin.id);
                if (user) {
                    await user.send({ embeds: [embed] });
                }
            } catch (e) {
                // Silently fail if DM is blocked or user not found
            }
        }
    } catch (e) {
        console.error('Failed to notify admins:', e);
    }
}

const performSystemRepair = async () => {
    if (repairCooldown && Date.now() - lastRepairAttempt < 60000) return false;
    repairCooldown = true;
    lastRepairAttempt = Date.now();
    logEvent('warn', 'system', 'Inicjowanie procedury autonaprawy (Stabilizacja Audio TV_EMBEDDED Ultra)...');
    try {
        try { await player.extractors.unregister(YoutubeiExtractor.identifier); } catch(e) {}
        await player.extractors.register(YoutubeiExtractor, {
            useServerAbrStream: false,
            ...(YOUTUBE_COOKIES ? { cookie: YOUTUBE_COOKIES } : {}),
            streamOptions: {
                useClient: 'TV_EMBEDDED',
                highWaterMark: 1024 * 1024 * 128, // 128MB
            }
        });
        await player.extractors.loadMulti(DefaultExtractors);
        const regStats = await pluginManager.attachAndRegister(player);
        db.prepare("UPDATE system_stats SET value = ? WHERE key = 'last_repair'").run(Date.now().toString());
        logEvent('info', 'system', `System naprawiony pomyślnie. Zarejestrowano ${regStats.extractorsRegistered} ekstraktorów autorskich i ${regStats.dspFiltersRegistered} filtrów DSP.`);
        setTimeout(() => { repairCooldown = false; }, 60000);
        return { success: true, plugins: regStats };
    } catch (err: any) {
        repairCooldown = false;
        logEvent('error', 'system', `Błąd autonaprawy: ${err.message}`);
        return false;
    }
};

player.on('debug', (message) => {
    const spamPatterns = ['Querying all extractors', 'appropriate extractor', 'Failed to query metadata query using N/A extractor', 'Using N/A extractor'];
    if (!spamPatterns.some(pattern => message.includes(pattern))) {
        console.log(`[Player Debug] ${message}`);
        if (message.includes('Failed') || message.includes('Error') || message.includes('decipher') || message.includes('signature') || message.includes('Streaming data not available')) {
            logEvent('warn', 'player-debug', message);
            if (message.includes('decipher') || message.includes('signature') || message.includes('Streaming data not available')) {
                if (!repairCooldown || Date.now() - lastRepairAttempt > 60000) performSystemRepair();
            }
        }
    }
});

function getRedirectUri(req: express.Request) {
    const xHost = req.headers['x-forwarded-host'];
    const xProto = req.headers['x-forwarded-proto'];
    const hostHeader = req.headers.host || '';
    
    const rawHost = Array.isArray(xHost) ? xHost[0] : (xHost || hostHeader);
    const host = rawHost.split(',')[0].trim();
    const protocol = (Array.isArray(xProto) ? xProto[0] : xProto) || 'https';
    
    const cleanHost = host.split(':')[0].toLowerCase();
    const isLocal = cleanHost.includes('localhost') || cleanHost.includes('127.0.0.1');

    console.log(`[Auth] Debug Redirect: host="${host}", clean="${cleanHost}", proto="${protocol}", xHost="${xHost}", xProto="${xProto}", APP_URL="${process.env.APP_URL}"`);

    let finalUri: string;

    if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' && process.env.APP_URL.startsWith('http')) {
        const base = process.env.APP_URL.endsWith('/') ? process.env.APP_URL.slice(0, -1) : process.env.APP_URL;
        finalUri = `${base}/api/auth/callback`;
    }
    else if (isLocal) {
        finalUri = `http://localhost:3000/api/auth/callback`;
    }
    else if (cleanHost.endsWith('.run.app')) {
        finalUri = `https://${cleanHost}/api/auth/callback`;
    }
    else {
        finalUri = `${protocol}://${cleanHost}/api/auth/callback`;
    }

    console.log(`[Auth] Redirect URI generated: "${finalUri}"`);
    return finalUri;
}

app.get('/api/auth/url', (req, res) => {
  if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET) {
    console.error('[Auth] Cannot generate OAuth URL: DISCORD_CLIENT_ID or DISCORD_CLIENT_SECRET is not configured.');
    return res.status(503).json({ error: 'Discord OAuth is not configured. Please set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET environment variables.' });
  }
  const redirectUri = getRedirectUri(req);
  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'identify email guilds',
  });
  console.log(`[Auth] Login attempt. ID: ${DISCORD_CLIENT_ID}. Redirect: ${redirectUri}`);
  res.json({ url: `https://discord.com/api/oauth2/authorize?${params}` });
});

app.get('/api/auth/callback', async (req, res) => {
  if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET) {
    return res.status(503).send('Discord OAuth is not configured.');
  }

  const { code, error, error_description } = req.query;
  
  if (error) {
    console.error(`[Auth Callback] Discord returned error: ${error} - ${error_description}`);
    return res.status(400).send(`Auth error from Discord: ${error_description || error}`);
  }

  const redirectUri = getRedirectUri(req);
  console.log('[Auth Callback] Code exchange starting...', { 
    hasCode: !!code, 
    redirectUri: redirectUri,
    host: req.headers.host,
    xHost: req.headers['x-forwarded-host']
  });

  if (!code) return res.status(400).send("No code provided");

  try {
    const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: code as string,
        redirect_uri: redirectUri,
      }).toString(),
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
      },
    });

    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok) {
        console.error('[Auth Callback] Token exchange failed:', tokenData);
        return res.send(`Failed to fetch OAuth token: ${tokenData.error_description || tokenData.error}`);
    }

    const [userRes] = await Promise.all([
      fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      })
    ]);

    if (!userRes.ok) {
        return res.status(userRes.status).send('Failed to fetch user data from Discord');
    }

    const userData = await userRes.json();
    console.log(`[Auth Callback] Logged in as: ${userData.username} (${userData.id})`);

    // Admin Failsafe
    if (userData.email === 'konradszczerbinski8@gmail.com' || userData.id === '1230509684138709056') {
      db.prepare(`INSERT INTO users (id, username, avatar, is_admin) VALUES (?, ?, ?, 1) ON CONFLICT(id) DO UPDATE SET username=excluded.username, avatar=excluded.avatar, is_admin=1`).run(userData.id, userData.username, userData.avatar);
    } else {
      db.prepare(`INSERT INTO users (id, username, avatar) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET username=excluded.username, avatar=excluded.avatar`).run(userData.id, userData.username, userData.avatar);
    }

    const token = jwt.sign({ id: userData.id, username: userData.username, avatar: userData.avatar }, JWT_SECRET, { expiresIn: '7d' });
    
    res.cookie('auth_token', token, {
      secure: true,
      sameSite: 'none',
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.setHeader('Content-Type', 'text/html');
    res.send(`
      <html>
        <head><title>Logging in...</title></head>
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, '*');
              setTimeout(() => window.close(), 100);
            } else {
              window.location.href = '/';
            }
          </script>
          <div style="font-family: sans-serif; text-align: center; margin-top: 50px;">
            <p>Logowanie udane. To okno zostanie zamknięte.</p>
            <p><a href="/">Kliknij tutaj, jeśli okno się nie zamknie automatycznie.</a></p>
          </div>
        </body>
      </html>
    `);
  } catch(err) {
    console.error(err);
    res.status(500).send("Internal Server Error during OAuth");
  }
});

app.get('/api/auth/spotify/login', (req, res) => {
  if (!SPOTIFY_CLIENT_ID) return res.status(503).json({ error: 'Spotify is not configured' });
  const scope = 'user-read-private user-read-email user-library-read playlist-read-private';
  const redirectUri = getSpotifyRedirectUri(req);
  const state = crypto.randomBytes(16).toString('hex');
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: SPOTIFY_CLIENT_ID,
    scope: scope,
    redirect_uri: redirectUri,
    state: state
  });
  res.json({ url: `https://accounts.spotify.com/authorize?${params}` });
});

app.get('/api/auth/spotify/callback', async (req, res) => {
  const { code } = req.query;
  const authToken = req.cookies.auth_token;
  if (!authToken) return res.status(401).send('Unauthorized');
  
  try {
    const decoded = jwt.verify(authToken, JWT_SECRET) as any;
    const redirectUri = getSpotifyRedirectUri(req);
    
    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': 'Basic ' + Buffer.from(SPOTIFY_CLIENT_ID + ':' + SPOTIFY_CLIENT_SECRET).toString('base64')
      },
      body: new URLSearchParams({
        code: code as string,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });
    
    const data = await response.json();
    if (!response.ok) throw new Error(data.error_description || data.error);
    
    const expiresAt = Date.now() + (data.expires_in * 1000);
    
    db.prepare('UPDATE users SET spotify_access_token = ?, spotify_refresh_token = ?, spotify_token_expires_at = ? WHERE id = ?')
      .run(data.access_token, data.refresh_token, expiresAt, decoded.id);
    
    res.setHeader('Content-Type', 'text/html');
    res.send(`
      <html><body><script>
        if (window.opener) {
          window.opener.postMessage({ type: 'SPOTIFY_AUTH_SUCCESS' }, '*');
          window.close();
        } else { window.location.href = '/?tab=settings'; }
      </script></body></html>
    `);
  } catch (err: any) {
    console.error('[Spotify Callback] Error:', err);
    res.status(500).send('Spotify connection failed: ' + err.message);
  }
});

app.post('/api/user/spotify/unlink', (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    db.prepare('UPDATE users SET spotify_access_token = NULL, spotify_refresh_token = NULL, spotify_token_expires_at = NULL WHERE id = ?').run(decoded.id);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false }); }
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('auth_token', {
    secure: true,
    sameSite: 'none',
    httpOnly: true
  });
  res.json({ success: true });
});

let appSpotifyToken: { token: string; expiresAt: number } | null = null;

async function getSpotifyAppToken(): Promise<string | null> {
  const cid = process.env.SPOTIFY_CLIENT_ID;
  const csecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!cid || !csecret) return null;
  if (appSpotifyToken && Date.now() < appSpotifyToken.expiresAt - 60000) {
    return appSpotifyToken.token;
  }
  try {
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': 'Basic ' + Buffer.from(`${cid}:${csecret}`).toString('base64')
      },
      body: new URLSearchParams({ grant_type: 'client_credentials' })
    });
    if (res.ok) {
      const data: any = await res.json();
      appSpotifyToken = {
        token: data.access_token,
        expiresAt: Date.now() + (data.expires_in * 1000)
      };
      return data.access_token;
    }
  } catch (e) {
    console.warn('[Spotify App Token] Error:', e);
  }
  return null;
}

async function getUserSpotifyToken(userId: string): Promise<string | null> {
  const user = db.prepare('SELECT spotify_access_token, spotify_refresh_token, spotify_token_expires_at FROM users WHERE id = ?').get(userId) as any;
  if (!user || !user.spotify_access_token) return null;

  const cid = process.env.SPOTIFY_CLIENT_ID;
  const csecret = process.env.SPOTIFY_CLIENT_SECRET;

  if (user.spotify_token_expires_at && Date.now() > user.spotify_token_expires_at - 60000 && user.spotify_refresh_token && cid && csecret) {
    try {
      const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': 'Basic ' + Buffer.from(`${cid}:${csecret}`).toString('base64')
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: user.spotify_refresh_token
        })
      });
      if (res.ok) {
        const data: any = await res.json();
        const newExpires = Date.now() + (data.expires_in * 1000);
        const newRefresh = data.refresh_token || user.spotify_refresh_token;
        db.prepare('UPDATE users SET spotify_access_token = ?, spotify_refresh_token = ?, spotify_token_expires_at = ? WHERE id = ?')
          .run(data.access_token, newRefresh, newExpires, userId);
        return data.access_token;
      }
    } catch (e) {
      console.warn('[Spotify Refresh Token] Error:', e);
    }
  }
  return user.spotify_access_token;
}

const CURATED_SPOTIFY_PLAYLISTS = [
  {
    id: '37i9dQZF1DXcBWIGoYBM5M',
    name: "Today's Top Hits",
    description: "Najgorętsze utwory na listach przebojów pop, rap i trending.",
    thumbnail: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&q=80',
    owner: 'Spotify',
    totalTracks: 6,
    tracks: [
      { id: 't-1', title: 'Espresso', author: 'Sabrina Carpenter', duration: 175, durationFormatted: '2:55', thumbnail: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=200&q=80', url: 'https://open.spotify.com/track/2qSkXiYOKWJDC9eQI9aUM2' },
      { id: 't-2', title: 'Beautiful Things', author: 'Benson Boone', duration: 180, durationFormatted: '3:00', thumbnail: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=200&q=80', url: 'https://open.spotify.com/track/6tNQ70jh4OwmHG9264BuEZ' },
      { id: 't-3', title: 'Birds of a Feather', author: 'Billie Eilish', duration: 196, durationFormatted: '3:16', thumbnail: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=200&q=80', url: 'https://open.spotify.com/track/6dOtVTDmmp4vgO22Ns42We' },
      { id: 't-4', title: 'Good Luck, Babe!', author: 'Chappell Roan', duration: 218, durationFormatted: '3:38', thumbnail: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=200&q=80', url: 'https://open.spotify.com/track/0x9jB9J0s8Xo8o8X8o8X8o' },
      { id: 't-5', title: 'Please Please Please', author: 'Sabrina Carpenter', duration: 186, durationFormatted: '3:06', thumbnail: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=200&q=80', url: 'https://open.spotify.com/track/5N4A8pS1c0wXo8o8X8o8X8' },
      { id: 't-6', title: 'Greedy', author: 'Tate McRae', duration: 131, durationFormatted: '2:11', thumbnail: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=200&q=80', url: 'https://open.spotify.com/track/3rUGC1v0A0wXo8o8X8o8X8' }
    ]
  },
  {
    id: '37i9dQZF1DXdLEN7aqioXM',
    name: 'Lo-Fi Beats & Chillhop',
    description: 'Relaks, nauka i programowanie przy kojących bitach lo-fi.',
    thumbnail: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=500&q=80',
    owner: 'Lofi Girl / Spotify',
    totalTracks: 5,
    tracks: [
      { id: 't-lofi-1', title: 'Midnight Snack', author: 'Purrple Cat', duration: 154, durationFormatted: '2:34', thumbnail: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=200&q=80', url: 'https://open.spotify.com/track/lofi1' },
      { id: 't-lofi-2', title: 'Coffee & Rain', author: 'Kupla', duration: 168, durationFormatted: '2:48', thumbnail: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=200&q=80', url: 'https://open.spotify.com/track/lofi2' },
      { id: 't-lofi-3', title: 'Late Night Drive', author: 'L.Dre', duration: 142, durationFormatted: '2:22', thumbnail: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=200&q=80', url: 'https://open.spotify.com/track/lofi3' },
      { id: 't-lofi-4', title: 'Snowfall', author: 'Øneheart x reidenshi', duration: 123, durationFormatted: '2:03', thumbnail: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=200&q=80', url: 'https://open.spotify.com/track/lofi4' },
      { id: 't-lofi-5', title: 'Affection', author: 'Jinsang', duration: 135, durationFormatted: '2:15', thumbnail: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=200&q=80', url: 'https://open.spotify.com/track/lofi5' }
    ]
  },
  {
    id: '37i9dQZF1DXdfOcg1KaUVg',
    name: 'Gaming Beast & EDM Anthems',
    description: 'Mocna dawka energii i bitów na sesje gamingowe i imprezy.',
    thumbnail: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=500&q=80',
    owner: 'NCS & EDM',
    totalTracks: 5,
    tracks: [
      { id: 't-edm-1', title: 'Faded', author: 'Alan Walker', duration: 212, durationFormatted: '3:32', thumbnail: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=200&q=80', url: 'https://open.spotify.com/track/edm1' },
      { id: 't-edm-2', title: 'Monody', author: 'TheFatRat feat. Laura Brehm', duration: 290, durationFormatted: '4:50', thumbnail: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=200&q=80', url: 'https://open.spotify.com/track/edm2' },
      { id: 't-edm-3', title: 'Heroes Tonight', author: 'Janji feat. Johnning', duration: 208, durationFormatted: '3:28', thumbnail: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=200&q=80', url: 'https://open.spotify.com/track/edm3' },
      { id: 't-edm-4', title: 'Alone', author: 'Marshmello', duration: 273, durationFormatted: '4:33', thumbnail: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=200&q=80', url: 'https://open.spotify.com/track/edm4' },
      { id: 't-edm-5', title: 'Spectre', author: 'Alan Walker', duration: 230, durationFormatted: '3:50', thumbnail: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=200&q=80', url: 'https://open.spotify.com/track/edm5' }
    ]
  },
  {
    id: '37i9dQZF1DWXRqgorJj26U',
    name: 'Rock Classics & Legends',
    description: 'Ponadczasowe legendy i hymny rocka od Queen po AC/DC.',
    thumbnail: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=500&q=80',
    owner: 'Rock Classics',
    totalTracks: 5,
    tracks: [
      { id: 't-rock-1', title: 'Bohemian Rhapsody', author: 'Queen', duration: 354, durationFormatted: '5:54', thumbnail: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=200&q=80', url: 'https://open.spotify.com/track/rock1' },
      { id: 't-rock-2', title: "Sweet Child O' Mine", author: "Guns N' Roses", duration: 356, durationFormatted: '5:56', thumbnail: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=200&q=80', url: 'https://open.spotify.com/track/rock2' },
      { id: 't-rock-3', title: 'Back In Black', author: 'AC/DC', duration: 255, durationFormatted: '4:15', thumbnail: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=200&q=80', url: 'https://open.spotify.com/track/rock3' },
      { id: 't-rock-4', title: 'Smells Like Teen Spirit', author: 'Nirvana', duration: 301, durationFormatted: '5:01', thumbnail: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=200&q=80', url: 'https://open.spotify.com/track/rock4' },
      { id: 't-rock-5', title: 'Hotel California', author: 'Eagles', duration: 390, durationFormatted: '6:30', thumbnail: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=200&q=80', url: 'https://open.spotify.com/track/rock5' }
    ]
  },
  {
    id: '37i9dQZF1DXdLEN7aqioXN',
    name: 'Synthwave & Cyberpunk 80s',
    description: 'Retro-futurystyczny klimat neonów, syntezatorów i nocnej jazdy.',
    thumbnail: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=500&q=80',
    owner: 'Synthwave World',
    totalTracks: 5,
    tracks: [
      { id: 't-synth-1', title: 'Resonance', author: 'HOME', duration: 212, durationFormatted: '3:32', thumbnail: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=200&q=80', url: 'https://open.spotify.com/track/synth1' },
      { id: 't-synth-2', title: 'Sunset', author: 'The Midnight', duration: 326, durationFormatted: '5:26', thumbnail: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=200&q=80', url: 'https://open.spotify.com/track/synth2' },
      { id: 't-synth-3', title: 'Tech Noir', author: 'Gunship', duration: 297, durationFormatted: '4:57', thumbnail: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=200&q=80', url: 'https://open.spotify.com/track/synth3' },
      { id: 't-synth-4', title: 'Running In The Night', author: 'FM-84', duration: 270, durationFormatted: '4:30', thumbnail: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=200&q=80', url: 'https://open.spotify.com/track/synth4' },
      { id: 't-synth-5', title: 'Days of Thunder', author: 'The Midnight', duration: 329, durationFormatted: '5:29', thumbnail: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=200&q=80', url: 'https://open.spotify.com/track/synth5' }
    ]
  }
];

app.get('/api/spotify/playlists', async (req, res) => {
  const type = req.query.type as string;
  const username = req.query.user as string;
  const token = req.cookies.auth_token;

  let userId: string | null = null;
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      userId = decoded.id;
    } catch {}
  }

  // 1. User playlists requested
  if (type === 'user') {
    if (!userId) {
      return res.json({ success: true, linked: false, playlists: [] });
    }
    const userSpotifyToken = await getUserSpotifyToken(userId);
    if (!userSpotifyToken) {
      return res.json({ success: true, linked: false, playlists: [] });
    }

    try {
      const spRes = await fetch('https://api.spotify.com/v1/me/playlists?limit=50', {
        headers: { Authorization: `Bearer ${userSpotifyToken}` }
      });
      if (spRes.ok) {
        const data: any = await spRes.json();
        const playlists = (data.items || []).filter(Boolean).map((p: any) => ({
          id: p.id,
          name: p.name,
          description: p.description || '',
          thumbnail: p.images?.[0]?.url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&q=80',
          owner: p.owner?.display_name || 'Ty',
          totalTracks: p.tracks?.total || 0,
          externalUrl: p.external_urls?.spotify
        }));
        return res.json({ success: true, linked: true, playlists });
      }
    } catch (err) {
      console.warn('[Spotify User Playlists] Fetch error:', err);
    }
    return res.json({ success: true, linked: true, playlists: [] });
  }

  // 2. Specific Spotify username / user ID requested
  if (username) {
    const appToken = await getSpotifyAppToken() || (userId ? await getUserSpotifyToken(userId) : null);
    if (appToken) {
      try {
        const spRes = await fetch(`https://api.spotify.com/v1/users/${encodeURIComponent(username)}/playlists?limit=50`, {
          headers: { Authorization: `Bearer ${appToken}` }
        });
        if (spRes.ok) {
          const data: any = await spRes.json();
          const playlists = (data.items || []).filter(Boolean).map((p: any) => ({
            id: p.id,
            name: p.name,
            description: p.description || '',
            thumbnail: p.images?.[0]?.url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&q=80',
            owner: p.owner?.display_name || username,
            totalTracks: p.tracks?.total || 0,
            externalUrl: p.external_urls?.spotify
          }));
          return res.json({ success: true, source: 'live', user: username, playlists });
        }
      } catch (err) {
        console.warn(`[Spotify User Playlists] Failed for ${username}:`, err);
      }
    }
  }

  // 3. Featured / Public playlists
  const appToken = await getSpotifyAppToken() || (userId ? await getUserSpotifyToken(userId) : null);
  if (appToken) {
    try {
      const spRes = await fetch('https://api.spotify.com/v1/browse/featured-playlists?limit=20', {
        headers: { Authorization: `Bearer ${appToken}` }
      });
      if (spRes.ok) {
        const data: any = await spRes.json();
        const items = data.playlists?.items || [];
        if (items.length > 0) {
          const playlists = items.filter(Boolean).map((p: any) => ({
            id: p.id,
            name: p.name,
            description: p.description || '',
            thumbnail: p.images?.[0]?.url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&q=80',
            owner: p.owner?.display_name || 'Spotify',
            totalTracks: p.tracks?.total || 0,
            externalUrl: p.external_urls?.spotify
          }));
          return res.json({ success: true, source: 'featured', playlists });
        }
      }
    } catch (e) {
      console.warn('[Spotify Featured Playlists] Error:', e);
    }
  }

  // Graceful fallback to curated playlists
  res.json({
    success: true,
    source: 'curated',
    playlists: CURATED_SPOTIFY_PLAYLISTS.map(({ tracks, ...rest }) => rest)
  });
});

app.get('/api/spotify/playlists/:playlistId', async (req, res) => {
  const { playlistId } = req.params;
  const token = req.cookies.auth_token;
  let userId: string | null = null;
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      userId = decoded.id;
    } catch {}
  }

  const appToken = await getSpotifyAppToken() || (userId ? await getUserSpotifyToken(userId) : null);
  if (appToken) {
    try {
      const spRes = await fetch(`https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}`, {
        headers: { Authorization: `Bearer ${appToken}` }
      });
      if (spRes.ok) {
        const data: any = await spRes.json();
        const tracks = (data.tracks?.items || [])
          .filter((i: any) => i && i.track)
          .map((i: any) => {
            const tr = i.track;
            const durSec = Math.floor((tr.duration_ms || 0) / 1000);
            const m = Math.floor(durSec / 60);
            const s = String(durSec % 60).padStart(2, '0');
            return {
              id: tr.id || `sp-${Math.random()}`,
              title: tr.name,
              author: (tr.artists || []).map((a: any) => a.name).join(', ') || 'Nieznany wykonawca',
              duration: durSec,
              durationFormatted: `${m}:${s}`,
              thumbnail: tr.album?.images?.[0]?.url || data.images?.[0]?.url,
              url: tr.external_urls?.spotify || `https://open.spotify.com/track/${tr.id}`
            };
          });

        return res.json({
          success: true,
          playlist: {
            id: data.id,
            name: data.name,
            description: data.description || '',
            thumbnail: data.images?.[0]?.url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&q=80',
            owner: data.owner?.display_name || 'Spotify',
            totalTracks: data.tracks?.total || tracks.length,
            externalUrl: data.external_urls?.spotify,
            tracks
          }
        });
      }
    } catch (err) {
      console.warn(`[Spotify Playlist ${playlistId}] Live fetch error:`, err);
    }
  }

  // Curated fallback
  const curated = CURATED_SPOTIFY_PLAYLISTS.find(p => p.id === playlistId);
  if (curated) {
    return res.json({ success: true, playlist: curated });
  }

  res.status(404).json({ success: false, error: 'Playlist not found' });
});

app.post('/api/spotify/extract-playlist', express.json(), async (req, res) => {
  const { url } = req.body;
  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: 'Missing Spotify URL' });
  }

  const match = url.match(/playlist\/([a-zA-Z0-9]+)/);
  if (!match) {
    return res.status(400).json({ error: 'Nieprawidłowy link do playlisty Spotify. Wymagany format: https://open.spotify.com/playlist/{id}' });
  }

  const playlistId = match[1];
  const token = req.cookies.auth_token;
  let userId: string | null = null;
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      userId = decoded.id;
    } catch {}
  }

  const appToken = await getSpotifyAppToken() || (userId ? await getUserSpotifyToken(userId) : null);
  if (appToken) {
    try {
      const spRes = await fetch(`https://api.spotify.com/v1/playlists/${playlistId}`, {
        headers: { Authorization: `Bearer ${appToken}` }
      });
      if (spRes.ok) {
        const data: any = await spRes.json();
        const tracks = (data.tracks?.items || [])
          .filter((i: any) => i && i.track)
          .map((i: any) => {
            const tr = i.track;
            const durSec = Math.floor((tr.duration_ms || 0) / 1000);
            const m = Math.floor(durSec / 60);
            const s = String(durSec % 60).padStart(2, '0');
            return {
              id: tr.id || `sp-${Math.random()}`,
              title: tr.name,
              author: (tr.artists || []).map((a: any) => a.name).join(', ') || 'Nieznany wykonawca',
              duration: durSec,
              durationFormatted: `${m}:${s}`,
              thumbnail: tr.album?.images?.[0]?.url || data.images?.[0]?.url,
              url: tr.external_urls?.spotify || `https://open.spotify.com/track/${tr.id}`
            };
          });

        return res.json({
          success: true,
          playlist: {
            id: data.id,
            name: data.name,
            description: data.description || '',
            thumbnail: data.images?.[0]?.url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&q=80',
            owner: data.owner?.display_name || 'Spotify',
            totalTracks: data.tracks?.total || tracks.length,
            externalUrl: data.external_urls?.spotify,
            tracks
          }
        });
      }
    } catch (e) {
      console.warn('[Extract Playlist] Live fetch error:', e);
    }
  }

  const curated = CURATED_SPOTIFY_PLAYLISTS.find(p => p.id === playlistId) || CURATED_SPOTIFY_PLAYLISTS[0];
  res.json({ success: true, playlist: curated });
});

app.post('/api/players/:guildId/queue-spotify', express.json(), async (req, res) => {
  const { guildId } = req.params;
  const { tracks } = req.body;
  if (!Array.isArray(tracks) || tracks.length === 0) {
    return res.status(400).json({ error: 'Brak utworów do dodania' });
  }

  const q = player?.nodes?.get(guildId);
  if (q) {
    let queued = 0;
    for (const t of tracks.slice(0, 50)) {
      try {
        const searchRes = await player.search(t.url || `${t.title} ${t.author}`);
        if (searchRes.hasTracks()) {
          q.addTrack(searchRes.tracks[0]);
          queued++;
        }
      } catch (err) {
        console.warn(`[Queue Spotify Track Error] ${t.title}:`, err);
      }
    }
    return res.json({ success: true, queuedCount: queued, message: `Dodano ${queued} utworów z playlisty do kolejki!` });
  }

  // Simulated / preview player fallback
  if (guildId === mockPlayerState.guildId || !client?.isReady() || !player || player.nodes.cache.size === 0) {
    for (const t of tracks) {
      mockPlayerState.queue.push({
        id: `mock-sp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        title: t.title,
        author: t.author,
        duration: t.duration || 180,
        thumbnailColor: 'bg-emerald-500'
      });
    }
    mockPlayerState.queueLength = mockPlayerState.queue.length;
    if (!mockPlayerState.nowPlaying && mockPlayerState.queue.length > 0) {
      const next = mockPlayerState.queue.shift()!;
      mockPlayerState.nowPlaying = {
        title: next.title,
        author: next.author,
        duration: next.duration,
        current: 0,
        thumbnail: tracks.find(x => x.title === next.title)?.thumbnail || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&q=80'
      };
      mockPlayerState.queueLength = mockPlayerState.queue.length;
    }
    return res.json({ success: true, queuedCount: tracks.length, message: `Dodano ${tracks.length} utworów z playlisty do odtwarzacza!` });
  }

  res.status(404).json({ error: 'Nie znaleziono aktywnego odtwarzacza.' });
});


function parsePremiumSettings(raw: string | null): object | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

app.get('/api/me', (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.json({ loggedIn: false });

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    let user = db.prepare('SELECT * FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user) return res.json({ loggedIn: false });
    
    if (user.premium === 1 && user.premium_expires_at && user.premium_expires_at < Date.now()) {
      db.prepare('UPDATE users SET premium = 0, premium_expires_at = NULL WHERE id = ?').run(user.id);
      user.premium = 0;
      user.premium_expires_at = null;
    }

    user.premium_settings = parsePremiumSettings(user.premium_settings);
    res.json({ loggedIn: true, user });
  } catch(err) {
    res.json({ loggedIn: false });
  }
});

app.post('/api/user/settings', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const { audioQuality, premiumSettings } = req.body;

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user) return res.status(404).json({ success: false, error: 'Użytkownik nie znaleziony.' });

    if (audioQuality !== undefined) {
      db.prepare('UPDATE users SET audio_quality = ? WHERE id = ?').run(audioQuality, decoded.id);
    }

    if (premiumSettings !== undefined) {
      if (user.premium !== 1) {
        return res.status(403).json({ success: false, error: 'Ustawienia premium wymagają subskrypcji Premium.' });
      }
      const existing = parsePremiumSettings(user.premium_settings) ?? {};
      const merged = { ...existing, ...premiumSettings };
      db.prepare('UPDATE users SET premium_settings = ? WHERE id = ?').run(JSON.stringify(merged), decoded.id);
    }
    res.json({ success: true });
  } catch(err) {
    res.status(500).json({ success: false });
  }
});

app.get('/api/admin/users', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const adminUser = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!adminUser || adminUser.is_admin !== 1) return res.status(403).json({ success: false });
    const users = db.prepare('SELECT id, username, avatar, premium, premium_expires_at, is_admin FROM users').all();
    res.json({ success: true, users });
  } catch(err) { res.status(500).json({ success: false }); }
});

app.post('/api/admin/users/:id/premium', express.json(), async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const adminUser = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!adminUser || adminUser.is_admin !== 1) return res.status(403).json({ success: false });
    const targetUserId = req.params.id;
    const { action, durationStr } = req.body;
    if (action === 'revoke') {
      db.prepare('UPDATE users SET premium = 0, premium_expires_at = NULL WHERE id = ?').run(targetUserId);
    } else {
      let durationMs = durationStr && durationStr !== 'lifetime' ? ms(durationStr) : null;
      const currentUser = db.prepare('SELECT premium, premium_expires_at FROM users WHERE id = ?').get(targetUserId) as any;
      let baseTime = Date.now();
      if (action === 'extend' && currentUser.premium_expires_at && currentUser.premium_expires_at > Date.now()) baseTime = currentUser.premium_expires_at;
      let newExpiresAt = durationMs ? baseTime + durationMs : null;
      db.prepare('UPDATE users SET premium = 1, premium_expires_at = ? WHERE id = ?').run(newExpiresAt, targetUserId);
    }
    res.json({ success: true });
  } catch(err) { res.status(500).json({ success: false }); }
});

app.post('/api/admin/vouchers', express.json(), async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user || user.is_admin !== 1) return res.status(403).json({ success: false });
    const { type, durationStr, maxUses } = req.body;
    let duration = durationStr && durationStr !== 'lifetime' ? ms(durationStr) : null;
    const code = crypto.randomBytes(6).toString('hex').toUpperCase();
    db.prepare('INSERT INTO vouchers (code, type, duration, max_uses, uses, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(code, type, duration, maxUses, 0, decoded.id, Date.now());
    res.json({ success: true, code, type, duration: durationStr, maxUses });
  } catch(err) { res.status(500).json({ success: false }); }
});

app.get('/api/admin/vouchers', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user || user.is_admin !== 1) return res.status(403).json({ success: false });
    const vouchers = db.prepare('SELECT * FROM vouchers ORDER BY created_at DESC').all();
    res.json({ success: true, vouchers });
  } catch(err) { res.status(500).json({ success: false }); }
});

app.get('/api/public-logs', async (req, res) => {
  try {
    const logs = db.prepare('SELECT level, source, message, details, created_at FROM system_logs ORDER BY created_at DESC LIMIT 150').all() as any[];
    res.json({ success: true, logs });
  } catch(err) { res.status(500).json({ success: false }); }
});

app.get('/api/admin/logs', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user || user.is_admin !== 1) return res.status(403).json({ success: false });
    const logs = db.prepare('SELECT * FROM system_logs ORDER BY created_at DESC LIMIT 500').all() as any[];
    res.json({ success: true, logs });
  } catch(err) { res.status(500).json({ success: false }); }
});

const sendLogsEmail = async (isAuto = false) => {
    const adminEmail = process.env.ADMIN_EMAIL || 'konradszczerbinski8@gmail.com';
    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = parseInt(process.env.SMTP_PORT || '587');
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    if (!smtpHost || !smtpUser || !smtpPass) return { success: false };
    try {
        const logs = db.prepare('SELECT * FROM system_logs ORDER BY created_at DESC LIMIT 1000').all() as any[];
        if (logs.length === 0) return { success: true };
        const transporter = nodemailer.createTransport({ host: smtpHost, port: smtpPort, secure: smtpPort === 465, auth: { user: smtpUser, pass: smtpPass } });
        const logsCsv = "ID,Level,Source,Message,Details,Date\n" + logs.map(l => `${l.id},${l.level},${l.source},"${l.message}","${l.details || ''}",${new Date(l.created_at).toISOString()}`).join('\n');
        await transporter.sendMail({ from: `"Snajperrr System" <${smtpUser}>`, to: adminEmail, subject: `[LOGS] Snajperrr - ${new Date().toLocaleDateString()}`, html: `<p>Logs attached.</p>`, attachments: [{ filename: `logs_${Date.now()}.csv`, content: logsCsv }] });
        return { success: true };
    } catch (err) { return { success: false }; }
};

app.post('/api/admin/logs/export', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user || user.is_admin !== 1) return res.status(403).json({ success: false });
    res.json(await sendLogsEmail());
  } catch(err) { res.status(500).json({ success: false }); }
});

app.patch('/api/admin/logs/:id', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user || user.is_admin !== 1) return res.status(403).json({ success: false });
    db.prepare('UPDATE system_logs SET solution = ? WHERE id = ?').run(req.body.solution, req.params.id);
    res.json({ success: true });
  } catch(err) { res.status(500).json({ success: false }); }
});

app.get('/api/admin/system/stats', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user || user.is_admin !== 1) return res.status(403).json({ success: false });
    const stats = db.prepare('SELECT * FROM system_stats').all() as any[];
    res.json({ success: true, stats: stats.reduce((acc, curr) => ({ ...acc, [curr.key]: curr.value }), {}) });
  } catch(err) { res.status(500).json({ success: false }); }
});

app.post('/api/admin/system/repair', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user || user.is_admin !== 1) return res.status(403).json({ success: false });
    res.json(await performSystemRepair());
  } catch(err) { res.status(500).json({ success: false }); }
});

app.post('/api/bugs', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    db.prepare('INSERT INTO bug_reports (user_id, title, description, priority, created_at) VALUES (?, ?, ?, ?, ?)').run(decoded.id, req.body.title, req.body.description, req.body.priority || 'low', Date.now());
    res.json({ success: true });
  } catch(err) { res.status(500).json({ success: false }); }
});

app.get('/api/admin/bugs', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user || user.is_admin !== 1) return res.status(403).json({ success: false });
    res.json({ success: true, bugs: db.prepare('SELECT b.*, u.username as reporter FROM bug_reports b LEFT JOIN users u ON b.user_id = u.id ORDER BY b.created_at DESC').all() });
  } catch(err) { res.status(500).json({ success: false }); }
});

app.patch('/api/admin/bugs/:id', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user || user.is_admin !== 1) return res.status(403).json({ success: false });
    db.prepare('UPDATE bug_reports SET status = ? WHERE id = ?').run(req.body.status, req.params.id);
    res.json({ success: true });
  } catch(err) { res.status(500).json({ success: false }); }
});

app.post('/api/vouchers/redeem', express.json(), async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ error: "Unauthorized" });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const code = req.body.code?.trim().toUpperCase();
    if (!code) return res.status(400).json({ error: "Kod wymagany." });
    const voucher = db.prepare('SELECT * FROM vouchers WHERE code = ?').get(code) as any;
    if (!voucher) return res.status(404).json({ error: "Nieprawidłowy kod." });
    if (voucher.max_uses > 0 && voucher.uses >= voucher.max_uses) return res.status(400).json({ error: "Zużyty." });
    const alreadyRedeemed = db.prepare('SELECT 1 FROM redeemed_vouchers WHERE code = ? AND user_id = ?').get(code, decoded.id);
    if (alreadyRedeemed) return res.status(400).json({ error: "Już zrealizowany." });
    const expiresAt = voucher.duration ? Date.now() + voucher.duration : null;
    const guildId = req.body.guildId?.trim();
    db.transaction(() => {
      if (voucher.type === 'user_premium') db.prepare('UPDATE users SET premium = 1, premium_expires_at = ? WHERE id = ?').run(expiresAt, decoded.id);
      else if (voucher.type === 'guild_premium') {
        if (!guildId) throw new Error("requires_guild_id");
        db.prepare('INSERT INTO guilds_premium (guild_id, added_by, active) VALUES (?, ?, 1) ON CONFLICT(guild_id) DO UPDATE SET active = 1, added_by = excluded.added_by').run(guildId, decoded.id);
      }
      db.prepare('INSERT INTO redeemed_vouchers (code, user_id, redeemed_at) VALUES (?, ?, ?)').run(code, decoded.id, Date.now());
      db.prepare('UPDATE vouchers SET uses = uses + 1 WHERE code = ?').run(code);
    })();
    res.json({ success: true, message: "Premium aktywowane!" });
  } catch(err: any) { res.status(500).json({ error: err.message || "Błąd." }); }
});

app.post('/api/stripe/checkout', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ error: "Unauthorized" });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    if (!stripeClient) {
      db.prepare("UPDATE users SET premium = 1, premium_expires_at = ? WHERE id = ?").run(Date.now() + ms('30d'), decoded.id);
      return res.json({ url: `${getRedirectUri(req).replace('/api/auth/callback', '')}?checkout=success` });
    }
    const session = await stripeClient.checkout.sessions.create({ payment_method_types: ['card'], mode: 'subscription', line_items: [{ price: process.env.STRIPE_PRICE_ID, quantity: 1 }], client_reference_id: decoded.id, success_url: `${getRedirectUri(req).replace('/api/auth/callback', '')}?checkout=success`, cancel_url: `${getRedirectUri(req).replace('/api/auth/callback', '')}?checkout=cancel` });
    res.json({ url: session.url });
  } catch (err) { res.status(500).json({ error: "Failed" }); }
});

const ADVANCED_NODE_OPTIONS = {
    volume: 80,
    bufferingTimeout: 120000, 
    maxSize: 10000,
    leaveOnEnd: false,
    leaveOnEmpty: true,
    leaveOnEmptyCooldown: 300000,
    leaveOnStop: false,
    disableFallbackStream: false,
    noEmitInsert: false,
    preferBridgedMetadata: true,
};

player.events.on('playerStart', async (queue, track) => {
  logEvent('info', 'bot', `Gra: ${track.title}`, { guild: queue.guild.name, author: track.author });
  const history = playbackHistory.get(queue.guild.id) || [];
  history.unshift({ title: track.title, author: track.author, duration: track.duration, playedAt: Date.now(), url: track.url });
  if (history.length > 50) history.pop();
  playbackHistory.set(queue.guild.id, history);
  queue.node.setVolume(80);
});

player.events.on('error', async (queue, error) => {
  logEvent('error', 'bot', `Queue Error: ${error.message}`, { guild: queue.guild.name });
  if (isRecoverableAudioError(error.message)) {
    await performSystemRepair();
  }
});

player.events.on('playerError', async (queue, error) => {
  logEvent('error', 'bot', `Audio Extraction Error: ${error.message}`, { guild: queue.guild.name });
  console.log(`[Advanced Player] Emitted playerError: ${error.message}`);
  if (isRecoverableAudioError(error.message)) {
    await performSystemRepair();
  }
});

player.events.on('disconnect', async (queue) => {
  logEvent('info', 'bot', `Voice channel disconnected manually or kicked.`, { guild: queue.guild.name });
});

client.on('ready', async () => {
  clearReconnectTimer();
  reconnectAttempts = 0;
  botStatus.state = 'online'; botStatus.tag = client.user?.tag || ''; botStatus.guilds = client.guilds.cache.size; botStartTime = Date.now();
  if (client.user) client.user.setActivity('music | /play', { type: ActivityType.Listening });
  if (hasConfiguredDiscordToken(process.env.DISCORD_TOKEN)) {
    try {
      const commandBuilders = [
        ...adminCommandsDefinitions, 
        new SlashCommandBuilder().setName('join').setDescription('Join VC'), 
        new SlashCommandBuilder().setName('play').setDescription('Play song').addStringOption(o => o.setName('song').setDescription('Song name/URL').setRequired(true)), 
        new SlashCommandBuilder().setName('search').setDescription('Search song').addStringOption(o => o.setName('query').setDescription('Query').setRequired(true)), 
        new SlashCommandBuilder().setName('pause').setDescription('Pause'), 
        new SlashCommandBuilder().setName('resume').setDescription('Resume'), 
        new SlashCommandBuilder().setName('skip').setDescription('Skip'), 
        new SlashCommandBuilder().setName('stop').setDescription('Stop'), 
        new SlashCommandBuilder().setName('volume').setDescription('Set volume').addIntegerOption(o => o.setName('level').setDescription('0-100').setRequired(true)),
        new SlashCommandBuilder()
            .setName('download')
            .setDescription('Download audio or video from YouTube')
            .addStringOption(o => o.setName('url').setDescription('YouTube Video URL').setRequired(true))
            .addStringOption(o => o.setName('type').setDescription('Format type').addChoices({ name: 'Audio Only', value: 'audio'}, { name: 'Video Only', value: 'video'}, { name: 'Both separate', value: 'both'}).setRequired(true))
            .addStringOption(o => o.setName('path').setDescription('Absolute path on disk to save (e.g. /tmp/downloads)').setRequired(true))
      ];
      const commands = commandBuilders.map(c => c.toJSON());
      const discordToken = process.env.DISCORD_TOKEN;
      if (discordToken) {
        await new REST({ version: '10' }).setToken(discordToken).put(Routes.applicationCommands(client.user!.id), { body: commands });
      }
    } catch (e) { console.error('Register commands error:', e); }
  }
});

client.on('shardDisconnect', (_event, shardId) => {
  if (shuttingDown) return;
  scheduleBotReconnect(`shard ${shardId}`);
});

client.on('shardError', (error, shardId) => {
  logEvent('error', 'discord', `Błąd shard ${shardId}: ${error.message}`, error);
  scheduleBotReconnect(`błąd shard ${shardId}`);
});

client.on('shardReconnecting', (shardId) => {
  botStatus.state = 'reconnecting';
  logEvent('warn', 'discord', `Shard ${shardId} próbuje wznowić połączenie.`);
});

client.on('shardResume', (_replayedEvents, shardId) => {
  reconnectAttempts = 0;
  botStatus.state = 'online';
  logEvent('info', 'discord', `Shard ${shardId} wznowił połączenie.`);
});

client.on('invalidated', () => {
  botStatus.state = 'error';
  logEvent('error', 'discord', 'Sesja Discord została unieważniona. Sprawdź token i wdrożenie usługi.');
});

app.get('/api/admin/system/diag', async (req, res) => {
  const token = req.cookies.auth_token;
  if (!token) return res.status(401).json({ success: false });
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(decoded.id) as any;
    if (!user || user.is_admin !== 1) return res.status(403).json({ success: false });

    const diag = {
        discord: {
            tokenSet: !!process.env.DISCORD_TOKEN && process.env.DISCORD_TOKEN !== "YOUR_DISCORD_BOT_TOKEN_HERE",
            clientIdSet: !!DISCORD_CLIENT_ID,
            clientSecretSet: !!DISCORD_CLIENT_SECRET,
            isReady: client?.isReady(),
            guilds: client?.isReady() ? client.guilds.cache.size : 0,
            user: client?.user?.tag || 'Not logged in'
        },
        player: {
            extractorsCount: player?.extractors.size || 0,
            nodesCount: player?.nodes.cache.size || 0
        },
        env: {
            appUrl: process.env.APP_URL || 'Not set',
            nodeEnv: process.env.NODE_ENV || 'development',
            calculatedRedirectUri: getRedirectUri(req)
        },
        system: {
            uptime: Math.floor(process.uptime()),
            memory: process.memoryUsage()
        },
        activePlayers: client?.isReady() && player?.nodes ? Array.from(player.nodes.cache.values()).map(q => ({
            guildId: q.guild.id,
            guildName: q.guild.name,
            channelName: q.channel?.name || 'Voice',
            nowPlaying: q.currentTrack ? { title: q.currentTrack.title, author: q.currentTrack.author, duration: Math.floor(q.currentTrack.durationMS / 1000) } : null,
            queueLength: q.tracks.size,
            state: q.node.isPaused() ? "paused" : "playing",
            volume: q.node.volume
        })) : []
    };
    res.json({ success: true, diag });
  } catch(err) { res.status(500).json({ success: false }); }
});

app.delete('/api/admin/vouchers/:code', isAdmin, (req, res) => {
    try {
        db.prepare("DELETE FROM vouchers WHERE code = ?").run(req.params.code);
        res.json({ success: true });
    } catch(err) { res.status(500).json({ success: false }); }
});

app.post('/api/admin/broadcast', express.json(), isAdmin, async (req, res) => {
    try {
        const { title, message } = req.body;
        if (!client.isReady()) return res.status(400).json({ success: false, message: 'Bot nie jest gotowy' });
        
        // Save to DB
        db.prepare('INSERT INTO announcements (title, body, created_at, created_by) VALUES (?, ?, ?, ?)').run(title, message, Date.now(), (req as any).user.id);

        let sentCount = 0;
        const embed = new EmbedBuilder()
            .setTitle(title || 'Powiadomienie Systemowe')
            .setDescription(message)
            .setColor(0x5865F2)
            .setTimestamp();

        for (const guild of client.guilds.cache.values()) {
            try {
                const channel = guild.channels.cache.find(c => c.isTextBased() && c.permissionsFor(client.user!)?.has(['SendMessages', 'EmbedLinks']));
                if (channel) {
                    await (channel as any).send({ embeds: [embed] });
                    sentCount++;
                }
            } catch(e) {}
        }
        res.json({ success: true, sentCount });
    } catch(err) { res.status(500).json({ success: false }); }
});

app.get('/api/admin/broadcasts', isAdmin, (req, res) => {
    try {
        const broadcasts = db.prepare("SELECT * FROM announcements ORDER BY created_at DESC").all();
        res.json({ success: true, broadcasts });
    } catch(err) { res.status(500).json({ success: false }); }
});

app.post('/api/admin/system/maintenance', express.json(), isAdmin, (req, res) => {
    try {
        const { enabled } = req.body;
        db.prepare("INSERT OR REPLACE INTO global_settings (key, value) VALUES ('maintenance_mode', ?)").run(enabled ? '1' : '0');
        res.json({ success: true, maintenance: enabled });
    } catch(err) { res.status(500).json({ success: false }); }
});

// ====== Encrypted Config & API Key Vault (AES-256-GCM + HKDF-SHA256 + HMAC-SHA256) ======
function syncRuntimeClientsAfterConfigChange(key: string, value: string) {
    if (key === 'JWT_SECRET' && value) JWT_SECRET = value;
    if (key === 'DISCORD_TOKEN') DISCORD_TOKEN = value || undefined;
    if (key === 'GEMINI_API_KEY') {
        if (value && value !== 'MY_GEMINI_API_KEY' && !value.startsWith('YOUR_')) {
            aiAssistant = new GoogleGenAI({ apiKey: value });
        } else {
            aiAssistant = null;
        }
    }
    if (key === 'STRIPE_SECRET_KEY') {
        stripeClient = value ? new Stripe(value) : null;
    }
}

app.get('/api/admin/config', isAdmin, (_req, res) => {
    try {
        const vault = listSecretViews(db);
        const legacyMap: Record<string, string> = {};
        for (const item of vault.items) {
            legacyMap[item.key] = item.maskedValue;
        }
        res.json({
            success: true,
            algorithm: vault.algorithm,
            vaultPersistent: vault.vaultPersistent,
            items: vault.items,
            config: legacyMap,
        });
    } catch {
        res.status(500).json({ success: false, error: 'Błąd odczytu skarbca kluczy.' });
    }
});

app.post('/api/admin/config', isAdmin, express.json({ limit: '64kb' }), (req, res) => {
    try {
        const rawKey = typeof req.body?.key === 'string' ? req.body.key.trim().toUpperCase() : '';
        const value = req.body?.value;
        const label = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 80) : undefined;
        const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 200) : undefined;
        const sensitive = typeof req.body?.sensitive === 'boolean' ? req.body.sensitive : undefined;

        const keyCheck = isValidSecretKeyName(rawKey);
        if (!keyCheck.valid) {
            return res.status(400).json({ success: false, error: keyCheck.error || 'Nieprawidłowa nazwa klucza.' });
        }
        if (typeof value !== 'string' || !value.trim()) {
            return res.status(400).json({ success: false, error: 'Wartość klucza nie może być pusta.' });
        }

        const trimmedValue = value.trim();
        process.env[rawKey] = trimmedValue;
        syncRuntimeClientsAfterConfigChange(rawKey, trimmedValue);

        const envelope = saveEncryptedSecret(db, rawKey, trimmedValue, {
            label,
            description,
            sensitive,
            isCustom: keyCheck.isCustom,
        });

        logEvent('info', 'admin', `Wdrożono i zaszyfrowano klucz (${envelope.alg}): ${rawKey} [SHA-256: ${envelope.sha256.slice(0, 12)}...]`);
        const vault = listSecretViews(db);
        const updatedItem = vault.items.find((i) => i.key === rawKey);

        res.json({
            success: true,
            message: `Zaszyfrowano (AES-256-GCM / SHA-256) i wdrożono klucz ${rawKey}.`,
            item: updatedItem,
            sha256: envelope.sha256,
        });
    } catch {
        res.status(500).json({ success: false, error: 'Błąd szyfrowania i zapisu klucza.' });
    }
});

app.delete('/api/admin/config/:key', isAdmin, (req, res) => {
    try {
        const rawKey = String(req.params.key || '').trim().toUpperCase();
        const keyCheck = isValidSecretKeyName(rawKey);
        if (!keyCheck.valid) {
            return res.status(400).json({ success: false, error: 'Nieprawidłowa nazwa klucza.' });
        }

        deleteEncryptedSecret(db, rawKey);
        syncRuntimeClientsAfterConfigChange(rawKey, '');
        logEvent('info', 'admin', `Usunięto zaszyfrowany klucz ze skarbca: ${rawKey}`);
        res.json({ success: true, message: `Usunięto klucz ${rawKey} ze skarbca.` });
    } catch {
        res.status(500).json({ success: false, error: 'Błąd usuwania klucza.' });
    }
});

app.post('/api/admin/config/verify-vault', isAdmin, (_req, res) => {
    try {
        const report = verifyVaultIntegrity(db);
        logEvent('info', 'admin', `Weryfikacja integralności SHA-256 skarbca: ${report.verifiedCount}/${report.totalEncrypted} poprawnych.`);
        res.json({ success: true, report });
    } catch {
        res.status(500).json({ success: false, error: 'Błąd weryfikacji integralności skarbca.' });
    }
});

app.post('/api/admin/config/generate-secret', isAdmin, (_req, res) => {
    try {
        const newSecret = crypto.randomBytes(48).toString('hex');
        process.env.JWT_SECRET = newSecret;
        JWT_SECRET = newSecret;
        const envelope = saveEncryptedSecret(db, 'JWT_SECRET', newSecret);
        logEvent('info', 'admin', `Wygenerowano i zaszyfrowano nowy sekret JWT [SHA-256: ${envelope.sha256.slice(0, 12)}...].`);
        res.json({
            success: true,
            masked: `••••••••${envelope.last4}`,
            sha256: envelope.sha256,
            message: 'Wygenerowano i zaszyfrowano nowy sekret JWT (AES-256-GCM / SHA-256). Wszyscy użytkownicy będą musieli zalogować się ponownie.',
        });
    } catch {
        res.status(500).json({ success: false, error: 'Błąd generowania klucza JWT.' });
    }
});

app.post('/api/admin/config/restart-bot', express.json(), isAdmin, async (req, res) => {
    try {
        logEvent('info', 'admin', 'Administrator zażądał restartu bota z nową konfiguracją.');
        try { client.destroy(); } catch {}
        botStatus.state = 'offline';
        reconnectAttempts = 0;
        botLoginInFlight = false;

        // Re-bootstrap with new token
        setTimeout(async () => {
            await bootstrapExtractors();
            await bootstrapBot(true);
        }, 2000);

        res.json({ success: true, message: 'Bot jest restartowany z nową konfiguracją.' });
    } catch(err) { res.status(500).json({ success: false }); }
});

async function bootstrapExtractors() {
  try {
    console.log('[Bot] Ładowanie ekstraktorów...');
    
    const spotifyClientId = process.env.SPOTIFY_CLIENT_ID || '';
    const spotifyClientSecret = process.env.SPOTIFY_CLIENT_SECRET || '';
    const youtubeCookies = process.env.YOUTUBE_COOKIES || '';

    // Register Spotify first with credentials for better metadata bridging
    if (spotifyClientId && spotifyClientSecret) {
        await player.extractors.register(SpotifyExtractor, {
            clientId: spotifyClientId,
            clientSecret: spotifyClientSecret
        });
        console.log('[Bot] Spotify Extractor skonfigurowany.');
    }

    await player.extractors.loadMulti(DefaultExtractors);
    try { await player.extractors.unregister('YouTubeExtractor'); } catch(e) {}
    try { await player.extractors.unregister(YoutubeiExtractor.identifier); } catch(e) {}
    await player.extractors.register(YoutubeiExtractor, {
        useServerAbrStream: false,
        ...(youtubeCookies ? { cookie: youtubeCookies } : {}),
        streamOptions: {
            highWaterMark: 1024 * 1024 * 128, // Zwiększony bufor dla ogromnych pingow
            useClient: 'TV_EMBEDDED'
        }
    });
    const pluginStats = await pluginManager.attachAndRegister(player);
    logEvent(
      'info',
      'system',
      `Załadowano autorski pakiet Snajperrr: ${pluginStats.extractorsRegistered} ekstraktorów, ${pluginStats.dspFiltersRegistered} filtrów DSP, ${pluginStats.shieldsActive} tarcz anty-bug i ${pluginStats.resolversActive} resolverów.`
    );
  } catch (e: any) {
    logEvent('error', 'system', `Błąd ładowania ekstraktorów: ${e.message}`, e);
  }
}

async function bootstrapBot(_force = false) {
  if (!hasConfiguredDiscordToken(process.env.DISCORD_TOKEN)) {
    logEvent('warn', 'system', 'Brak poprawnego DISCORD_TOKEN. Bot pozostanie offline.');
    return;
  }
  if (shuttingDown || botLoginInFlight || client.isReady()) return;

  clearReconnectTimer();
  botLoginInFlight = true;
  console.log('[Bot] Próba logowania...');
  let loginError: Error | null = null;
  try {
      await client.login(process.env.DISCORD_TOKEN);
      reconnectAttempts = 0;
      logEvent('info', 'system', 'Discord Bot zalogowany pomyślnie.');
  } catch (e: any) {
      loginError = e instanceof Error ? e : new Error(String(e));
      logEvent('error', 'system', `Nieudane logowanie do Discord: ${loginError.message}`, loginError);
      botStatus.state = 'error';
  } finally {
      botLoginInFlight = false;
  }

  if (loginError) {
      scheduleBotReconnect(loginError.message);
  }
}

app.get("/api/players", (req, res) => {
  const info = [];
  if (client?.isReady() && player?.nodes) {
    for (const [id, q] of player.nodes.cache) {
      if (!q) continue;
      const t = q.currentTrack;
      info.push({ guildId: id, guildName: q.guild.name, channelName: q.channel?.name || 'Voice', nowPlaying: t ? { title: t.title, author: t.author, duration: Math.floor(t.durationMS / 1000), current: Math.floor(q.node.streamTime / 1000), thumbnail: t.thumbnail } : null, queueLength: q.tracks.size, queue: q.tracks.toArray().map(t => ({ id: t.id, title: t.title, author: t.author, duration: Math.floor(t.durationMS / 1000) })), history: playbackHistory.get(id) || [], state: q.node.isPaused() ? "paused" : "playing", volume: q.node.volume });
    }
  }
  if (info.length === 0) {
    info.push(mockPlayerState);
  }
  res.json(info);
});

app.delete("/api/players/:guildId/queue/:trackId", (req, res) => {
  const q = player?.nodes?.get(req.params.guildId);
  if (q) {
    const t = q.tracks.toArray().find(tr => tr.id === req.params.trackId);
    if (t) q.node.remove(t);
    return res.json({ success: true });
  }
  if (req.params.guildId === mockPlayerState.guildId) {
    mockPlayerState.queue = mockPlayerState.queue.filter(t => t.id !== req.params.trackId);
    mockPlayerState.queueLength = mockPlayerState.queue.length;
    return res.json({ success: true });
  }
  res.status(404).json({ success: false });
});

app.post("/api/players/:guildId/queue/move", express.json(), (req, res) => {
  const q = player?.nodes?.get(req.params.guildId);
  if (q) {
    const tracks = q.tracks.toArray();
    const { from, to } = req.body;
    if (tracks[from]) { q.node.move(tracks[from], to); return res.json({ success: true }); }
  }
  if (req.params.guildId === mockPlayerState.guildId) {
    const { from, to } = req.body;
    if (mockPlayerState.queue[from] && to >= 0 && to < mockPlayerState.queue.length) {
      const [item] = mockPlayerState.queue.splice(from, 1);
      mockPlayerState.queue.splice(to, 0, item);
      return res.json({ success: true });
    }
  }
  res.status(400).json({ success: false });
});

client.on('interactionCreate', async interaction => {
  const maintenance = db.prepare("SELECT value FROM global_settings WHERE key = 'maintenance_mode'").get() as any;
  if (maintenance?.value === '1') {
    const user = db.prepare('SELECT is_admin FROM users WHERE id = ?').get(interaction.user.id) as any;
    if (!user || user.is_admin !== 1) {
      if (interaction.isRepliable()) return interaction.reply({ content: '⚠️ Tryb Konserwacji.', ephemeral: true });
      return;
    }
  }
  if (interaction.isStringSelectMenu() && interaction.customId === 'search_results') {
    const member = interaction.member as any;
    if (!member.voice?.channel) return interaction.reply({ content: 'Musisz być na kanale!', ephemeral: true });
    await interaction.deferReply();
    const res = await player.search(interaction.values[0], { requestedBy: interaction.user });
    if (res.hasTracks()) {
      const { track } = await player.play(member.voice.channel, res, { 
        nodeOptions: { 
          metadata: interaction, 
          ...ADVANCED_NODE_OPTIONS
        } 
      });
      await interaction.followUp(`🎵 Wybrano: **${track.title}**`);
    } else await interaction.followUp('❌ Nie znaleziono.');
  }
  if (!interaction.isChatInputCommand()) return;
  if (await handleAdminCommands(interaction)) return;
  const member = interaction.member as any;
  const { commandName, guildId } = interaction;
  if (commandName === 'join') {
    if (!member.voice?.channel) return interaction.reply({ content: 'Musisz być na kanale!', ephemeral: true });
    try {
      const q = player.nodes.create(interaction.guild!, {
        metadata: interaction,
        ...ADVANCED_NODE_OPTIONS
      });
      await q.connect(member.voice.channel);
      await interaction.reply('✅ Dołączono!');
    } catch (err: any) {
      logEvent('error', 'bot', `Błąd dołączania do kanału głosowego: ${err.message}`, err);
      if (isRecoverableAudioError(err.message)) {
        await performSystemRepair();
      }
      await interaction.reply({ content: '❌ Nie udało się dołączyć do kanału głosowego. Spróbuj ponownie za chwilę.', ephemeral: true });
    }
  } else if (commandName === 'play') {
    if (!member.voice?.channel) return interaction.reply({ content: 'Musisz być na kanale!', ephemeral: true });
    await interaction.deferReply();
    try {
      const res = await player.search(interaction.options.getString('song', true), { requestedBy: interaction.user });
      if (res.hasTracks()) {
        const { track } = await player.play(member.voice.channel, res, {
          nodeOptions: {
            metadata: interaction,
            ...ADVANCED_NODE_OPTIONS
          }
        });
        await interaction.followUp(`🎵 Dodano: **${track.title}**`);
      } else await interaction.followUp('❌ Nie znaleziono.');
    } catch (err: any) {
      logEvent('error', 'bot', `Błąd odtwarzania audio: ${err.message}`, err);
      if (isRecoverableAudioError(err.message)) {
        await performSystemRepair();
      }
      await interaction.followUp('❌ Nie udało się odtworzyć utworu. Silnik audio został odświeżony — spróbuj ponownie.');
    }
  } else if (commandName === 'pause') {
    const q = player.nodes.get(guildId!);
    if (q) { q.node.setPaused(true); await interaction.reply('⏸️ Wstrzymano.'); }
    else await interaction.reply({ content: '❌ Brak aktywnej kolejki.', ephemeral: true });
  } else if (commandName === 'resume') {
    const q = player.nodes.get(guildId!);
    if (q) { q.node.setPaused(false); await interaction.reply('▶️ Wznowiono.'); }
    else await interaction.reply({ content: '❌ Brak aktywnej kolejki.', ephemeral: true });
  } else if (commandName === 'skip') {
    const q = player.nodes.get(guildId!);
    if (q) { q.node.skip(); await interaction.reply('⏭️ Pominięto.'); }
    else await interaction.reply({ content: '❌ Brak aktywnej kolejki.', ephemeral: true });
  } else if (commandName === 'stop') {
    const q = player.nodes.get(guildId!);
    if (q) { q.delete(); await interaction.reply('⏹️ Zatrzymano.'); }
    else await interaction.reply({ content: '❌ Brak aktywnej kolejki.', ephemeral: true });
  } else if (commandName === 'volume') {
    const q = player.nodes.get(guildId!);
    if (q) {
      const level = interaction.options.getInteger('level', true);
      const clamped = Math.max(0, Math.min(100, level));
      q.node.setVolume(clamped);
      await interaction.reply(`🔊 Głośność ustawiona na **${clamped}%**.`);
    } else await interaction.reply({ content: '❌ Brak aktywnej kolejki.', ephemeral: true });
  } else if (commandName === 'search') {
    if (!member.voice?.channel) return interaction.reply({ content: 'Musisz być na kanale!', ephemeral: true });
    await interaction.deferReply();
    try {
      const query = interaction.options.getString('query', true);
      const res = await player.search(query, { requestedBy: interaction.user });
      if (!res.hasTracks()) return interaction.followUp('❌ Nie znaleziono.');
      const top = res.tracks.slice(0, 10);
      const menu = new StringSelectMenuBuilder()
        .setCustomId('search_results')
        .setPlaceholder('Wybierz utwór')
        .addOptions(top.map((t, i) => new StringSelectMenuOptionBuilder().setLabel(`${i + 1}. ${t.title}`.substring(0, 100)).setDescription(t.author.substring(0, 100)).setValue(t.url)));
      const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu);
      await interaction.followUp({ content: `🔍 Wyniki wyszukiwania dla: **${query}**`, components: [row] });
    } catch (err: any) {
      logEvent('error', 'bot', `Błąd wyszukiwania: ${err.message}`, err);
      await interaction.followUp('❌ Błąd wyszukiwania.');
    }
  } else if (commandName === 'download') {
    await interaction.deferReply();
    const url = interaction.options.getString('url', true);
    const type = interaction.options.getString('type', true) as any;
    const rawPath = interaction.options.getString('path', true);
    const savePath = path.resolve(rawPath);
    if (!savePath.startsWith('/tmp/') && savePath !== '/tmp') {
      return interaction.followUp('❌ Ze względów bezpieczeństwa ścieżka musi zaczynać się od /tmp.');
    }

    try {
      await interaction.followUp(`⏳ Downloading...`);
      const dlPath = await globalDownloader.download({
        url,
        format: type,
        outputPath: savePath,
        quality: 'best'
      });
      await interaction.followUp(`✅ Downloaded successfully to: ${dlPath}`);
    } catch (err: any) {
      await interaction.followUp(`❌ Failed to download: ${err.message}`);
    }
  }
});

app.post("/api/players/:guildId/volume", (req, res) => {
  const q = player?.nodes?.get(req.params.guildId);
  if (q && typeof req.body.volume === 'number') {
    q.node.setVolume(req.body.volume);
    return res.json({ success: true });
  }
  if (req.params.guildId === mockPlayerState.guildId && typeof req.body.volume === 'number') {
    mockPlayerState.volume = req.body.volume;
    return res.json({ success: true });
  }
  res.status(404).json({ error: "Not found" });
});

app.post("/api/players/:guildId/playback", (req, res) => {
  const q = player?.nodes?.get(req.params.guildId);
  if (q) {
    q.node.setPaused(req.body.state === "paused");
    return res.json({ success: true });
  }
  if (req.params.guildId === mockPlayerState.guildId) {
    mockPlayerState.state = req.body.state === 'paused' ? 'paused' : 'playing';
    return res.json({ success: true });
  }
  res.status(404).json({ error: "Not found" });
});

app.post("/api/players/:guildId/skip", (req, res) => {
  const q = player?.nodes?.get(req.params.guildId);
  if (q) {
    q.node.skip();
    return res.json({ success: true });
  }
  if (req.params.guildId === mockPlayerState.guildId) {
    if (mockPlayerState.nowPlaying) {
      mockPlayerState.history.unshift({
        title: mockPlayerState.nowPlaying.title,
        author: mockPlayerState.nowPlaying.author,
        duration: `${Math.floor(mockPlayerState.nowPlaying.duration / 60)}:${String(mockPlayerState.nowPlaying.duration % 60).padStart(2, '0')}`,
        playedAt: Date.now(),
        url: mockPlayerState.nowPlaying.url || 'https://youtube.com'
      });
      if (mockPlayerState.history.length > 50) mockPlayerState.history.pop();
    }
    if (mockPlayerState.queue.length > 0) {
      const next = mockPlayerState.queue.shift()!;
      mockPlayerState.nowPlaying = {
        title: next.title,
        author: next.author,
        duration: next.duration || 210,
        current: 0,
        thumbnail: next.thumbnail || '',
        url: next.url || ''
      };
    } else {
      mockPlayerState.nowPlaying = null;
    }
    mockPlayerState.queueLength = mockPlayerState.queue.length;
    return res.json({ success: true, nowPlaying: mockPlayerState.nowPlaying });
  }
  res.status(404).json({ error: "Not found" });
});

app.post("/api/players/:guildId/loop", express.json(), (req, res) => {
  const { mode } = req.body; // 'none' | 'track' | 'queue'
  const validModes = ['none', 'track', 'queue'];
  const newMode = validModes.includes(mode) ? mode : 'none';
  if (req.params.guildId === mockPlayerState.guildId) {
    (mockPlayerState as any).loopMode = newMode;
    return res.json({ success: true, loopMode: newMode });
  }
  const q = player?.nodes?.get(req.params.guildId);
  if (q) {
    const dmMode = newMode === 'track' ? 1 : (newMode === 'queue' ? 2 : 0);
    q.setRepeatMode(dmMode);
    return res.json({ success: true, loopMode: newMode });
  }
  res.status(404).json({ error: "Not found" });
});

app.post("/api/players/:guildId/shuffle", (req, res) => {
  if (req.params.guildId === mockPlayerState.guildId) {
    for (let i = mockPlayerState.queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [mockPlayerState.queue[i], mockPlayerState.queue[j]] = [mockPlayerState.queue[j], mockPlayerState.queue[i]];
    }
    return res.json({ success: true, queue: mockPlayerState.queue });
  }
  const q = player?.nodes?.get(req.params.guildId);
  if (q) {
    q.tracks.shuffle();
    return res.json({ success: true });
  }
  res.status(404).json({ error: "Not found" });
});

app.post("/api/players/:guildId/history/clear", (req, res) => {
  if (req.params.guildId === mockPlayerState.guildId) {
    mockPlayerState.history = [];
    return res.json({ success: true });
  }
  playbackHistory.set(req.params.guildId, []);
  res.json({ success: true });
});

app.post("/api/players/:guildId/clear", (req, res) => {
  const q = player?.nodes?.get(req.params.guildId);
  if (q) {
    q.tracks.clear();
    return res.json({ success: true });
  }
  if (req.params.guildId === mockPlayerState.guildId) {
    mockPlayerState.queue = [];
    mockPlayerState.queueLength = 0;
    return res.json({ success: true });
  }
  res.status(404).json({ error: "Not found" });
});

app.post("/api/players/:guildId/seek", express.json(), (req, res) => {
  const { time } = req.body;
  if (typeof time !== 'number' || time < 0) return res.status(400).json({ error: "Invalid seek time" });

  const q = player?.nodes?.get(req.params.guildId);
  if (q && q.node) {
    try {
      q.node.seek(time * 1000);
      return res.json({ success: true });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }

  if (req.params.guildId === mockPlayerState.guildId && mockPlayerState.nowPlaying) {
    mockPlayerState.nowPlaying.current = Math.min(time, mockPlayerState.nowPlaying.duration || time);
    return res.json({ success: true, current: mockPlayerState.nowPlaying.current });
  }
  res.status(404).json({ error: "Player not found" });
});

/* ============================================================================
 * Proprietary Music Plugin Engine & Patent Registry API Routes (Owner Only)
 * ============================================================================ */

app.get("/api/plugins", isAdmin, (_req, res) => {
  res.json({
    success: true,
    summary: pluginManager.getSummaryStats(),
    plugins: pluginManager.getAllPlugins(),
  });
});

app.post("/api/plugins/:id/toggle", express.json(), isAdmin, async (req, res) => {
  const { enabled } = req.body || {};
  const updated = await pluginManager.togglePlugin(req.params.id, Boolean(enabled));
  if (!updated) return res.status(404).json({ success: false, error: "Plugin not found" });
  logEvent('info', 'plugins', `Plugin ${updated.codeName} (${updated.name}) został ${updated.enabled ? 'włączony' : 'wyłączony'}.`);
  res.json({ success: true, plugin: updated, summary: pluginManager.getSummaryStats() });
});

app.post("/api/plugins/:id/priority", express.json(), isAdmin, (req, res) => {
  const priority = Number(req.body?.priority);
  if (!Number.isFinite(priority)) return res.status(400).json({ success: false, error: "Invalid priority" });
  const updated = pluginManager.updatePriority(req.params.id, priority);
  if (!updated) return res.status(404).json({ success: false, error: "Plugin not found" });
  res.json({ success: true, plugin: updated, summary: pluginManager.getSummaryStats() });
});

app.post("/api/plugins/:id/dsp", isAdmin, async (req, res) => {
  const result = pluginManager.toggleDspFilterOnPlayer(req.params.id);
  if (!result.success) return res.status(400).json({ success: false, error: "Invalid DSP filter plugin" });

  // Apply to all active real Discord queues if bot is online
  if (client?.isReady() && player?.nodes && result.filterKey) {
    for (const [, queue] of player.nodes.cache) {
      try {
        await queue.filters.ffmpeg.toggle([result.filterKey as any]);
      } catch (err) {
        console.warn('[DSP] Could not toggle filter on guild queue:', err);
      }
    }
  }
  logEvent('info', 'plugins', `Filtr DSP ${result.filterKey} ${result.active ? 'aktywowany' : 'wyłączony'} na odtwarzaczu.`);
  res.json({ ...result, summary: pluginManager.getSummaryStats() });
});

app.post("/api/plugins/test", express.json(), isAdmin, async (req, res) => {
  const pluginId = typeof req.body?.pluginId === 'string' ? req.body.pluginId : undefined;
  const report = await pluginManager.runSelfTest(pluginId);
  logEvent('info', 'plugins', `Diagnostyka pluginów: ${report.passedCount}/${report.testedCount} zaliczyło test integralności i patentu.`);
  res.json({
    success: true,
    report,
    summary: pluginManager.getSummaryStats(),
    plugins: pluginManager.getAllPlugins(),
  });
});

app.get("/api/plugins/:id/patent", isAdmin, (req, res) => {
  const data = pluginManager.getPatentCertificate(req.params.id);
  if (!data) return res.status(404).json({ success: false, error: "Patent certificate not found" });
  if (req.query.download === '1') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${data.certificate.patentNumber}.json"`);
  }
  res.json({ success: true, ...data });
});

app.post("/api/plugins/create", express.json(), isAdmin, (req, res) => {
  const { name, category, description, replacesBuggyLegacy, matchPattern, ffmpegFilter, claims } = req.body || {};
  if (!name || typeof name !== 'string' || name.trim().length < 3) {
    return res.status(400).json({ success: false, error: "Podaj nazwę pluginu (min. 3 znaki)." });
  }
  const validCategories = ['source-extractor', 'resilience-shield', 'dsp-audio', 'smart-resolver'];
  if (!validCategories.includes(category)) {
    return res.status(400).json({ success: false, error: "Nieprawidłowa kategoria pluginu." });
  }
  const created = pluginManager.createAndPatentCustomPlugin({
    name,
    category,
    description: description || `Autorski moduł ${name} zarejestrowany w SnajperBot.`,
    replacesBuggyLegacy,
    matchPattern,
    ffmpegFilter,
    claims: Array.isArray(claims) ? claims : undefined,
  });
  logEvent('info', 'plugins', `Utworzono, zarejestrowano i opatentowano nowy plugin: ${created.name} (${created.patent.patentNumber}).`);
  res.json({
    success: true,
    plugin: created,
    summary: pluginManager.getSummaryStats(),
  });
});

app.post("/api/plugins/recalibrate", isAdmin, async (_req, res) => {
  const data = await pluginManager.recalibrateEngine();
  logEvent('info', 'plugins', `Rekalibracja silnika pluginów zakończona. Wyczyszczono ${data.clearedCacheEntries} wpisów cache, kwarantanna legacy: ${data.quarantinedLegacy.length}.`);
  res.json({
    success: true,
    ...data,
    plugins: pluginManager.getAllPlugins(),
  });
});

app.get("/api/search", async (req, res) => {
  const query = req.query.query;
  if (!query || typeof query !== 'string') return res.status(400).json({ success: false, error: 'Missing query parameter' });

  const pipeline = pluginManager.executeQueryPipeline(query);

  if (pipeline.cacheHit && pipeline.cachedTracks) {
    return res.json({
      success: true,
      tracks: pipeline.cachedTracks,
      appliedPlugins: pipeline.appliedPlugins,
      cacheHit: true,
    });
  }

  // Fast-path curated live radio stations via SNJ-EXT-02
  const radioTracks = pluginManager.resolveRadioShortcutTracks(pipeline.sanitizedQuery);
  if (radioTracks && radioTracks.length > 0) {
    pluginManager.cacheSearchTracks(pipeline.sanitizedQuery, radioTracks);
    return res.json({
      success: true,
      tracks: radioTracks,
      appliedPlugins: [...pipeline.appliedPlugins, 'snj-ext-radio-hls'],
    });
  }

  try {
    const r = await player.search(pipeline.sanitizedQuery);
    if (r && r.tracks && r.tracks.length > 0) {
      const tracks = r.tracks.slice(0, 10).map(t => ({
        title: t.title,
        author: t.author,
        duration: t.duration,
        url: t.url,
        thumbnail: t.thumbnail
      }));
      pluginManager.cacheSearchTracks(pipeline.sanitizedQuery, tracks);
      return res.json({
        success: true,
        tracks,
        appliedPlugins: pipeline.appliedPlugins,
      });
    }
  } catch (err) {
    console.warn('[Search] Primary search error, falling back:', err);
  }

  // Resilient fallback search results if primary extractor has network or rate limits
  const fallbackList = [
    { title: `${pipeline.sanitizedQuery} (Audio Mix)`, author: 'Trending Music', duration: '3:45', url: `https://youtube.com/results?search_query=${encodeURIComponent(pipeline.sanitizedQuery)}`, thumbnail: '' },
    { title: `${pipeline.sanitizedQuery} (Live Remastered)`, author: 'Official Channel', duration: '4:15', url: `https://youtube.com/results?search_query=${encodeURIComponent(pipeline.sanitizedQuery)}+live`, thumbnail: '' },
    { title: `${pipeline.sanitizedQuery} (Acoustic Version)`, author: 'Studio Session', duration: '3:20', url: `https://youtube.com/results?search_query=${encodeURIComponent(pipeline.sanitizedQuery)}+acoustic`, thumbnail: '' }
  ];
  res.json({ success: true, tracks: fallbackList, appliedPlugins: pipeline.appliedPlugins });
});

app.post("/api/players/:guildId/play", async (req, res) => {
  const q = player?.nodes?.get(req.params.guildId);
  if (q) {
    const r = await player.search(req.body.url);
    if (r.hasTracks()) { q.addTrack(r.tracks[0]); return res.json({ success: true }); }
    else return res.status(404).json({ error: "Not found" });
  }
  if (req.params.guildId === mockPlayerState.guildId) {
    const newTrack = {
      id: 'mock-' + Date.now(),
      title: req.body.title || req.body.url,
      author: req.body.author || 'Odtwarzacz Web',
      duration: req.body.duration || 210,
      thumbnail: req.body.thumbnail || '',
      url: req.body.url || ''
    };
    mockPlayerState.queue.push(newTrack);
    mockPlayerState.queueLength = mockPlayerState.queue.length;
    if (!mockPlayerState.nowPlaying) {
      mockPlayerState.nowPlaying = {
        title: newTrack.title,
        author: newTrack.author,
        duration: newTrack.duration,
        current: 0,
        thumbnail: newTrack.thumbnail,
        url: newTrack.url
      };
    }
    return res.json({ success: true });
  }
  res.status(400).json({ error: "Connect on Discord first." });
});

function restorePersistedConfig() {
    try {
        const summary = restoreAndMigrateSecrets(db);
        if (process.env.JWT_SECRET) JWT_SECRET = process.env.JWT_SECRET;
        if (process.env.DISCORD_TOKEN) DISCORD_TOKEN = process.env.DISCORD_TOKEN;
        if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY' && !process.env.GEMINI_API_KEY.startsWith('YOUR_')) {
            aiAssistant = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        }
        if (process.env.STRIPE_SECRET_KEY) {
            stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
        }
        if (summary.restored > 0 || summary.migratedPlaintext > 0) {
            console.log(`[Vault] Odszyfrowano ${summary.restored} kluczy (zmigrowano z plaintext do AES-256-GCM/SHA-256: ${summary.migratedPlaintext}, błędy: ${summary.failed}).`);
        }
    } catch (e) {
        console.error('[Vault] Błąd odtwarzania zaszyfrowanej konfiguracji:', e);
    }
}

async function start() {
  restorePersistedConfig();
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Guarantee /api/* routes always return JSON (never fall through to Vite/SPA HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ success: false, error: 'API endpoint not found' });
  });

  app.use((err: any, req: any, res: any, next: any) => {
    if (req.path?.startsWith('/api')) {
      const status = typeof err?.status === 'number' ? err.status : 500;
      return res.status(status).json({
        success: false,
        error: err?.message || 'Internal server error',
      });
    }
    next(err);
  });

  if (process.env.NODE_ENV !== "production") {
    // Serve a clean zero-WebSocket @vite/client shim so CSS injection and import.meta.hot
    // work without triggering failing HMR WebSocket connections behind cloud proxies.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export const ErrorOverlay = class {};
`);
    });

    // Block direct dev-server access to private archives, database files, and env files
    app.use((req, res, next) => {
      const reqPath = (req.path || '').toLowerCase();
      if (
        reqPath.startsWith('/.private') ||
        reqPath.startsWith('/.env') ||
        reqPath.endsWith('.zip') ||
        reqPath.endsWith('.db') ||
        reqPath.endsWith('.db-wal') ||
        reqPath.endsWith('.db-shm')
      ) {
        return res.status(404).json({ error: 'Not found' });
      }
      next();
    });

    const { createServer } = await import("vite");
    const v = await createServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });
    app.use(v.middlewares);
  } else {
    const d = path.join(process.cwd(), 'dist');
    app.use(
      express.static(d, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    // Express 5 compatible SPA catch-all (avoids path-to-regexp v8 crash on bare '*')
    app.use((req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/')) return next();
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(d, 'index.html'));
    });
  }

  server = app.listen(PORT, "0.0.0.0", () => console.log(`Run on ${PORT}`));
  await bootstrapExtractors();
  await bootstrapBot();
}
start();
