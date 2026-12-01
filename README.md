# 🎵 SnajperBot — Zaawansowany Bot Muzyczny & Panel WWW

Kompletny, profesjonalny bot muzyczny dla Discord z responsywnym panelem webowym (React 19 + Tailwind CSS), silnikiem audio z obsługą YouTube/Spotify, systemem autoryzacji Discord OAuth2, bazą danych SQLite, systemem voucherów Premium i integracją AI.

---

## 🚀 Jak uruchomić projekt lokalnie

### 1. Wymagania wstępne
- **Node.js** v20 lub nowszy (lub **Bun**)
- Token bota z [Discord Developer Portal](https://discord.com/developers/applications)

### 2. Instalacja zależności
```bash
# Rozpakuj pobrane archiwum snajperrr-music-bot-complete.zip
unzip snajperrr-music-bot-complete.zip -d snajperrr-bot
cd snajperrr-bot

# Zainstaluj zależności
npm install
```

### 3. Konfiguracja zmiennych środowiskowych
Skopiuj `.env.example` do `.env` i uzupełnij swoje klucze:
```bash
cp .env.example .env
```

Główne zmienne w `.env`:
```env
# Discord Bot
DISCORD_TOKEN="twoj_token_bota_discord"
DISCORD_CLIENT_ID="id_twojej_aplikacji_discord"
DISCORD_CLIENT_SECRET="sekret_twojej_aplikacji_discord"
DISCORD_REDIRECT_URI="http://localhost:3000/api/auth/callback"

# Serwer WWW & Panel
PORT=3000
JWT_SECRET="dowolny_dlugi_ciag_znakow_do_jwt"

# Spotify (Opcjonalnie, do autoryzacji i playlist)
SPOTIFY_CLIENT_ID=""
SPOTIFY_CLIENT_SECRET=""
SPOTIFY_REDIRECT_URI="http://localhost:3000/api/auth/spotify/callback"

# Gemini AI (Opcjonalnie, do analizy logów i komend AI)
GEMINI_API_KEY=""
```

### 4. Uruchomienie w trybie deweloperskim
```bash
npm run dev
```
Aplikacja oraz serwer uruchomią się pod adresem: `http://localhost:3000`.
- Jeżeli nie podasz tokena Discord, bot automatycznie wejdzie w **Tryb Podglądu (Mock Mode)**, symulując odtwarzacz muzyczny, kolejki, historię i użytkowników.
- Po podaniu `DISCORD_TOKEN`, bot automatycznie połączy się z Discordem i obsłuży prawdziwe kanały głosowe oraz komendy slash!

### 5. Budowa i produkcja
```bash
# Zbuduj frontend i zbundle'uj serwer produkcyjny
npm run build

# Uruchom wersję produkcyjną
npm start
```

---

## 📦 Struktura Projektu

```text
├── server.ts                   # Główny serwer Express, silnik Discord.js + Discord-Player, API & routing
├── src/
│   ├── App.tsx                 # Główny komponent React (nawigacja, stan graczy, obsługa sesji)
│   ├── main.tsx                # Punkt wejścia React 19
│   ├── db.ts                   # Baza danych SQLite (logi, vouchery, zgłoszenia błędów, użytkownicy)
│   ├── types.ts                # Typy TypeScript (odtwarzacz, kolejka, uprawnienia, bot status)
│   ├── adminCommands.ts        # Definicje i obsługa komend administracyjnych slash
│   ├── constants.ts            # Stałe i wersjonowanie changeloga
│   ├── components/             # Reużywalne komponenty (Sidebar, Modale, Odtwarzacz)
│   ├── lib/                    # Narzędzia pomocnicze (zaawansowany downloader, stabilność bota)
│   └── tabs/                   # Główne widoki panelu:
│       ├── DashboardTab.tsx    # Główny panel odtwarzacza, wyszukiwarka, kolejka drag-and-drop
│       ├── HistoryTab.tsx      # Historia odtwarzanych utworów z możliwością ponownego odtworzenia
│       ├── LogsTab.tsx         # Dziennik zdarzeń bota z analizą Gemini AI
│       ├── AdminTab.tsx        # Panel administracyjny (zarządzanie użytkownikami, vouchery, broadcast)
│       ├── SettingsTab.tsx     # Ustawienia audio, integracja ze Spotify, eksport kodu
│       ├── GmailTab.tsx        # Integracja Gmail (Google Workspace)
│       └── GoogleDriveTab.tsx  # Integracja Google Drive
├── temp_discordbot/            # Dodatkowe moduły komend Discord (ekonomia, gry, rozrywka, AI)
├── Dockerfile                  # Gotowy plik do konteneryzacji Docker
└── snajperrr-music-bot-complete.zip # Gotowa spakowana paczka do bezpośredniego pobrania
```

---

## 🎧 Kluczowe Funkcjonalności

1. **Wysokiej Jakości Odtwarzacz Muzyczny**:
   - Obsługa wyszukiwania YouTube, linków bezpośrednich oraz Spotify.
   - Płynny scrubber odtwarzania z wizualizacją i dynamiczną estetyką okładek płyt.
   - Zaawansowane tryby pętli (`brak`, `utwór`, `cała kolejka`) oraz funkcja `Shuffle`.
   - Zmiana kolejności utworów metodą przeciągnij-i-upuść (`dnd-kit`).

2. **Panel Webowy**:
   - Pełna responsywność (Desktop i Mobile) z animacjami `motion`.
   - Możliwość natychmiastowego logowania demo (`Demo Admin` / `Demo User`) bez konieczności konfiguracji OAuth Discord.
   - Statystyki bota na żywo: ping, uptime, zużycie pamięci RAM, liczba serwerów.
   - Bezpośredni przycisk pobierania całej paczki kodu źródłowego (`.ZIP`) na wyciągnięcie ręki.

3. **System Vocherów i Premium**:
   - Generator kodów promocyjnych z ograniczeniem czasowym i limitami użyć.
   - Konfiguracja jakości audio (`standard`, `high`, `ultra`).
