import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Film,
  Maximize,
  Minimize,
  Pause,
  Play,
  RefreshCw,
  SkipBack,
  SkipForward,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { audioEngine } from '@/services/audioEngine';
import { formatDuration, formatBytes, getAudioStreamUrl } from '@/utils/format';

function srtToVtt(srt: string): string {
  const normalized = srt.replace(/\r+/g, '').trim();
  const converted = normalized.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return `WEBVTT\n\n${converted}\n`;
}

export const VideoPlayerPage: React.FC = () => {
  const {
    currentVideo,
    videoQueue,
    videoResumePosition,
    videoPauseSignal,
    playVideo,
    closeVideoPlayer,
    refreshLibrary,
    saveVideoProgress,
    addToast,
  } = useAppStore();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSavedRef = useRef(0);
  const latestRef = useRef({ id: 0, time: 0 });

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [subtitleUrl, setSubtitleUrl] = useState<string | null>(null);
  const [subtitleName, setSubtitleName] = useState<string | null>(null);
  const [isConverting, setIsConverting] = useState(false);
  const [convertPercent, setConvertPercent] = useState(0);

  const streamUrl = currentVideo?.file_path ? getAudioStreamUrl(currentVideo.file_path) : '';

  useEffect(() => {
    setPlaybackError(null);
    setCurrentTime(0);
    setDuration(currentVideo?.duration || 0);
    lastSavedRef.current = 0;
  }, [currentVideo?.id]);

  useEffect(() => {
    if (!window.sonoraAPI) return;
    window.sonoraAPI.windowControl('get-state').then((state) => {
      setIsFullscreen(Boolean(state?.isFullScreen));
    });
    return window.sonoraAPI.onWindowStateChange((state) => {
      if (typeof state.isFullScreen === 'boolean') setIsFullscreen(state.isFullScreen);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (subtitleUrl) URL.revokeObjectURL(subtitleUrl);
    };
  }, [subtitleUrl]);

  useEffect(() => {
    if (!window.sonoraAPI) return;
    const unsub = window.sonoraAPI.onConversionProgress((p: { percent: number }) => {
      setConvertPercent(p.percent || 0);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (videoPauseSignal > 0 && videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
  }, [videoPauseSignal]);

  useEffect(() => {
    return () => {
      const latest = latestRef.current;
      if (latest.id && latest.time > 0) {
        saveVideoProgress(latest.id, latest.time);
      }
      window.sonoraAPI?.reportAudioState('video', false);
    };
  }, [saveVideoProgress]);

  const currentIdx = currentVideo ? videoQueue.findIndex((v) => v.id === currentVideo.id) : -1;
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx < videoQueue.length - 1;

  const persistProgress = (force = false) => {
    const el = videoRef.current;
    if (!el || !currentVideo) return;
    const time = el.currentTime;
    latestRef.current = { id: currentVideo.id, time };
    if (force || Math.abs(time - lastSavedRef.current) > 4) {
      lastSavedRef.current = time;
      saveVideoProgress(currentVideo.id, time);
    }
  };

  const handlePlayPause = async () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      if (useAppStore.getState().isPlaying) {
        audioEngine.pause();
      }
      await window.sonoraAPI?.requestAudioFocus('video');
      el.play().catch((err) => setPlaybackError(err?.message || 'Unable to play video.'));
    } else {
      el.pause();
    }
  };

  const handleSeek = (sec: number) => {
    const el = videoRef.current;
    if (!el || !isFinite(el.duration)) return;
    const clamped = Math.max(0, Math.min(sec, el.duration));
    el.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const handleVolume = (val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setVolume(clamped);
    setMuted(clamped === 0);
    if (videoRef.current) {
      videoRef.current.volume = clamped;
      videoRef.current.muted = clamped === 0;
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (videoRef.current) videoRef.current.muted = next;
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
  };

  const handleFullscreen = async () => {
    const result = await window.sonoraAPI?.windowControl('fullscreen');
    setIsFullscreen(Boolean(result?.isFullScreen));
  };

  const handlePrev = () => {
    persistProgress(true);
    if (hasPrev) playVideo(videoQueue[currentIdx - 1], videoQueue);
  };

  const handleNext = () => {
    persistProgress(true);
    if (hasNext) playVideo(videoQueue[currentIdx + 1], videoQueue);
  };

  const handleClose = () => {
    persistProgress(true);
    closeVideoPlayer();
  };

  const handleLoadSubtitle = async () => {
    if (!window.sonoraAPI) return;
    const res = await window.sonoraAPI.selectSubtitleFile();
    if (!res) return;
    const vttText = res.ext === '.srt' ? srtToVtt(res.content) : res.content;
    const blob = new Blob([vttText], { type: 'text/vtt' });
    if (subtitleUrl) URL.revokeObjectURL(subtitleUrl);
    const url = URL.createObjectURL(blob);
    setSubtitleUrl(url);
    setSubtitleName(res.fileName);
    addToast(`Loaded subtitles: ${res.fileName}`, 'success');
  };

  const handleConvertToMp4 = async () => {
    if (!currentVideo?.file_path || !window.sonoraAPI) return;
    setIsConverting(true);
    setConvertPercent(0);
    try {
      const res = await window.sonoraAPI.convertVideoToMp4({ inputPath: currentVideo.file_path });
      await refreshLibrary();
      addToast('Converted to compatible MP4!', 'success');
      if (res.tracks && res.tracks.length > 0) {
        await playVideo(res.tracks[0]);
      }
    } catch (err: any) {
      addToast(err?.message || 'Conversion failed.', 'error');
    } finally {
      setIsConverting(false);
    }
  };

  // Video keyboard shortcuts. Capture phase keeps App-level audio shortcuts out.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'Escape' && isFullscreen) {
        e.preventDefault();
        e.stopPropagation();
        void handleFullscreen();
      } else if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        e.stopPropagation();
        handlePlayPause();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        e.stopPropagation();
        void handleFullscreen();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        e.stopPropagation();
        handleToggleMute();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        handleSeek((videoRef.current?.currentTime || 0) + 5);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        handleSeek((videoRef.current?.currentTime || 0) - 5);
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        handleVolume(Math.min(1, volume + 0.05));
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        handleVolume(Math.max(0, volume - 0.05));
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [volume, muted, isFullscreen]);

  if (!currentVideo) {
    return (
      <div className="p-8 text-center">
        <p className="text-[#b3b3b3] mb-4">No video selected.</p>
        <button
          onClick={handleClose}
          className="px-4 py-2 rounded-full bg-[#1db954] text-black text-sm font-semibold"
        >
          Back to Video Library
        </button>
      </div>
    );
  }

  return (
    <div className={isFullscreen ? 'fixed inset-0 z-50 bg-black flex flex-col' : 'p-6 pb-28 max-w-7xl mx-auto'}>
      {!isFullscreen && (
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={handleClose}
            className="flex items-center gap-2 text-sm text-[#b3b3b3] hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Video Library
          </button>
          <div className="text-xs text-[#b3b3b3] flex items-center gap-3">
            <span>{currentVideo.format}</span>
            {currentVideo.width && currentVideo.height ? (
              <span>
                {currentVideo.width}×{currentVideo.height}
              </span>
            ) : null}
            {currentVideo.file_size ? <span>{formatBytes(currentVideo.file_size)}</span> : null}
          </div>
        </div>
      )}

      <div className={isFullscreen ? 'flex-1 flex min-h-0' : 'grid grid-cols-1 lg:grid-cols-3 gap-6'}>
        {/* Main Video Player */}
        <div className={isFullscreen ? 'flex-1 flex flex-col min-h-0' : 'lg:col-span-2 flex flex-col gap-3'}>
          <div className="relative bg-black overflow-hidden border border-white/10 flex flex-col justify-between flex-1 min-h-0">
            <video
              ref={videoRef}
              src={streamUrl || undefined}
              autoPlay
              onClick={handlePlayPause}
              onDoubleClick={() => void handleFullscreen()}
              onPlay={() => {
                setIsPlaying(true);
                if (useAppStore.getState().isPlaying) {
                  audioEngine.pause();
                }
                window.sonoraAPI?.reportAudioState('video', true);
              }}
              onPause={() => {
                setIsPlaying(false);
                persistProgress(true);
                window.sonoraAPI?.reportAudioState('video', false);
              }}
              onTimeUpdate={() => {
                const el = videoRef.current;
                if (!el) return;
                setCurrentTime(el.currentTime);
                persistProgress(false);
              }}
              onLoadedMetadata={() => {
                const el = videoRef.current;
                if (!el) return;
                setDuration(el.duration || currentVideo.duration || 0);
                el.volume = volume;
                el.muted = muted;
                el.playbackRate = playbackRate;
                if (videoResumePosition > 2 && videoResumePosition < (el.duration || currentVideo.duration) - 5) {
                  el.currentTime = videoResumePosition;
                  setCurrentTime(videoResumePosition);
                  addToast(`Resumed at ${formatDuration(videoResumePosition)}`, 'info');
                }
              }}
              onEnded={() => {
                persistProgress(true);
                saveVideoProgress(currentVideo.id, 0);
                if (hasNext) handleNext();
                else {
                  setIsPlaying(false);
                  window.sonoraAPI?.reportAudioState('video', false);
                }
              }}
              onError={() => {
                setIsPlaying(false);
                setPlaybackError(
                  `This ${currentVideo.format || 'video'} file uses a codec or container not natively supported by Chromium.`
                );
              }}
              className={`w-full bg-black cursor-pointer ${isFullscreen ? 'h-full object-contain' : 'aspect-video'}`}
            >
              {subtitleUrl && (
                <track kind="subtitles" src={subtitleUrl} label={subtitleName || 'Subtitles'} default />
              )}
            </video>

            {/* Unsupported format error & conversion workflow */}
            {playbackError && (
              <div className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center p-6 text-center">
                <AlertTriangle className="w-10 h-10 text-amber-400 mb-3" />
                <h3 className="text-base font-semibold text-white mb-1">Playback Not Supported</h3>
                <p className="text-sm text-[#b3b3b3] max-w-md mb-4">{playbackError}</p>
                <button
                  disabled={isConverting}
                  onClick={handleConvertToMp4}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1db954] hover:bg-[#1ed760] disabled:opacity-50 text-black text-sm font-semibold transition-colors"
                >
                  <RefreshCw className={`w-4 h-4 ${isConverting ? 'animate-spin' : ''}`} />
                  {isConverting
                    ? `Converting to MP4 (${convertPercent}%)...`
                    : 'Convert to Compatible MP4 (FFmpeg)'}
                </button>
              </div>
            )}

            {/* Custom Video Controls Bar */}
            <div className="bg-[#141414]/95 px-4 py-3 border-t border-white/10 space-y-2 shrink-0">
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-mono text-[#b3b3b3] w-11 text-right">
                  {formatDuration(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={duration || 1}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  className="flex-1 accent-[#1db954] cursor-pointer h-1.5"
                />
                <span className="text-[11px] font-mono text-[#b3b3b3] w-11">
                  {formatDuration(duration)}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={handlePrev}
                    disabled={!hasPrev}
                    title="Previous Video"
                    className="p-2 rounded-full hover:bg-white/10 text-white disabled:opacity-30"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handlePlayPause}
                    title="Play / Pause (Space)"
                    className="w-9 h-9 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black flex items-center justify-center"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    onClick={handleNext}
                    disabled={!hasNext}
                    title="Next Video"
                    className="p-2 rounded-full hover:bg-white/10 text-white disabled:opacity-30"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-2 ml-2">
                    <button
                      onClick={handleToggleMute}
                      title="Mute (M)"
                      className="p-1.5 text-[#b3b3b3] hover:text-white"
                    >
                      {muted || volume === 0 ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={muted ? 0 : volume}
                      onChange={(e) => handleVolume(Number(e.target.value))}
                      className="w-20 accent-[#1db954] cursor-pointer h-1"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={playbackRate}
                    onChange={(e) => handleSpeedChange(Number(e.target.value))}
                    title="Playback Speed"
                    className="bg-[#242424] text-white text-xs px-2 py-1 rounded border border-white/10 focus:outline-none"
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                      <option key={r} value={r}>
                        {r}x
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={handleLoadSubtitle}
                    title="Load Subtitle (.vtt / .srt)"
                    className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs border transition-colors ${
                      subtitleName
                        ? 'bg-[#1db954]/20 border-[#1db954]/50 text-[#1db954]'
                        : 'bg-[#242424] border-white/10 text-[#b3b3b3] hover:text-white'
                    }`}
                  >
                    <Subtitles className="w-3.5 h-3.5" />
                    {subtitleName ? 'Subtitles On' : 'Subtitles'}
                  </button>

                  <button
                    onClick={() => void handleFullscreen()}
                    title="Fullscreen (F)"
                    className="p-2 rounded hover:bg-white/10 text-[#b3b3b3] hover:text-white"
                  >
                    {isFullscreen ? (
                      <Minimize className="w-4 h-4" />
                    ) : (
                      <Maximize className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {!isFullscreen && (
            <div className="bg-[#181818] border border-white/5 rounded-xl p-4">
              <h1 className="text-lg font-bold text-white">{currentVideo.title}</h1>
              <p className="text-xs text-[#b3b3b3] mt-1 truncate">{currentVideo.file_path}</p>
            </div>
          )}
        </div>

        {/* Video Queue Sidebar */}
        {!isFullscreen && (
          <div className="bg-[#181818] border border-white/10 rounded-xl p-4 flex flex-col max-h-[600px]">
            <h2 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
              <Film className="w-4 h-4 text-[#1db954]" />
              Up Next ({videoQueue.length})
            </h2>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {videoQueue.map((vid) => {
                const active = vid.id === currentVideo.id;
                return (
                  <button
                    key={vid.id}
                    onClick={() => {
                      persistProgress(true);
                      playVideo(vid, videoQueue);
                    }}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-[#1db954]/15 border-[#1db954]/40 text-white'
                        : 'bg-[#222222]/60 border-transparent hover:bg-[#2a2a2a] text-[#b3b3b3] hover:text-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`text-xs font-medium truncate ${active ? 'text-[#1db954]' : ''}`}>
                        {vid.title}
                      </p>
                      <p className="text-[11px] text-[#b3b3b3] mt-0.5">
                        {vid.format || 'VIDEO'} • {formatDuration(vid.duration)}
                      </p>
                    </div>
                    {active && <Play className="w-3.5 h-3.5 text-[#1db954] shrink-0 fill-current" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
