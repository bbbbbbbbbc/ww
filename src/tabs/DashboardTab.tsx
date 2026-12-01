import React, { useState, useEffect, useRef } from 'react';
import { 
  Server, Activity, Clock, Search, Music, Plus, Play, Pause, 
  SkipBack, SkipForward, Volume2, VolumeX, Trash2, Sparkles, ChevronRight, 
  Zap, ListMusic, ExternalLink, Check, Loader2, RefreshCw, Radio, 
  User as UserIcon, X, CheckCircle2, AlertCircle, Shuffle, Repeat, 
  Disc3, Flame, Headphones, Guitar
} from 'lucide-react';
import { 
  BotStatus, 
  PlayerStatus, 
  QueueItem,
  SpotifyPlaylist,
  SpotifyPlaylistTrack
} from '../types';
import { cn } from '../lib/utils';
import { 
  DndContext, 
  closestCenter, 
  DragEndEvent 
} from '@dnd-kit/core';
import { 
  SortableContext, 
  verticalListSortingStrategy, 
  useSortable 
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CHANGELOG } from '../constants';

interface DashboardTabProps {
  status: BotStatus | null;
  players: PlayerStatus[];
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  handleSearch: (e: React.FormEvent) => void;
  isSearching: boolean;
  searchTargetGuild: string;
  setSearchTargetGuild: (v: string) => void;
  searchResults: any[];
  handlePlayFromWeb: (url: string) => void;
  formatTime: (s: number) => string;
  handlePlaybackToggle: (guildId: string, state: any) => void;
  handleVolumeChange: (guildId: string, vol: number) => void;
  handleSkipForward: (guildId: string) => void;
  setClearConfirmGuildId: (id: string | null) => void;
  handleDragEnd: (event: DragEndEvent, guildId: string) => void;
  handleRemoveTrack: (guildId: string, trackId: string) => void;
  sensors: any;
  setShowChangelog: (v: boolean) => void;
  user?: any;
  handleSpotifyLogin?: () => void;
  refreshPlayers?: () => void;
}

// Fallback CSS/SVG Artwork generator for guaranteed Zero-Broken-Image compliance
function PlaylistCoverArt({ id, name, thumbnail }: { id: string; name: string; thumbnail?: string }) {
  const [imageError, setImageError] = useState(false);

  const getStyleForPlaylist = () => {
    if (id.includes('TOP') || id.includes('Top') || name.toLowerCase().includes('top')) {
      return {
        bg: 'from-rose-600 via-pink-600 to-purple-800',
        icon: <Flame className="w-12 h-12 text-white/80" />
      };
    }
    if (id.includes('LEN7') || name.toLowerCase().includes('lo-fi') || name.toLowerCase().includes('lofi')) {
      return {
        bg: 'from-amber-600 via-orange-600 to-indigo-900',
        icon: <Headphones className="w-12 h-12 text-white/80" />
      };
    }
    if (id.includes('Ocg1') || name.toLowerCase().includes('edm') || name.toLowerCase().includes('gaming')) {
      return {
        bg: 'from-cyan-600 via-blue-600 to-emerald-800',
        icon: <Zap className="w-12 h-12 text-white/80" />
      };
    }
    if (id.includes('XRqg') || name.toLowerCase().includes('rock')) {
      return {
        bg: 'from-red-700 via-neutral-800 to-amber-900',
        icon: <Guitar className="w-12 h-12 text-white/80" />
      };
    }
    return {
      bg: 'from-indigo-600 via-purple-600 to-slate-900',
      icon: <Disc3 className="w-12 h-12 text-white/80" />
    };
  };

  const style = getStyleForPlaylist();

  if (thumbnail && !imageError) {
    return (
      <img 
        src={thumbnail} 
        alt={name} 
        referrerPolicy="no-referrer"
        onError={() => setImageError(true)}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
      />
    );
  }

  return (
    <div className={cn("w-full h-full bg-gradient-to-br flex flex-col items-center justify-center p-4 text-center relative overflow-hidden", style.bg)}>
      <div className="absolute inset-0 bg-black/20" />
      <div className="relative z-10 flex flex-col items-center">
        {style.icon}
        <span className="text-[11px] font-black uppercase text-white/90 mt-2 tracking-wider truncate max-w-[90%]">
          {name}
        </span>
      </div>
      <div className="absolute -bottom-6 -right-6 w-20 h-20 rounded-full border-4 border-white/10 opacity-30" />
    </div>
  );
}

// Sortable Queue Item Component
function SortableQueueItem({ item, onRemove }: { item: QueueItem, onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const [imgError, setImgError] = useState(false);
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 100 : 'auto',
    opacity: isDragging ? 0.3 : 1
  };
  return (
    <div ref={setNodeRef} style={style} className="flex gap-3.5 items-center bg-white/[0.03] hover:bg-white/[0.07] transition-all p-3 rounded-2xl group border border-white/5">
      <div {...attributes} {...listeners} className="w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center relative overflow-hidden cursor-grab active:cursor-grabbing bg-white/5 border border-white/5">
         {item.thumbnail && !imgError ? (
           <img 
             src={item.thumbnail} 
             alt="" 
             referrerPolicy="no-referrer" 
             onError={() => setImgError(true)} 
             className="w-full h-full object-cover" 
           />
         ) : (
           <Music className="w-4 h-4 text-slate-400 group-hover:text-indigo-400 transition-colors" />
         )}
      </div>
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-semibold text-slate-200 truncate group-hover:text-white transition-colors">{item.title}</h4>
        <p className="text-xs text-slate-500 truncate">{item.author}</p>
      </div>
      <div className="flex items-center gap-2">
        {item.duration > 0 && (
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {Math.floor(item.duration / 60)}:{String(item.duration % 60).padStart(2, '0')}
          </span>
        )}
        <button 
          onClick={onRemove} 
          className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all" 
          title="Usuń z kolejki"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  status, players, searchQuery, setSearchQuery, handleSearch, isSearching, 
  searchTargetGuild, setSearchTargetGuild, searchResults, handlePlayFromWeb, 
  formatTime, handlePlaybackToggle, handleVolumeChange, handleSkipForward, 
  setClearConfirmGuildId, handleDragEnd, handleRemoveTrack, sensors, setShowChangelog,
  user, handleSpotifyLogin, refreshPlayers
}) => {
  const latestVersion = CHANGELOG[0];

  // Spotify Playlist State
  const [spotifyTab, setSpotifyTab] = useState<'featured' | 'user' | 'custom'>('featured');
  const [playlists, setPlaylists] = useState<SpotifyPlaylist[]>([]);
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(false);
  const [customUserInput, setCustomUserInput] = useState('');
  const [isSpotifyLinked, setIsSpotifyLinked] = useState(!!user?.spotify_access_token);
  
  // Selected playlist for track viewer modal
  const [selectedPlaylist, setSelectedPlaylist] = useState<SpotifyPlaylist | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<SpotifyPlaylistTrack[]>([]);
  const [isLoadingTracks, setIsLoadingTracks] = useState(false);
  const [trackSearchFilter, setTrackSearchFilter] = useState('');
  
  // Action states
  const [queueingTrackId, setQueueingTrackId] = useState<string | null>(null);
  const [isQueueingAll, setIsQueueingAll] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Local animated current time state for smooth 1-second scrubber updates
  const [localTimes, setLocalTimes] = useState<Record<string, number>>({});
  const [mutedStates, setMutedStates] = useState<Record<string, number>>({});

  // Auto-dismiss notification toast
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // Sync initial times from server players
  useEffect(() => {
    const times: Record<string, number> = {};
    for (const p of players) {
      if (p.nowPlaying) {
        times[p.guildId] = p.nowPlaying.current;
      }
    }
    setLocalTimes(times);
  }, [players]);

  // Smooth client-side timer for real-time progress bar ticking
  useEffect(() => {
    const interval = setInterval(() => {
      setLocalTimes(prev => {
        const next = { ...prev };
        for (const p of players) {
          if (p.state === 'playing' && p.nowPlaying && p.nowPlaying.duration > 0) {
            const current = next[p.guildId] !== undefined ? next[p.guildId] : p.nowPlaying.current;
            if (current < p.nowPlaying.duration) {
              next[p.guildId] = current + 1;
            }
          }
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [players]);

  // Seek handler
  const handleSeek = async (guildId: string, duration: number, e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
    const targetSeconds = Math.floor(ratio * duration);

    // Optimistic local update
    setLocalTimes(prev => ({ ...prev, [guildId]: targetSeconds }));

    try {
      await fetch(`/api/players/${guildId}/seek`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ time: targetSeconds })
      });
    } catch (err) {
      console.warn('Seek error:', err);
    }
  };

  // Toggle Mute
  const handleToggleMute = (guildId: string, currentVolume: number) => {
    if (currentVolume > 0) {
      setMutedStates(prev => ({ ...prev, [guildId]: currentVolume }));
      handleVolumeChange(guildId, 0);
    } else {
      const restored = mutedStates[guildId] || 75;
      handleVolumeChange(guildId, restored);
    }
  };

  // Seed Recommended Tracks into empty player
  const handleSeedRecommended = async (guildId: string) => {
    const recommended = [
      { title: 'Espresso', author: 'Sabrina Carpenter', url: 'https://open.spotify.com/track/2qSkXiYOKWJDC9eQI9aUM2', duration: 175 },
      { title: 'Bohemian Rhapsody', author: 'Queen', url: 'https://youtube.com/watch?v=fJ9rUzIMcZQ', duration: 354 },
      { title: 'Midnight Snack', author: 'Purrple Cat', url: 'https://open.spotify.com/track/lofi1', duration: 154 }
    ];
    try {
      await fetch(`/api/players/${guildId}/queue-spotify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tracks: recommended })
      });
      if (refreshPlayers) refreshPlayers();
      setNotification({ message: 'Dodano 3 polecane utwory do odtwarzacza!', type: 'success' });
    } catch {}
  };

  // Toggle Loop Mode (none -> track -> queue -> none)
  const handleToggleLoop = async (guildId: string, currentMode?: string) => {
    const cycle: Record<string, 'none' | 'track' | 'queue'> = {
      none: 'track',
      track: 'queue',
      queue: 'none'
    };
    const nextMode = cycle[currentMode || 'none'] || 'none';
    try {
      await fetch(`/api/players/${guildId}/loop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: nextMode })
      });
      if (refreshPlayers) refreshPlayers();
      const labels = {
        none: 'Pętla wyłączona',
        track: 'Pętla: powtarzaj ten utwór (1)',
        queue: 'Pętla: powtarzaj całą kolejkę (Wszystkie)'
      };
      setNotification({ message: labels[nextMode], type: 'success' });
    } catch {}
  };

  // Shuffle Queue
  const handleShuffleQueue = async (guildId: string) => {
    try {
      const res = await fetch(`/api/players/${guildId}/shuffle`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        if (refreshPlayers) refreshPlayers();
        setNotification({ message: 'Kolejka została pomyślnie przetasowana!', type: 'success' });
      }
    } catch {}
  };

  // Fetch playlists
  const fetchPlaylists = async (type: 'featured' | 'user' | 'custom', customUser?: string) => {
    setIsLoadingPlaylists(true);
    try {
      let url = `/api/spotify/playlists?type=${type}`;
      if (customUser && customUser.trim()) {
        url += `&user=${encodeURIComponent(customUser.trim())}`;
      }
      const res = await fetch(url);
      const data = await res.json();
      if (data.success && Array.isArray(data.playlists)) {
        setPlaylists(data.playlists);
        if (data.linked !== undefined) setIsSpotifyLinked(data.linked);
      } else {
        setPlaylists([]);
      }
    } catch (err) {
      console.error('Error fetching playlists:', err);
      setPlaylists([]);
    } finally {
      setIsLoadingPlaylists(false);
    }
  };

  useEffect(() => {
    fetchPlaylists(spotifyTab);
  }, [spotifyTab]);

  const handleTabChange = (tab: 'featured' | 'user' | 'custom') => {
    setSpotifyTab(tab);
    if (tab !== 'custom') {
      fetchPlaylists(tab);
    }
  };

  const handleLoadCustom = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = customUserInput.trim();
    if (!query) return;

    if (query.includes('spotify.com/playlist/')) {
      setIsLoadingPlaylists(true);
      try {
        const res = await fetch('/api/spotify/extract-playlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: query })
        });
        const data = await res.json();
        if (data.success && data.playlist) {
          setPlaylists([data.playlist]);
          handleOpenPlaylist(data.playlist);
        } else {
          setNotification({ message: data.error || 'Nie udało się wczytać playlisty z linku.', type: 'error' });
        }
      } catch {
        setNotification({ message: 'Błąd podczas wczytywania playlisty.', type: 'error' });
      } finally {
        setIsLoadingPlaylists(false);
      }
      return;
    }

    fetchPlaylists('custom', query);
  };

  const handleOpenPlaylist = async (playlist: SpotifyPlaylist) => {
    setSelectedPlaylist(playlist);
    setTrackSearchFilter('');
    setIsLoadingTracks(true);

    try {
      const res = await fetch(`/api/spotify/playlists/${playlist.id}`);
      const data = await res.json();
      if (data.success && data.playlist && Array.isArray(data.playlist.tracks)) {
        setPlaylistTracks(data.playlist.tracks);
      } else if (playlist.tracks && playlist.tracks.length > 0) {
        setPlaylistTracks(playlist.tracks);
      } else {
        setPlaylistTracks([]);
      }
    } catch {
      if (playlist.tracks && playlist.tracks.length > 0) {
        setPlaylistTracks(playlist.tracks);
      } else {
        setPlaylistTracks([]);
      }
    } finally {
      setIsLoadingTracks(false);
    }
  };

  const effectiveGuildId = searchTargetGuild || (players.length > 0 ? players[0].guildId : 'preview-guild-1');

  const handleQueueTrack = async (track: SpotifyPlaylistTrack) => {
    setQueueingTrackId(track.id);
    try {
      const res = await fetch(`/api/players/${effectiveGuildId}/queue-spotify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tracks: [track] })
      });
      const data = await res.json();
      if (data.success) {
        setNotification({ 
          message: `Dodano do kolejki: "${track.title}" - ${track.author}`, 
          type: 'success' 
        });
        if (refreshPlayers) refreshPlayers();
      } else {
        setNotification({ message: data.error || 'Błąd dodawania utworu.', type: 'error' });
      }
    } catch {
      setNotification({ message: 'Błąd sieci podczas dodawania utworu.', type: 'error' });
    } finally {
      setQueueingTrackId(null);
    }
  };

  const handleQueueEntirePlaylist = async (playlist: SpotifyPlaylist, tracksToQueue?: SpotifyPlaylistTrack[]) => {
    setIsQueueingAll(true);
    let tracks = tracksToQueue || playlistTracks;
    
    if (!tracks || tracks.length === 0) {
      try {
        const res = await fetch(`/api/spotify/playlists/${playlist.id}`);
        const data = await res.json();
        if (data.success && data.playlist?.tracks) {
          tracks = data.playlist.tracks;
        }
      } catch {}
    }

    if (!tracks || tracks.length === 0) {
      setNotification({ message: 'Ta playlista nie zawiera utworów do pobrania.', type: 'error' });
      setIsQueueingAll(false);
      return;
    }

    try {
      const res = await fetch(`/api/players/${effectiveGuildId}/queue-spotify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tracks })
      });
      const data = await res.json();
      if (data.success) {
        const count = data.queuedCount || tracks.length;
        setNotification({ 
          message: `Pomyślnie dodano ${count} utworów z playlisty "${playlist.name}" do odtwarzacza!`, 
          type: 'success' 
        });
        if (refreshPlayers) refreshPlayers();
      } else {
        setNotification({ message: data.error || 'Nie udało się dodać playlisty.', type: 'error' });
      }
    } catch {
      setNotification({ message: 'Błąd połączenia podczas importowania playlisty.', type: 'error' });
    } finally {
      setIsQueueingAll(false);
    }
  };

  const filteredPlaylistTracks = playlistTracks.filter(t => 
    t.title.toLowerCase().includes(trackSearchFilter.toLowerCase()) ||
    t.author.toLowerCase().includes(trackSearchFilter.toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto space-y-8 relative">
      {/* Toast Notification Container */}
      {notification && (
        <div className="fixed bottom-6 right-6 z-50 animate-bounce duration-300">
          <div className={cn(
            "flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-2xl border backdrop-blur-md text-sm font-semibold transition-all",
            notification.type === 'success' 
              ? "bg-emerald-950/95 border-emerald-500/50 text-emerald-200 shadow-emerald-500/20" 
              : "bg-red-950/95 border-red-500/50 text-red-200 shadow-red-500/20"
          )}>
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
            )}
            <span>{notification.message}</span>
            <button onClick={() => setNotification(null)} className="ml-2 hover:opacity-75">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* What's New Card */}
      <div 
        onClick={() => setShowChangelog(true)}
        className="bg-gradient-to-r from-indigo-950/40 via-purple-950/30 to-indigo-950/20 border border-indigo-500/20 rounded-3xl p-6 relative overflow-hidden group cursor-pointer hover:border-indigo-500/40 transition-all"
      >
        <div className="flex flex-col md:flex-row md:items-center gap-5 relative z-10">
          <div className="w-12 h-12 bg-indigo-500/20 rounded-2xl flex items-center justify-center shrink-0 border border-indigo-500/30">
            <Sparkles className="w-6 h-6 text-indigo-400 group-hover:scale-110 transition-transform" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2.5 mb-1 text-xs">
              <span className="font-bold text-indigo-400">v{latestVersion.version}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <h3 className="text-base font-bold text-white">{latestVersion.title}</h3>
            </div>
            <p className="text-xs text-slate-400 font-medium">
              Dodano {latestVersion.features.length} nowe funkcje i ulepszenia silnika audio.
            </p>
          </div>
          <div className="shrink-0 flex items-center gap-1.5 text-indigo-400 text-xs font-bold group-hover:translate-x-1 transition-transform">
            <span>Zobacz dziennik zmian</span>
            <ChevronRight className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Top System Metrics (Clean Anti-Slop Strict Numeric Presentation) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-[#111114] border border-white/5 rounded-3xl p-5 shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Serwery</span>
            <Server className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono tabular-nums text-white">{status?.guilds || 0}</span>
            <span className="text-xs text-slate-500">połączonych</span>
          </div>
        </div>

        <div className="bg-[#111114] border border-white/5 rounded-3xl p-5 shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Gateway Ping</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-bold font-mono tabular-nums text-emerald-400">{status?.ping || 0}</span>
            <span className="text-xs text-slate-500">ms</span>
          </div>
        </div>

        <div className="bg-[#111114] border border-white/5 rounded-3xl p-5 shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Czas Pracy</span>
            <Clock className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="flex items-baseline">
            <span className="text-3xl font-bold font-mono tabular-nums text-white">{formatTime(status?.uptime || 0)}</span>
          </div>
        </div>

        <div className="bg-[#111114] border border-white/5 rounded-3xl p-5 shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Pamięć RAM</span>
            <Zap className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-bold font-mono tabular-nums text-indigo-400">{status?.memory?.rss || '0'}</span>
            <span className="text-xs text-slate-500">MB</span>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* ACTIVE MUSIC PLAYERS SECTION                            */}
      {/* ======================================================== */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Music className="w-5 h-5 text-indigo-400" />
            Aktywny Odtwarzacz Muzyki
          </h3>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {players.length} {players.length === 1 ? 'serwer' : 'serwery'}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {players.map(player => {
            const currentSeconds = localTimes[player.guildId] !== undefined 
              ? localTimes[player.guildId] 
              : (player.nowPlaying?.current || 0);
            const totalSeconds = player.nowPlaying?.duration || 0;
            const progressRatio = totalSeconds > 0 ? Math.min(1, currentSeconds / totalSeconds) : 0;

            return (
              <div key={player.guildId} className="bg-[#111114] border border-white/5 rounded-3xl p-6 shadow-2xl relative overflow-hidden flex flex-col justify-between">
                {/* Ambient Glow */}
                <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

                <div>
                  {/* Player Server Header */}
                  <div className="flex justify-between items-center mb-6">
                    <div className="flex items-center gap-2 text-slate-400 bg-white/5 px-3 py-1.5 rounded-full text-xs font-semibold">
                      <Server className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-white">{player.guildName}</span>
                      <span className="text-slate-500">#{player.channelName}</span>
                    </div>
                    <span className="text-xs text-slate-400 font-mono tabular-nums">
                      {player.queue.length} w kolejce
                    </span>
                  </div>

                  {/* Now Playing Hero */}
                  <div className="flex gap-5 mb-6">
                    <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl bg-black/50 overflow-hidden shrink-0 flex items-center justify-center border border-white/10 shadow-xl relative group">
                      {player.nowPlaying?.thumbnail ? (
                        <img 
                          src={player.nowPlaying.thumbnail} 
                          alt="" 
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover" 
                        />
                      ) : (
                        <Disc3 className="w-12 h-12 text-slate-700 animate-spin" />
                      )}

                      {/* Equalizer Waveform overlay when playing */}
                      {player.state === 'playing' && player.nowPlaying && (
                        <div className="absolute bottom-2 right-2 flex items-end gap-1 px-2 py-1 bg-black/70 backdrop-blur-sm rounded-lg">
                          <span className="w-1 h-3 bg-indigo-400 animate-pulse" />
                          <span className="w-1 h-5 bg-indigo-400 animate-bounce" />
                          <span className="w-1 h-2 bg-indigo-400 animate-pulse" />
                          <span className="w-1 h-4 bg-indigo-400 animate-bounce" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 mb-1">
                        Teraz Odtwarzane
                      </span>
                      <h2 className="text-lg sm:text-xl font-bold text-white truncate leading-tight mb-1" title={player.nowPlaying?.title}>
                        {player.nowPlaying?.title || 'Brak utworu'}
                      </h2>
                      <p className="text-xs text-slate-400 font-medium truncate mb-2">
                        {player.nowPlaying?.author || 'Wybierz utwór z wyszukiwarki lub playlisty'}
                      </p>

                      {/* Quick seed action if empty */}
                      {!player.nowPlaying && (
                        <button
                          onClick={() => handleSeedRecommended(player.guildId)}
                          className="self-start text-[11px] text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1.5 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Załaduj polecane hity
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Interactive Progress Bar & Scrubbing */}
                  <div className="space-y-1.5 mb-6">
                    <div 
                      onClick={(e) => totalSeconds > 0 && handleSeek(player.guildId, totalSeconds, e)}
                      className="h-2 bg-white/10 hover:bg-white/20 rounded-full overflow-hidden cursor-pointer relative group transition-all"
                      title="Kliknij, aby przewinąć utwór"
                    >
                      <div 
                        className="h-full bg-indigo-500 group-hover:bg-indigo-400 rounded-full transition-all duration-300 relative"
                        style={{ width: `${progressRatio * 100}%` }}
                      >
                        <span className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full shadow opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </div>

                    <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
                      <span>{formatTime(currentSeconds)}</span>
                      <span>{totalSeconds === 0 ? 'LIVE' : formatTime(totalSeconds)}</span>
                    </div>
                  </div>

                  {/* Control Console */}
                  <div className="bg-[#18181B] border border-white/5 rounded-2xl p-4 flex items-center justify-between gap-4">
                    {/* Volume Controls */}
                    <div className="flex items-center gap-2.5">
                      <button 
                        onClick={() => handleToggleMute(player.guildId, player.volume)}
                        className="text-slate-400 hover:text-white transition-colors"
                        title={player.volume === 0 ? "Włącz dźwięk" : "Wycisz"}
                      >
                        {player.volume === 0 ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                      <input 
                        type="range" 
                        min="0" 
                        max="100" 
                        value={player.volume} 
                        onChange={e => handleVolumeChange(player.guildId, parseInt(e.target.value))} 
                        className="w-16 sm:w-20 h-1 accent-indigo-500 bg-white/10 rounded-lg cursor-pointer" 
                      />
                      <span className="text-[10px] font-mono text-slate-500 tabular-nums w-7">
                        {player.volume}%
                      </span>
                    </div>

                    {/* Central Playback Controls */}
                    <div className="flex items-center gap-2.5">
                      <button 
                        onClick={() => handleToggleLoop(player.guildId, player.loopMode)}
                        className={cn(
                          "p-2 rounded-xl transition-all relative",
                          player.loopMode && player.loopMode !== 'none'
                            ? "bg-indigo-600/20 text-indigo-400 border border-indigo-500/30"
                            : "text-slate-400 hover:text-white hover:bg-white/5"
                        )}
                        title={
                          player.loopMode === 'track' 
                            ? "Pętla: ten utwór (kliknij, aby zmienić)" 
                            : player.loopMode === 'queue' 
                              ? "Pętla: cała kolejka (kliknij, aby wyłączyć)" 
                              : "Pętla wyłączona (kliknij, aby włączyć)"
                        }
                      >
                        <Repeat className="w-4 h-4" />
                        {player.loopMode === 'track' && (
                          <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-indigo-500 text-white rounded-full text-[9px] font-black flex items-center justify-center">
                            1
                          </span>
                        )}
                      </button>

                      <button 
                        onClick={() => handlePlaybackToggle(player.guildId, player.state)} 
                        className="w-11 h-11 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl flex items-center justify-center shadow-lg shadow-indigo-600/30 hover:scale-105 active:scale-95 transition-all"
                        title={player.state === 'playing' ? "Pauza" : "Odtwarzaj"}
                      >
                        {player.state === 'playing' ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
                      </button>
                      <button 
                        onClick={() => handleSkipForward(player.guildId)} 
                        className="p-2 text-slate-400 hover:text-white hover:bg-white/5 rounded-xl transition-all"
                        title="Następny utwór"
                      >
                        <SkipForward className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Clear Queue Button */}
                    <div>
                      <button 
                        onClick={() => setClearConfirmGuildId(player.guildId)} 
                        className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-all" 
                        title="Wyczyść kolejkę"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Upcoming Queue List */}
                <div className="mt-6 pt-5 border-t border-white/5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Następne w kolejce
                    </span>
                    <div className="flex items-center gap-2">
                      {player.queue.length > 1 && (
                        <button
                          onClick={() => handleShuffleQueue(player.guildId)}
                          className="px-2 py-1 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 border border-white/5"
                          title="Przetasuj kolejkę losowo"
                        >
                          <Shuffle className="w-3 h-3 text-indigo-400" />
                          <span>Przetasuj</span>
                        </button>
                      )}
                      <span className="text-xs font-mono text-slate-500">
                        {player.queue.length} pozycji
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1.5 custom-scrollbar">
                    {player.queue.length === 0 ? (
                      <div className="py-6 text-center text-slate-500 text-xs font-medium border border-dashed border-white/5 rounded-2xl flex flex-col items-center gap-2">
                        <span>Kolejka jest pusta.</span>
                        <button
                          onClick={() => handleSeedRecommended(player.guildId)}
                          className="px-3 py-1 bg-white/5 hover:bg-white/10 text-indigo-400 rounded-lg text-xs font-bold transition-colors"
                        >
                          Dodaj proponowane utwory
                        </button>
                      </div>
                    ) : (
                      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={e => handleDragEnd(e, player.guildId)}>
                        <SortableContext items={player.queue.map(t => t.id)} strategy={verticalListSortingStrategy}>
                          {player.queue.map(item => (
                            <SortableQueueItem 
                              key={item.id} 
                              item={item} 
                              onRemove={() => handleRemoveTrack(player.guildId, item.id)} 
                            />
                          ))}
                        </SortableContext>
                      </DndContext>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ======================================================== */}
      {/* SPOTIFY PUBLIC PLAYLISTS FEATURE                        */}
      {/* ======================================================== */}
      <div className="bg-[#111114] border border-[#1DB954]/25 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        {/* Glow */}
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-[#1DB954]/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-[#1DB954]/15 rounded-2xl flex items-center justify-center border border-[#1DB954]/30 shadow-lg shadow-[#1DB954]/10 shrink-0">
              <ListMusic className="w-6 h-6 text-[#1DB954]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-black text-white">Publiczne Playlisty Spotify</h3>
                <span className="px-2 py-0.5 bg-[#1DB954]/20 text-[#1DB954] text-[10px] font-bold rounded-md">
                  Direct Import
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Przeglądaj publiczne playlisty i dodawaj utwory do odtwarzacza jednym kliknięciem
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isSpotifyLinked ? (
              <span className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1DB954]/10 text-[#1DB954] text-xs font-bold rounded-xl border border-[#1DB954]/20">
                <span className="w-2 h-2 rounded-full bg-[#1DB954] animate-pulse" />
                Spotify Połączone
              </span>
            ) : handleSpotifyLogin ? (
              <button
                onClick={handleSpotifyLogin}
                className="flex items-center gap-2 px-3.5 py-1.5 bg-[#1DB954]/20 hover:bg-[#1DB954] text-[#1DB954] hover:text-black font-bold text-xs rounded-xl border border-[#1DB954]/30 transition-all shadow-md active:scale-95"
              >
                <UserIcon className="w-3.5 h-3.5" />
                Połącz Spotify
              </button>
            ) : null}

            <button
              onClick={() => fetchPlaylists(spotifyTab, spotifyTab === 'custom' ? customUserInput : undefined)}
              className="p-2 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-xl border border-white/10 transition-all"
              title="Odśwież playlisty"
              disabled={isLoadingPlaylists}
            >
              <RefreshCw className={cn("w-4 h-4", isLoadingPlaylists && "animate-spin text-[#1DB954]")} />
            </button>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex flex-wrap items-center gap-2 mb-6 border-b border-white/5 pb-4">
          <button
            onClick={() => handleTabChange('featured')}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2",
              spotifyTab === 'featured'
                ? "bg-[#1DB954] text-black shadow-lg shadow-[#1DB954]/20"
                : "bg-[#18181B] text-slate-400 hover:text-white border border-white/5"
            )}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Wyróżnione Hity
          </button>

          <button
            onClick={() => handleTabChange('user')}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2",
              spotifyTab === 'user'
                ? "bg-[#1DB954] text-black shadow-lg shadow-[#1DB954]/20"
                : "bg-[#18181B] text-slate-400 hover:text-white border border-white/5"
            )}
          >
            <UserIcon className="w-3.5 h-3.5" />
            Moje Playlisty
            {isSpotifyLinked && <span className="w-1.5 h-1.5 rounded-full bg-white ml-0.5" />}
          </button>

          <button
            onClick={() => handleTabChange('custom')}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2",
              spotifyTab === 'custom'
                ? "bg-[#1DB954] text-black shadow-lg shadow-[#1DB954]/20"
                : "bg-[#18181B] text-slate-400 hover:text-white border border-white/5"
            )}
          >
            <Search className="w-3.5 h-3.5" />
            Własny Profil / Link
          </button>
        </div>

        {/* Custom Input Bar */}
        {spotifyTab === 'custom' && (
          <form onSubmit={handleLoadCustom} className="mb-6 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  placeholder="Wpisz profil Spotify (np. spotify, lofigirl) lub link (https://open.spotify.com/playlist/...)"
                  value={customUserInput}
                  onChange={e => setCustomUserInput(e.target.value)}
                  className="w-full bg-[#18181B] border border-white/10 text-white rounded-xl pl-11 pr-4 py-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#1DB954]"
                />
              </div>
              <button
                type="submit"
                disabled={isLoadingPlaylists || !customUserInput.trim()}
                className="px-6 py-3 bg-[#1DB954] hover:bg-[#1ed760] text-black font-bold text-xs rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2 shrink-0 shadow-lg shadow-[#1DB954]/20"
              >
                {isLoadingPlaylists ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Wczytaj
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="text-[10px] uppercase font-bold text-slate-500">Polecane profile:</span>
              {['spotify', 'lofigirl', 'nocopyrightsounds', 'trapnation'].map(creator => (
                <button
                  key={creator}
                  type="button"
                  onClick={() => {
                    setCustomUserInput(creator);
                    fetchPlaylists('custom', creator);
                  }}
                  className="px-2.5 py-1 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg border border-white/5 transition-colors font-mono text-[11px]"
                >
                  @{creator}
                </button>
              ))}
            </div>
          </form>
        )}

        {/* Playlist Grid */}
        {isLoadingPlaylists ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="w-8 h-8 text-[#1DB954] animate-spin" />
            <p className="text-xs font-medium">Ładowanie playlist ze Spotify...</p>
          </div>
        ) : playlists.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-xs font-medium border border-dashed border-white/5 rounded-2xl">
            Nie znaleziono playlist w tej kategorii.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {playlists.map((playlist) => (
              <div 
                key={playlist.id}
                className="bg-[#18181B] hover:bg-[#202024] border border-white/5 hover:border-[#1DB954]/40 rounded-2xl p-4 transition-all group flex flex-col shadow-lg"
              >
                {/* Artwork */}
                <div className="relative aspect-square rounded-xl overflow-hidden mb-3 bg-black/40 flex items-center justify-center group-hover:shadow-lg group-hover:shadow-[#1DB954]/10 transition-all">
                  <PlaylistCoverArt id={playlist.id} name={playlist.name} thumbnail={playlist.thumbnail} />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                    <span className="text-[10px] font-bold text-white bg-[#1DB954]/80 px-2 py-0.5 rounded-md">
                      {playlist.totalTracks} utworów
                    </span>
                  </div>
                </div>

                {/* Playlist Info */}
                <div className="flex-1 min-w-0 mb-3">
                  <h4 className="font-bold text-white text-sm truncate group-hover:text-[#1DB954] transition-colors" title={playlist.name}>
                    {playlist.name}
                  </h4>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    {playlist.owner}
                  </p>
                  {playlist.description && (
                    <p className="text-[11px] text-slate-500 line-clamp-1 mt-1" title={playlist.description}>
                      {playlist.description}
                    </p>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5">
                  <button
                    onClick={() => handleOpenPlaylist(playlist)}
                    className="px-3 py-2 bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5"
                    title="Zobacz utwory w playliście"
                  >
                    <ListMusic className="w-3.5 h-3.5 text-indigo-400" />
                    Utwory
                  </button>

                  <button
                    onClick={() => handleQueueEntirePlaylist(playlist)}
                    disabled={isQueueingAll}
                    className="px-3 py-2 bg-[#1DB954]/15 hover:bg-[#1DB954] text-[#1DB954] hover:text-black text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50"
                    title="Dodaj całą playlistę do odtwarzacza"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Dodaj
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Track Viewer Modal */}
      {selectedPlaylist && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="bg-[#111114] border border-white/10 rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-6 border-b border-white/5 flex items-start gap-4 bg-gradient-to-b from-white/[0.04] to-transparent">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-black/40 shrink-0 border border-white/10 shadow-xl">
                <PlaylistCoverArt id={selectedPlaylist.id} name={selectedPlaylist.name} thumbnail={selectedPlaylist.thumbnail} />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#1DB954]/20 text-[#1DB954]">
                    Playlista
                  </span>
                  <span className="text-xs text-slate-400 font-mono">
                    {playlistTracks.length} utworów
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-white truncate mb-1">
                  {selectedPlaylist.name}
                </h3>
                <p className="text-xs text-slate-400">
                  Twórca: <span className="text-white font-medium">{selectedPlaylist.owner}</span>
                </p>
                {selectedPlaylist.description && (
                  <p className="text-xs text-slate-500 mt-2 line-clamp-2">
                    {selectedPlaylist.description}
                  </p>
                )}
              </div>

              <button 
                onClick={() => setSelectedPlaylist(null)}
                className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-all shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter Bar inside Modal */}
            <div className="p-4 bg-[#18181B] border-b border-white/5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filtruj utwory w playliście..."
                  value={trackSearchFilter}
                  onChange={e => setTrackSearchFilter(e.target.value)}
                  className="w-full bg-[#111114] border border-white/10 rounded-xl pl-9 pr-4 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-[#1DB954]"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleQueueEntirePlaylist(selectedPlaylist, filteredPlaylistTracks)}
                  disabled={isQueueingAll || filteredPlaylistTracks.length === 0}
                  className="flex-1 sm:flex-initial px-4 py-2 bg-[#1DB954] hover:bg-[#1ed760] text-black font-bold text-xs rounded-xl transition-all shadow-lg shadow-[#1DB954]/20 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isQueueingAll ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Dodawanie...
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      Dodaj wszystkie ({filteredPlaylistTracks.length})
                    </>
                  )}
                </button>
                {selectedPlaylist.externalUrl && (
                  <a
                    href={selectedPlaylist.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-xl transition-all"
                    title="Otwórz w Spotify"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            </div>

            {/* Track Items */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
              {isLoadingTracks ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400">
                  <Loader2 className="w-8 h-8 text-[#1DB954] animate-spin" />
                  <p className="text-xs">Wczytywanie utworów...</p>
                </div>
              ) : filteredPlaylistTracks.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs">
                  {trackSearchFilter ? 'Brak utworów pasujących do filtra.' : 'Playlista jest pusta.'}
                </div>
              ) : (
                filteredPlaylistTracks.map((track, idx) => (
                  <div
                    key={track.id || idx}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/5 transition-all group"
                  >
                    <span className="w-6 text-center text-xs font-mono text-slate-500 group-hover:text-slate-300">
                      {idx + 1}
                    </span>

                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-black/40 shrink-0 border border-white/5 flex items-center justify-center text-slate-400">
                      {track.thumbnail ? (
                        <img src={track.thumbnail} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      ) : (
                        <Music className="w-4 h-4" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-semibold text-white truncate group-hover:text-[#1DB954] transition-colors">
                        {track.title}
                      </h4>
                      <p className="text-xs text-slate-400 truncate">
                        {track.author}
                      </p>
                    </div>

                    <span className="text-xs font-mono text-slate-500 tabular-nums px-2">
                      {track.durationFormatted || formatTime(track.duration)}
                    </span>

                    <button
                      onClick={() => handleQueueTrack(track)}
                      disabled={queueingTrackId === track.id}
                      className="p-2 rounded-xl bg-white/5 hover:bg-[#1DB954] text-slate-300 hover:text-black transition-all shrink-0 active:scale-95 disabled:opacity-50"
                      title="Dodaj utwór do kolejki"
                    >
                      {queueingTrackId === track.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Search Music Form */}
      <div className="bg-[#111114] border border-white/5 rounded-3xl p-6 shadow-2xl">
        <form onSubmit={handleSearch} className="flex flex-col md:flex-row gap-4 mb-6">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input 
              type="text" 
              placeholder="Wyszukaj utwór lub wklej bezpośredni link (YouTube, Spotify)..." 
              className="w-full bg-[#18181B] border border-white/10 text-white rounded-xl pl-11 pr-4 py-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#5865F2]" 
              value={searchQuery} 
              onChange={e => setSearchQuery(e.target.value)} 
            />
            <button 
              type="submit" 
              className="absolute right-1 top-1 bottom-1 bg-[#5865F2] hover:bg-[#4752c4] text-white px-4 rounded-lg text-xs font-bold disabled:opacity-50 transition-colors" 
              disabled={isSearching}
            >
              {isSearching ? 'Szukanie...' : 'Szukaj'}
            </button>
          </div>
          {players.length > 1 && (
            <select 
              className="bg-[#18181B] border border-white/10 text-white text-xs rounded-xl px-4 py-3" 
              value={searchTargetGuild} 
              onChange={e => setSearchTargetGuild(e.target.value)}
            >
              <option value="">Wybierz serwer</option>
              {players.map(p => <option key={p.guildId} value={p.guildId}>{p.guildName}</option>)}
            </select>
          )}
        </form>

        {searchResults.length > 0 && (
          <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-2 custom-scrollbar">
            {searchResults.map((track, idx) => (
              <div key={idx} className="flex items-center gap-4 bg-[#18181B] hover:bg-white/[0.04] border border-white/5 rounded-2xl p-3 transition-colors group">
                <div className="w-11 h-11 rounded-xl bg-black/50 overflow-hidden shrink-0 border border-white/10 flex items-center justify-center text-indigo-400">
                  {track.thumbnail ? (
                    <img src={track.thumbnail} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : (
                    <Music className="w-5 h-5" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-semibold text-slate-200 truncate group-hover:text-white transition-colors">{track.title}</h4>
                  <p className="text-xs text-slate-500 truncate">{track.author}</p>
                </div>
                <span className="text-xs font-mono text-slate-400 tabular-nums hidden sm:block shrink-0 px-2 py-1 bg-black/30 rounded-md">
                  {track.duration}
                </span>
                <button 
                  onClick={() => {
                    handlePlayFromWeb(track);
                    setNotification({ message: `Dodano do kolejki: "${track.title}"`, type: 'success' });
                  }} 
                  className="shrink-0 w-9 h-9 flex items-center justify-center bg-white/5 hover:bg-[#5865F2] hover:text-white text-slate-400 rounded-xl transition-all shadow-md active:scale-95"
                  title="Dodaj utwór do kolejki"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
