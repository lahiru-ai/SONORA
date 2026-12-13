import React from 'react';
import { Heart, Music, Pause, Play, SkipBack, SkipForward, Maximize2 } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { formatDuration, getArtworkUrl } from '@/utils/format';

export const MiniPlayer: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    togglePlayPause,
    playNext,
    playPrevious,
    toggleFavorite,
    toggleMiniPlayer,
    seek,
  } = useAppStore();

  const artworkUrl = getArtworkUrl(currentTrack?.artwork_path);
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="flex-1 bg-[#181818] flex flex-col justify-between p-3">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-md bg-[#242424] overflow-hidden shrink-0 flex items-center justify-center">
          {artworkUrl ? (
            <img src={artworkUrl} alt={currentTrack?.title} className="w-full h-full object-cover" />
          ) : (
            <Music className="w-5 h-5 text-white/40" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-white truncate">
            {currentTrack?.title || 'No track selected'}
          </p>
          <p className="text-xs text-[#b3b3b3] truncate">
            {currentTrack?.artist_name || 'SONORA'}
          </p>
        </div>

        <div className="flex items-center gap-1">
          {currentTrack && (
            <button
              onClick={() => toggleFavorite(currentTrack.id)}
              className="p-1.5 rounded-full hover:bg-white/10 text-[#b3b3b3] hover:text-white"
              title="Favorite"
            >
              <Heart
                className={`w-4 h-4 ${currentTrack.is_favorite ? 'fill-[#1db954] text-[#1db954]' : ''}`}
              />
            </button>
          )}
          <button
            onClick={() => toggleMiniPlayer()}
            className="p-1.5 rounded-full hover:bg-white/10 text-[#b3b3b3] hover:text-white"
            title="Expand Window"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 mt-1">
        <div className="flex items-center gap-2">
          <button
            onClick={() => playPrevious()}
            className="p-1 text-white/80 hover:text-white transition-colors"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            onClick={() => togglePlayPause()}
            className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 transition-transform"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 fill-black" /> : <Play className="w-3.5 h-3.5 fill-black ml-0.5" />}
          </button>
          <button
            onClick={() => playNext()}
            className="p-1 text-white/80 hover:text-white transition-colors"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 flex items-center gap-2">
          <span className="text-[10px] text-[#b3b3b3] tabular-nums w-8 text-right">
            {formatDuration(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            onChange={(e) => seek(Number(e.target.value))}
            className="sonora-slider flex-1 h-1 rounded-full"
            style={{
              background: `linear-gradient(to right, #1db954 ${progressPct}%, rgba(255,255,255,0.2) ${progressPct}%)`,
            }}
          />
          <span className="text-[10px] text-[#b3b3b3] tabular-nums w-8">
            {formatDuration(duration)}
          </span>
        </div>
      </div>
    </div>
  );
};
