import React, { useState } from 'react';
import {
  Heart,
  ListMusic,
  Mic2,
  Moon,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { cn, formatDuration, getArtworkUrl } from '@/utils/format';

export const PlayerBar: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    muted,
    shuffle,
    repeatMode,
    showQueuePanel,
    showEqModal,
    showLyricsPanel,
    sleepTimerMinutes,
    settings,
    togglePlayPause,
    playNext,
    playPrevious,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    toggleFavorite,
    setShowQueuePanel,
    setShowEqModal,
    setShowLyricsPanel,
    setSleepTimer,
  } = useAppStore();

  const [showSleepMenu, setShowSleepMenu] = useState(false);

  const artworkUrl = getArtworkUrl(currentTrack?.artwork_path);
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const volPct = muted ? 0 : volume * 100;

  return (
    <footer className="h-[88px] bg-[#181818] border-t border-white/10 px-4 flex items-center justify-between gap-4 shrink-0 relative z-20">
      {/* Left: Track Info */}
      <div className="flex items-center gap-3 w-[28%] min-w-[220px]">
        <div className="w-14 h-14 rounded-md bg-[#242424] overflow-hidden shrink-0 flex items-center justify-center shadow-md">
          {artworkUrl ? (
            <img src={artworkUrl} alt={currentTrack?.title} className="w-full h-full object-cover" />
          ) : (
            <Music className="w-6 h-6 text-white/30" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white truncate">
            {currentTrack ? currentTrack.title : 'SONORA Player'}
          </p>
          <p className="text-xs text-[#b3b3b3] truncate">
            {currentTrack ? currentTrack.artist_name : 'Select a track to play'}
          </p>
        </div>

        {currentTrack && (
          <button
            onClick={() => toggleFavorite(currentTrack.id)}
            title={currentTrack.is_favorite ? 'Remove from Favorites' : 'Add to Favorites'}
            className="p-2 rounded-full hover:bg-white/10 text-[#b3b3b3] hover:text-white transition-colors"
          >
            <Heart
              className={cn(
                'w-4 h-4 transition-transform',
                currentTrack.is_favorite && 'fill-[#1db954] text-[#1db954] scale-110'
              )}
            />
          </button>
        )}
      </div>

      {/* Center: Transport Controls + Progress */}
      <div className="flex flex-col items-center max-w-[540px] w-[44%] gap-1.5">
        <div className="flex items-center gap-5">
          <button
            onClick={() => toggleShuffle()}
            title="Shuffle (Ctrl+S)"
            className={cn(
              'p-1.5 rounded-full transition-colors relative',
              shuffle ? 'text-[#1db954]' : 'text-[#b3b3b3] hover:text-white'
            )}
          >
            <Shuffle className="w-4 h-4" />
            {shuffle && <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#1db954]" />}
          </button>

          <button
            onClick={() => playPrevious()}
            title="Previous"
            className="p-1.5 text-[#b3b3b3] hover:text-white transition-colors"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </button>

          <button
            onClick={() => togglePlayPause()}
            title="Play / Pause (Space)"
            className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shadow"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-black" />
            ) : (
              <Play className="w-4 h-4 fill-black ml-0.5" />
            )}
          </button>

          <button
            onClick={() => playNext()}
            title="Next"
            className="p-1.5 text-[#b3b3b3] hover:text-white transition-colors"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>

          <button
            onClick={() => cycleRepeat()}
            title={`Repeat: ${repeatMode}`}
            className={cn(
              'p-1.5 rounded-full transition-colors relative',
              repeatMode !== 'off' ? 'text-[#1db954]' : 'text-[#b3b3b3] hover:text-white'
            )}
          >
            {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
            {repeatMode !== 'off' && (
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#1db954]" />
            )}
          </button>
        </div>

        <div className="w-full flex items-center gap-2.5">
          <span className="text-[11px] text-[#b3b3b3] tabular-nums w-10 text-right">
            {formatDuration(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={Math.min(currentTime, duration || 100)}
            onChange={(e) => seek(Number(e.target.value))}
            disabled={!currentTrack}
            className="sonora-slider flex-1 h-1 rounded-full"
            style={{
              background: `linear-gradient(to right, #1db954 ${progressPct}%, rgba(255,255,255,0.2) ${progressPct}%)`,
            }}
          />
          <span className="text-[11px] text-[#b3b3b3] tabular-nums w-10">
            {formatDuration(duration)}
          </span>
        </div>
      </div>

      {/* Right: Lyrics, Sleep Timer, Queue, EQ, Volume */}
      <div className="flex items-center justify-end gap-2 w-[28%] min-w-[220px]">
        <button
          onClick={() => setShowLyricsPanel(!showLyricsPanel)}
          title="Lyrics"
          className={cn(
            'p-2 rounded-md transition-colors',
            showLyricsPanel ? 'text-[#1db954] bg-white/10' : 'text-[#b3b3b3] hover:text-white hover:bg-white/5'
          )}
        >
          <Mic2 className="w-4 h-4" />
        </button>

        <div className="relative">
          <button
            onClick={() => setShowSleepMenu((v) => !v)}
            title="Sleep Timer"
            className={cn(
              'p-2 rounded-md transition-colors',
              sleepTimerMinutes ? 'text-[#1db954] bg-white/10' : 'text-[#b3b3b3] hover:text-white hover:bg-white/5'
            )}
          >
            <Moon className="w-4 h-4" />
          </button>
          {showSleepMenu && (
            <div className="absolute bottom-11 right-0 w-44 bg-[#242424] border border-white/10 rounded-lg shadow-2xl py-1.5 z-50">
              <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#b3b3b3]">
                Sleep Timer
              </p>
              {[15, 30, 45, 60].map((min) => (
                <button
                  key={min}
                  onClick={() => {
                    setSleepTimer(min);
                    setShowSleepMenu(false);
                  }}
                  className={cn(
                    'w-full text-left px-3 py-1.5 text-xs hover:bg-white/10 transition-colors',
                    sleepTimerMinutes === min ? 'text-[#1db954] font-semibold' : 'text-white'
                  )}
                >
                  {min} minutes
                </button>
              ))}
              {sleepTimerMinutes && (
                <button
                  onClick={() => {
                    setSleepTimer(null);
                    setShowSleepMenu(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs text-red-400 hover:bg-white/10 border-t border-white/10 mt-1"
                >
                  Turn off timer
                </button>
              )}
            </div>
          )}
        </div>

        <button
          onClick={() => setShowEqModal(!showEqModal)}
          title="Equalizer"
          className={cn(
            'p-2 rounded-md transition-colors',
            settings?.eqEnabled || showEqModal
              ? 'text-[#1db954] bg-white/10'
              : 'text-[#b3b3b3] hover:text-white hover:bg-white/5'
          )}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>

        <button
          onClick={() => setShowQueuePanel(!showQueuePanel)}
          title="Playback Queue"
          className={cn(
            'p-2 rounded-md transition-colors',
            showQueuePanel ? 'text-[#1db954] bg-white/10' : 'text-[#b3b3b3] hover:text-white hover:bg-white/5'
          )}
        >
          <ListMusic className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 ml-1 w-28">
          <button
            onClick={() => toggleMute()}
            title={muted ? 'Unmute' : 'Mute'}
            className="text-[#b3b3b3] hover:text-white transition-colors"
          >
            {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="sonora-slider flex-1 h-1 rounded-full"
            style={{
              background: `linear-gradient(to right, #1db954 ${volPct}%, rgba(255,255,255,0.2) ${volPct}%)`,
            }}
          />
        </div>
      </div>
    </footer>
  );
};
