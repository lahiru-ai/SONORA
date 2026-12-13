import React from 'react';
import { ArrowDown, ArrowUp, Music, Trash2, X } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { cn, formatDuration, getArtworkUrl } from '@/utils/format';

export const QueueDrawer: React.FC = () => {
  const {
    showQueuePanel,
    setShowQueuePanel,
    queue,
    queueIndex,
    currentTrack,
    playTrack,
    removeFromQueue,
    reorderQueue,
    clearQueue,
  } = useAppStore();

  if (!showQueuePanel) return null;

  return (
    <aside className="w-80 bg-[#181818] border-l border-white/10 flex flex-col h-full shrink-0">
      <div className="p-4 border-b border-white/10 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-white">Playback Queue</h2>
          <p className="text-xs text-[#b3b3b3]">{queue.length} tracks</p>
        </div>
        <div className="flex items-center gap-1">
          {queue.length > 1 && (
            <button
              onClick={() => clearQueue()}
              className="text-xs px-2 py-1 rounded text-[#b3b3b3] hover:text-white hover:bg-white/10 transition-colors"
            >
              Clear
            </button>
          )}
          <button
            onClick={() => setShowQueuePanel(false)}
            className="p-1.5 rounded hover:bg-white/10 text-[#b3b3b3] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {queue.length === 0 ? (
          <div className="text-center py-12 px-4 text-[#b3b3b3] text-xs">
            Queue is empty. Play a song or add tracks to queue.
          </div>
        ) : (
          queue.map((track, idx) => {
            const isCurrent = idx === queueIndex || track.id === currentTrack?.id;
            const art = getArtworkUrl(track.artwork_path);
            return (
              <div
                key={`${track.id}-${idx}`}
                className={cn(
                  'group flex items-center gap-2.5 p-2 rounded-md transition-colors',
                  isCurrent ? 'bg-[#242424]' : 'hover:bg-white/5'
                )}
              >
                <div
                  onClick={() => playTrack(track, queue)}
                  className="w-10 h-10 rounded bg-[#2a2a2a] overflow-hidden shrink-0 flex items-center justify-center cursor-pointer"
                >
                  {art ? (
                    <img src={art} alt={track.title} className="w-full h-full object-cover" />
                  ) : (
                    <Music className="w-4 h-4 text-white/30" />
                  )}
                </div>

                <div
                  onClick={() => playTrack(track, queue)}
                  className="flex-1 min-w-0 cursor-pointer"
                >
                  <p
                    className={cn(
                      'text-xs font-medium truncate',
                      isCurrent ? 'text-[#1db954]' : 'text-white'
                    )}
                  >
                    {track.title}
                  </p>
                  <p className="text-[11px] text-[#b3b3b3] truncate">
                    {track.artist_name} • {formatDuration(track.duration)}
                  </p>
                </div>

                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => reorderQueue(idx, idx - 1)}
                    disabled={idx === 0}
                    className="p-1 rounded hover:bg-white/10 text-[#b3b3b3] hover:text-white disabled:opacity-30"
                    title="Move Up"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => reorderQueue(idx, idx + 1)}
                    disabled={idx === queue.length - 1}
                    className="p-1 rounded hover:bg-white/10 text-[#b3b3b3] hover:text-white disabled:opacity-30"
                    title="Move Down"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => removeFromQueue(idx)}
                    className="p-1 rounded hover:bg-white/10 text-[#b3b3b3] hover:text-red-400"
                    title="Remove from Queue"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
