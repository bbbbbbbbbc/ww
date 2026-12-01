import React, { useState } from 'react';
import { History, Music, ExternalLink, Activity, Plus, Play, Search, CheckCircle2, Trash2 } from 'lucide-react';
import { PlayerStatus, HistoryItem } from '../types';

interface HistoryTabProps {
  players: PlayerStatus[];
  handlePlayFromWeb?: (trackOrUrl: any) => void;
  handleClearHistory?: (guildId: string) => void;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({ players, handlePlayFromWeb, handleClearHistory }) => {
  const [filterQuery, setFilterQuery] = useState('');
  const [queuedNotification, setQueuedNotification] = useState<string | null>(null);

  const allHistory = players.flatMap(p => 
    (p.history || []).map(h => ({ ...h, guildName: p.guildName, guildId: p.guildId }))
  ).sort((a, b) => b.playedAt - a.playedAt);

  const filteredHistory = allHistory.filter(item =>
    item.title.toLowerCase().includes(filterQuery.toLowerCase()) ||
    item.author.toLowerCase().includes(filterQuery.toLowerCase())
  );

  const handleQueueTrack = (item: any) => {
    if (handlePlayFromWeb) {
      handlePlayFromWeb({
        url: item.url,
        title: item.title,
        author: item.author,
        duration: typeof item.duration === 'number' ? item.duration : 210
      });
      setQueuedNotification(item.title);
      setTimeout(() => setQueuedNotification(null), 3000);
    }
  };

  const onClearAllHistory = () => {
    if (!window.confirm('Czy na pewno chcesz wyczyścić całą historię odtwarzania?')) return;
    if (handleClearHistory && players.length > 0) {
      players.forEach(p => handleClearHistory(p.guildId));
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      {/* Toast Notification */}
      {queuedNotification && (
        <div className="fixed bottom-6 right-6 z-50 animate-bounce duration-300">
          <div className="flex items-center gap-2.5 px-4 py-3 bg-emerald-950/90 border border-emerald-500/50 text-emerald-200 rounded-2xl shadow-xl text-xs font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Dodano ponownie do kolejki: "{queuedNotification}"</span>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-indigo-500/10 border border-indigo-500/20 rounded-2xl flex items-center justify-center text-indigo-400">
            <History className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-white">Historia Odtwarzania</h2>
            <p className="text-xs text-slate-400 font-medium">Ostatnio odtwarzane utwory ze wszystkich serwerów</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {allHistory.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filtruj historię..."
                value={filterQuery}
                onChange={e => setFilterQuery(e.target.value)}
                className="w-full bg-[#111114] border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          )}

          {allHistory.length > 0 && handleClearHistory && (
            <button
              onClick={onClearAllHistory}
              className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-all border border-transparent hover:border-red-500/20"
              title="Wyczyść całą historię"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {allHistory.length === 0 ? (
        <div className="bg-[#111114] border border-white/5 rounded-3xl p-16 text-center shadow-2xl">
          <div className="w-16 h-16 bg-white/5 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-white/10">
            <Activity className="w-6 h-6 text-slate-500" />
          </div>
          <h3 className="text-white font-bold text-base mb-1">Brak historii odtwarzania</h3>
          <p className="text-slate-400 text-xs max-w-sm mx-auto">Gdy bot odtworzy utwory z YouTube lub Spotify, historia Twojej sesji pojawi się w tym miejscu.</p>
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="bg-[#111114] border border-white/5 rounded-3xl p-12 text-center text-slate-500 text-xs">
          Brak utworów pasujących do frazy "{filterQuery}".
        </div>
      ) : (
        <div className="bg-[#111114] border border-white/5 rounded-3xl p-4 shadow-2xl overflow-hidden">
          <div className="space-y-1.5">
            {filteredHistory.map((item, idx) => (
              <div key={idx} className="flex items-center gap-4 p-3.5 hover:bg-white/[0.04] transition-colors rounded-2xl group border border-transparent hover:border-white/5">
                <div className="w-11 h-11 bg-black/50 rounded-xl flex items-center justify-center border border-white/10 shrink-0 text-indigo-400">
                  <Music className="w-5 h-5" />
                </div>
                
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-bold text-white truncate group-hover:text-indigo-300 transition-colors">
                    {item.title}
                  </h4>
                  <div className="flex items-center gap-2 text-xs text-slate-500 truncate mt-0.5">
                    <span>{item.author}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-400 font-medium">{(item as any).guildName || 'Serwer'}</span>
                    {item.duration && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{item.duration}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="hidden sm:block text-right pr-2">
                    <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {new Date(item.playedAt).toLocaleTimeString()}
                    </p>
                  </div>

                  {handlePlayFromWeb && (
                    <button
                      onClick={() => handleQueueTrack(item)}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-md shadow-indigo-600/20 active:scale-95"
                      title="Dodaj ponownie do kolejki"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Zagraj</span>
                    </button>
                  )}

                  {item.url && (
                    <a 
                      href={item.url} 
                      target="_blank" 
                      rel="noreferrer" 
                      className="p-2 text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl transition-all"
                      title="Otwórz link do utworu"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
