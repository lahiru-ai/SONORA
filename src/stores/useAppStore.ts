import { create } from 'zustand';
import {
  Album,
  AppSettings,
  Artist,
  EqualizerPreset,
  ImportResult,
  LyricsData,
  NavPage,
  Playlist,
  RepeatMode,
  Track,
} from '@/types/sonora';
import { audioEngine, BUILTIN_EQ_PRESETS } from '@/services/audioEngine';
import { getArtworkUrl, getAudioStreamUrl } from '@/utils/format';

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'error';
  message: string;
}

interface AppState {
  // Navigation
  currentPage: NavPage;
  selectedPlaylistId: number | null;
  selectedAlbumId: number | null;
  selectedArtistId: number | null;
  searchQuery: string;

  // Library data
  tracks: Track[];
  artists: Artist[];
  albums: Album[];
  genres: string[];
  playlists: Playlist[];
  favorites: Track[];
  recentlyPlayed: Track[];
  recentlyAdded: Track[];
  isLoadingLibrary: boolean;
  isImporting: boolean;

  // Playback (Audio)
  currentTrack: Track | null;
  queue: Track[];
  queueIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  activeAudioSource: 'none' | 'music' | 'video' | 'web';
  videoPauseSignal: number;

  // Video Player
  currentVideo: Track | null;
  videoQueue: Track[];
  videoResumePosition: number;

  // Lyrics
  currentLyrics: LyricsData | null;

  // Settings & EQ
  settings: AppSettings | null;

  // UI Overlays
  showQueuePanel: boolean;
  showEqModal: boolean;
  showLyricsPanel: boolean;
  fullScreenLyrics: boolean;
  isMiniPlayer: boolean;
  sleepTimerMinutes: number | null;
  sleepTimerEndsAt: number | null;
  toasts: ToastMessage[];

  // Actions
  initApp: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  refreshPlaylists: () => Promise<void>;
  navigate: (page: NavPage, params?: { playlistId?: number; albumId?: number; artistId?: number }) => void;
  setSearchQuery: (q: string) => void;

  // Playback actions
  playTrack: (track: Track, newQueue?: Track[], startPosition?: number, autoPlay?: boolean) => Promise<void>;
  playVideo: (video: Track, newQueue?: Track[]) => Promise<void>;
  closeVideoPlayer: () => void;
  saveVideoProgress: (trackId: number, position: number) => void;
  recordRecentSite: (url: string, title: string) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  stopPlayback: () => void;
  playNext: () => Promise<void>;
  playPrevious: () => Promise<void>;
  seek: (time: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;

  // Library mutations
  toggleFavorite: (trackId: number) => Promise<void>;
  deleteTrack: (trackId: number) => Promise<void>;
  verifyMissingFiles: () => Promise<void>;
  importMedia: (kind: 'files' | 'folder', mediaType: 'audio' | 'video' | 'all') => Promise<ImportResult | null>;

  // Lyrics
  loadLyricsForTrack: (trackId: number) => Promise<void>;
  saveLyricsForTrack: (trackId: number, content: string, source?: 'embedded' | 'lrc' | 'manual') => Promise<void>;

  // Settings & EQ
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  applyEqPreset: (presetId: string) => Promise<void>;
  updateEqValues: (updates: {
    enabled?: boolean;
    gains?: number[];
    bass?: number;
    treble?: number;
    preamp?: number;
  }) => Promise<void>;
  saveCustomEqPreset: (name: string) => Promise<void>;
  resetEq: () => Promise<void>;

  // Overlays & Desktop
  setShowQueuePanel: (v: boolean) => void;
  setShowEqModal: (v: boolean) => void;
  setShowLyricsPanel: (v: boolean) => void;
  setFullScreenLyrics: (v: boolean) => void;
  toggleMiniPlayer: () => Promise<void>;
  setSleepTimer: (minutes: number | null) => void;
  addToast: (message: string, type?: 'info' | 'success' | 'error') => void;
  removeToast: (id: string) => void;
}

let sleepTimerHandle: ReturnType<typeof setTimeout> | null = null;
let lastSavedPosTime = 0;
let audioCoordinatorListenersRegistered = false;

function updateMediaSession(track: Track | null, isPlaying: boolean) {
  if (!('mediaSession' in navigator) || !track) return;
  try {
    const artUrl = getArtworkUrl(track.artwork_path);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist_name,
      album: track.album_name,
      artwork: artUrl ? [{ src: artUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
    });
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  } catch {
    // ignore
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  currentPage: 'home',
  selectedPlaylistId: null,
  selectedAlbumId: null,
  selectedArtistId: null,
  searchQuery: '',

  tracks: [],
  artists: [],
  albums: [],
  genres: [],
  playlists: [],
  favorites: [],
  recentlyPlayed: [],
  recentlyAdded: [],
  isLoadingLibrary: false,
  isImporting: false,

  currentTrack: null,
  queue: [],
  queueIndex: -1,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: 0.8,
  muted: false,
  shuffle: false,
  repeatMode: 'off',
  activeAudioSource: 'none',
  videoPauseSignal: 0,

  currentVideo: null,
  videoQueue: [],
  videoResumePosition: 0,

  currentLyrics: null,
  settings: null,

  showQueuePanel: false,
  showEqModal: false,
  showLyricsPanel: false,
  fullScreenLyrics: false,
  isMiniPlayer: false,
  sleepTimerMinutes: null,
  sleepTimerEndsAt: null,
  toasts: [],

  initApp: async () => {
    audioEngine.setCallbacks({
      onTimeUpdate: (currentTime, duration) => {
        set({ currentTime, duration: duration || get().currentTrack?.duration || 0 });
        const now = Date.now();
        if (now - lastSavedPosTime > 5000 && get().currentTrack) {
          lastSavedPosTime = now;
          window.sonoraAPI?.saveSettings({
            lastTrackId: get().currentTrack!.id,
            lastPosition: currentTime,
          });
        }
      },
      onLoadedMetadata: (duration) => {
        if (duration > 0) set({ duration });
      },
      onEnded: () => {
        const state = get();
        if (state.repeatMode === 'one' && state.currentTrack) {
          audioEngine.seek(0);
          audioEngine.play().catch(() => {});
        } else {
          state.playNext();
        }
      },
      onPlayStateChange: (isPlaying) => {
        set({ isPlaying });
        const track = get().currentTrack;
        updateMediaSession(track, isPlaying);
        window.sonoraAPI?.reportAudioState('music', isPlaying);
        window.sonoraAPI?.syncPlaybackState({
          isPlaying,
          title: track?.title,
          artist: track?.artist_name,
          artworkPath: track?.artwork_path,
          notify: false,
        });
      },
      onError: (message) => {
        get().addToast(message, 'error');
        set({ isPlaying: false });
      },
    });

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => get().togglePlayPause());
        navigator.mediaSession.setActionHandler('pause', () => get().togglePlayPause());
        navigator.mediaSession.setActionHandler('previoustrack', () => get().playPrevious());
        navigator.mediaSession.setActionHandler('nexttrack', () => get().playNext());
      } catch {
        // ignore
      }
    }

    if (!window.sonoraAPI) return;

    if (!audioCoordinatorListenersRegistered) {
      audioCoordinatorListenersRegistered = true;
      window.sonoraAPI.onAudioCommand((cmd) => {
        if (cmd.target === 'music' && cmd.action === 'pause') {
          audioEngine.pause();
          set({ isPlaying: false });
          if (cmd.reason) get().addToast(cmd.reason, 'info');
        } else if (cmd.target === 'video' && cmd.action === 'pause') {
          set((s) => ({ videoPauseSignal: s.videoPauseSignal + 1 }));
          if (cmd.reason) get().addToast(cmd.reason, 'info');
        }
      });
      window.sonoraAPI.onAudioStateChange((audioState) => {
        set({ activeAudioSource: audioState.activeSource });
      });
    }

    const settings = await window.sonoraAPI.getSettings();
    set({
      settings,
      volume: settings.defaultVolume ?? 0.8,
      shuffle: Boolean(settings.shuffle),
      repeatMode: settings.repeatMode || 'off',
    });

    audioEngine.setVolume(settings.defaultVolume ?? 0.8, false);
    audioEngine.updateEqualizer({
      enabled: Boolean(settings.eqEnabled),
      gains: settings.eqGains || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bass: settings.eqBass || 0,
      treble: settings.eqTreble || 0,
      preamp: settings.eqPreamp || 0,
    });

    await window.sonoraAPI.verifyMissingFiles();
    await get().refreshLibrary();
    await get().refreshPlaylists();

    // Restore last played audio track (paused at saved position)
    if (settings.resumeOnStartup && settings.lastTrackId) {
      const lastTrack = await window.sonoraAPI.getTrack(settings.lastTrackId);
      if (lastTrack && lastTrack.media_type !== 'video' && !lastTrack.is_missing) {
        const audioTracks = get().tracks.filter((t) => t.media_type !== 'video');
        await get().playTrack(lastTrack, audioTracks, settings.lastPosition || 0, false);
      }
    }
  },

  refreshLibrary: async () => {
    if (!window.sonoraAPI) return;
    set({ isLoadingLibrary: true });
    try {
      const [tracks, artists, albums, genres, favorites, recentlyPlayed, recentlyAdded] =
        await Promise.all([
          window.sonoraAPI.getTracks(),
          window.sonoraAPI.getArtists(),
          window.sonoraAPI.getAlbums(),
          window.sonoraAPI.getGenres(),
          window.sonoraAPI.getFavorites(),
          window.sonoraAPI.getRecentlyPlayed(50),
          window.sonoraAPI.getRecentlyAdded(20),
        ]);
      set({ tracks, artists, albums, genres, favorites, recentlyPlayed, recentlyAdded });
    } finally {
      set({ isLoadingLibrary: false });
    }
  },

  refreshPlaylists: async () => {
    if (!window.sonoraAPI) return;
    const playlists = await window.sonoraAPI.getPlaylists();
    set({ playlists });
  },

  navigate: (page, params) => {
    set({
      currentPage: page,
      selectedPlaylistId: params?.playlistId ?? get().selectedPlaylistId,
      selectedAlbumId: params?.albumId ?? get().selectedAlbumId,
      selectedArtistId: params?.artistId ?? get().selectedArtistId,
    });
  },

  setSearchQuery: (q) => set({ searchQuery: q }),

  playVideo: async (video, newQueue) => {
    if (video.is_missing || !video.file_path) {
      get().addToast(`Video file is missing: ${video.title}`, 'error');
      return;
    }

    // Pause audio player if it's currently playing and claim exclusive audio focus
    if (get().isPlaying) {
      audioEngine.pause();
      set({ isPlaying: false });
    }
    const focus = await window.sonoraAPI?.requestAudioFocus('video');
    if (focus?.webPauseResult?.limitation) {
      get().addToast(focus.webPauseResult.limitation, 'info');
    }

    const allVideos = get().tracks.filter((t) => t.media_type === 'video' && !t.is_missing);
    const queue = newQueue && newQueue.length > 0 ? newQueue : allVideos.length > 0 ? allVideos : [video];
    const savedPosition = Number(get().settings?.videoPositions?.[String(video.id)] || 0);
    const resumePosition =
      savedPosition > 3 && video.duration > 0 && savedPosition < video.duration - 5 ? savedPosition : 0;

    set({
      currentVideo: video,
      videoQueue: queue,
      videoResumePosition: resumePosition,
      currentPage: 'video-player',
    });

    await window.sonoraAPI?.recordPlay(video.id);
    window.sonoraAPI?.getRecentlyPlayed(50).then((recentlyPlayed) => set({ recentlyPlayed }));
  },

  closeVideoPlayer: () => {
    set({ currentVideo: null, currentPage: 'videos' });
  },

  saveVideoProgress: (trackId, position) => {
    if (!window.sonoraAPI || !trackId || !isFinite(position) || position < 0) return;
    const settings = get().settings;
    if (!settings) return;
    const videoPositions = { ...(settings.videoPositions || {}), [String(trackId)]: Math.round(position) };
    const nextSettings = {
      ...settings,
      videoPositions,
      lastVideoId: trackId,
      lastVideoPosition: Math.round(position),
    };
    set({ settings: nextSettings });
    window.sonoraAPI.saveSettings({
      videoPositions,
      lastVideoId: trackId,
      lastVideoPosition: Math.round(position),
    });
  },

  recordRecentSite: async (url, title) => {
    if (!window.sonoraAPI || !url || url === 'about:blank') return;
    const settings = get().settings;
    if (!settings) return;
    const next = [
      { url, title: title || url, visitedAt: new Date().toISOString() },
      ...(settings.recentSites || []).filter((site) => site.url !== url),
    ].slice(0, 20);
    const nextSettings = { ...settings, recentSites: next, lastWebUrl: url, browserZoom: settings.browserZoom };
    set({ settings: nextSettings });
    await window.sonoraAPI.saveSettings({ recentSites: next, lastWebUrl: url });
  },

  playTrack: async (track, newQueue, startPosition = 0, autoPlay = true) => {
    if (track.media_type === 'video') {
      await get().playVideo(track, newQueue);
      return;
    }

    if (track.is_missing || !track.file_path) {
      get().addToast(`Audio file is missing: ${track.title}`, 'error');
      return;
    }

    const streamUrl = getAudioStreamUrl(track.file_path);
    if (!streamUrl) return;

    const queue = [
      ...(newQueue && newQueue.length > 0
        ? newQueue
        : get().queue.length > 0
        ? get().queue
        : [track]),
    ];
    let queueIndex = queue.findIndex((t) => t.id === track.id);
    if (queueIndex === -1) {
      queue.push(track);
      queueIndex = queue.length - 1;
    }

    set({
      currentTrack: track,
      queue: [...queue],
      queueIndex,
      currentTime: startPosition,
      duration: track.duration || 0,
    });

    await get().loadLyricsForTrack(track.id);

    try {
      if (autoPlay) {
        const focus = await window.sonoraAPI?.requestAudioFocus('music');
        if (focus?.webPauseResult?.limitation) {
          get().addToast(focus.webPauseResult.limitation, 'info');
        }
      }
      await audioEngine.loadAndPlay(streamUrl, startPosition, autoPlay);
      if (autoPlay) {
        await window.sonoraAPI?.recordPlay(track.id);
        await window.sonoraAPI?.saveSettings({ lastTrackId: track.id, lastPosition: startPosition });
        window.sonoraAPI?.syncPlaybackState({
          isPlaying: true,
          title: track.title,
          artist: track.artist_name,
          artworkPath: track.artwork_path,
          notify: true,
        });
        updateMediaSession(track, true);
        // Refresh recently played quietly
        window.sonoraAPI?.getRecentlyPlayed(50).then((recentlyPlayed) => set({ recentlyPlayed }));
      }
    } catch (err: any) {
      get().addToast(err?.message || 'Unable to play track.', 'error');
    }
  },

  togglePlayPause: async () => {
    const { isPlaying, currentTrack, tracks } = get();
    if (!currentTrack) {
      const firstLocal = tracks.find((t) => t.media_type !== 'video' && !t.is_missing);
      if (firstLocal) {
        await get().playTrack(firstLocal, tracks.filter((t) => t.media_type !== 'video'));
      }
      return;
    }
    if (isPlaying) {
      audioEngine.pause();
    } else {
      const focus = await window.sonoraAPI?.requestAudioFocus('music');
      if (focus?.webPauseResult?.limitation) {
        get().addToast(focus.webPauseResult.limitation, 'info');
      }
      await audioEngine.play().catch((err) => get().addToast(err?.message || 'Playback error', 'error'));
    }
  },

  stopPlayback: () => {
    audioEngine.stop();
    set({ isPlaying: false, currentTime: 0 });
  },

  playNext: async () => {
    const { queue, queueIndex, shuffle, repeatMode } = get();
    const isPlayableAudio = (track: Track) =>
      track.source_type === 'local' && track.media_type !== 'video' && !track.is_missing;
    const playable = queue.filter(isPlayableAudio);
    if (playable.length === 0) return;

    if (shuffle && playable.length > 1) {
      const currentId = get().currentTrack?.id;
      const candidates = playable.filter((t) => t.id !== currentId);
      const nextTrack = candidates[Math.floor(Math.random() * candidates.length)];
      if (nextTrack) await get().playTrack(nextTrack, queue);
      return;
    }

    let nextIdx = queueIndex + 1;
    while (nextIdx < queue.length && !isPlayableAudio(queue[nextIdx])) {
      nextIdx++;
    }

    if (nextIdx < queue.length) {
      await get().playTrack(queue[nextIdx], queue);
    } else if (repeatMode === 'all') {
      const firstPlayable = queue.find(isPlayableAudio);
      if (firstPlayable) await get().playTrack(firstPlayable, queue);
    } else {
      audioEngine.stop();
      set({ isPlaying: false, currentTime: 0 });
    }
  },

  playPrevious: async () => {
    const { queue, queueIndex, currentTime } = get();
    const isPlayableAudio = (track: Track) =>
      track.source_type === 'local' && track.media_type !== 'video' && !track.is_missing;
    if (currentTime > 3) {
      audioEngine.seek(0);
      set({ currentTime: 0 });
      return;
    }
    let prevIdx = queueIndex - 1;
    while (prevIdx >= 0 && !isPlayableAudio(queue[prevIdx])) {
      prevIdx--;
    }
    if (prevIdx >= 0) {
      await get().playTrack(queue[prevIdx], queue);
    } else if (queue.length > 0 && get().repeatMode === 'all') {
      const last = [...queue].reverse().find(isPlayableAudio);
      if (last) await get().playTrack(last, queue);
    } else {
      audioEngine.seek(0);
      set({ currentTime: 0 });
    }
  },

  seek: (time) => {
    audioEngine.seek(time);
    set({ currentTime: time });
  },

  setVolume: (vol) => {
    const clamped = Math.max(0, Math.min(1, vol));
    audioEngine.setVolume(clamped, false);
    set({ volume: clamped, muted: false });
    window.sonoraAPI?.saveSettings({ defaultVolume: clamped });
  },

  toggleMute: () => {
    const { muted, volume } = get();
    const nextMuted = !muted;
    audioEngine.setVolume(volume, nextMuted);
    set({ muted: nextMuted });
  },

  toggleShuffle: () => {
    const next = !get().shuffle;
    set({ shuffle: next });
    window.sonoraAPI?.saveSettings({ shuffle: next });
  },

  cycleRepeat: () => {
    const current = get().repeatMode;
    const next: RepeatMode = current === 'off' ? 'all' : current === 'all' ? 'one' : 'off';
    set({ repeatMode: next });
    window.sonoraAPI?.saveSettings({ repeatMode: next });
  },

  addToQueue: (track) => {
    const queue = [...get().queue, track];
    set({ queue });
    get().addToast(`Added "${track.title}" to queue`, 'success');
  },

  removeFromQueue: (index) => {
    const queue = [...get().queue];
    if (index < 0 || index >= queue.length) return;
    queue.splice(index, 1);
    let queueIndex = get().queueIndex;
    if (index < queueIndex) queueIndex--;
    else if (index === queueIndex) queueIndex = Math.min(queueIndex, queue.length - 1);
    set({ queue, queueIndex });
  },

  reorderQueue: (fromIndex, toIndex) => {
    const queue = [...get().queue];
    if (fromIndex < 0 || toIndex < 0 || fromIndex >= queue.length || toIndex >= queue.length) return;
    const [moved] = queue.splice(fromIndex, 1);
    queue.splice(toIndex, 0, moved);
    const currentId = get().currentTrack?.id;
    const newIdx = currentId ? queue.findIndex((t) => t.id === currentId) : get().queueIndex;
    set({ queue, queueIndex: newIdx });
  },

  clearQueue: () => {
    const current = get().currentTrack;
    set({
      queue: current ? [current] : [],
      queueIndex: current ? 0 : -1,
    });
  },

  toggleFavorite: async (trackId) => {
    if (!window.sonoraAPI) return;
    const isFav = await window.sonoraAPI.toggleFavorite(trackId);
    set((state) => ({
      tracks: state.tracks.map((t) => (t.id === trackId ? { ...t, is_favorite: isFav } : t)),
      currentTrack:
        state.currentTrack?.id === trackId
          ? { ...state.currentTrack, is_favorite: isFav }
          : state.currentTrack,
      queue: state.queue.map((t) => (t.id === trackId ? { ...t, is_favorite: isFav } : t)),
    }));
    const favorites = await window.sonoraAPI.getFavorites();
    set({ favorites });
  },

  deleteTrack: async (trackId) => {
    if (!window.sonoraAPI) return;
    await window.sonoraAPI.deleteTrack(trackId);
    if (get().currentTrack?.id === trackId) {
      audioEngine.stop();
      set({ currentTrack: null, isPlaying: false, currentTime: 0 });
    }
    await get().refreshLibrary();
    await get().refreshPlaylists();
    get().addToast('Removed track from library', 'info');
  },

  verifyMissingFiles: async () => {
    if (!window.sonoraAPI) return;
    const res = await window.sonoraAPI.verifyMissingFiles();
    await get().refreshLibrary();
    get().addToast(
      `Verified ${res.checked} local files (${res.missing} missing).`,
      res.missing > 0 ? 'info' : 'success'
    );
  },

  importMedia: async (kind, mediaType) => {
    if (!window.sonoraAPI || get().isImporting) return null;
    set({ isImporting: true });
    try {
      const res =
        kind === 'folder'
          ? await window.sonoraAPI.selectAndImportFolder({ mediaType })
          : await window.sonoraAPI.selectAndImportFiles({ mediaType });
      if (!res) return null;

      if (kind === 'folder') {
        const updatedSettings = await window.sonoraAPI.getSettings();
        set({ settings: updatedSettings });
      }
      await get().refreshLibrary();

      const label = mediaType === 'audio' ? 'song' : mediaType === 'video' ? 'video' : 'media item';
      const plural = (n: number) => `${n} ${label}${n === 1 ? '' : 's'}`;
      if (res.imported > 0) {
        const dupNote = res.skippedDuplicates > 0 ? `, ${res.skippedDuplicates} duplicate(s) skipped` : '';
        get().addToast(`Imported ${plural(res.imported)}${dupNote}`, 'success');
      } else if (res.skippedDuplicates > 0) {
        get().addToast(`${res.skippedDuplicates} duplicate(s) skipped`, 'info');
      } else if (res.failed > 0) {
        get().addToast(`Import failed for ${res.failed} file(s)`, 'error');
      } else {
        get().addToast(`No supported ${mediaType === 'all' ? 'media' : mediaType} files found`, 'info');
      }
      return res;
    } catch (err: any) {
      get().addToast(err?.message || 'Import failed.', 'error');
      return null;
    } finally {
      set({ isImporting: false });
    }
  },

  loadLyricsForTrack: async (trackId) => {
    if (!window.sonoraAPI) return;
    const lyrics = await window.sonoraAPI.getLyrics(trackId);
    set({ currentLyrics: lyrics });
  },

  saveLyricsForTrack: async (trackId, content, source = 'manual') => {
    if (!window.sonoraAPI) return;
    const saved = await window.sonoraAPI.saveLyrics(trackId, content, source);
    if (get().currentTrack?.id === trackId) {
      set({ currentLyrics: saved });
    }
    get().addToast('Lyrics saved', 'success');
  },

  updateSettings: async (partial) => {
    if (!window.sonoraAPI) return;
    const updated = await window.sonoraAPI.saveSettings(partial);
    set({ settings: updated });
  },

  applyEqPreset: async (presetId) => {
    const settings = get().settings;
    const allPresets = [...BUILTIN_EQ_PRESETS, ...(settings?.eqCustomPresets || [])];
    const preset = allPresets.find((p) => p.id === presetId);
    if (!preset) return;

    audioEngine.updateEqualizer({
      enabled: true,
      gains: preset.gains,
      bass: preset.bass,
      treble: preset.treble,
      preamp: preset.preamp,
    });

    await get().updateSettings({
      eqEnabled: true,
      eqActivePreset: preset.id,
      eqGains: [...preset.gains],
      eqBass: preset.bass,
      eqTreble: preset.treble,
      eqPreamp: preset.preamp,
    });
  },

  updateEqValues: async (updates) => {
    const s = get().settings;
    const next = {
      enabled: updates.enabled ?? s?.eqEnabled ?? false,
      gains: updates.gains ?? s?.eqGains ?? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bass: updates.bass ?? s?.eqBass ?? 0,
      treble: updates.treble ?? s?.eqTreble ?? 0,
      preamp: updates.preamp ?? s?.eqPreamp ?? 0,
    };

    audioEngine.updateEqualizer(next);
    await get().updateSettings({
      eqEnabled: next.enabled,
      eqGains: next.gains,
      eqBass: next.bass,
      eqTreble: next.treble,
      eqPreamp: next.preamp,
      eqActivePreset: 'custom',
    });
  },

  saveCustomEqPreset: async (name) => {
    const s = get().settings;
    if (!s) return;
    const preset: EqualizerPreset = {
      id: `custom-${Date.now()}`,
      name: name.trim() || 'Custom Preset',
      gains: [...(s.eqGains || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0])],
      bass: s.eqBass || 0,
      treble: s.eqTreble || 0,
      preamp: s.eqPreamp || 0,
      isCustom: true,
    };
    const nextCustom = [...(s.eqCustomPresets || []), preset];
    await get().updateSettings({ eqCustomPresets: nextCustom, eqActivePreset: preset.id });
    get().addToast(`Saved EQ preset "${preset.name}"`, 'success');
  },

  resetEq: async () => {
    await get().applyEqPreset('normal');
    await get().updateSettings({ eqEnabled: false });
    audioEngine.updateEqualizer({
      enabled: false,
      gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bass: 0,
      treble: 0,
      preamp: 0,
    });
  },

  setShowQueuePanel: (v) => set({ showQueuePanel: v }),
  setShowEqModal: (v) => set({ showEqModal: v }),
  setShowLyricsPanel: (v) => set({ showLyricsPanel: v }),
  setFullScreenLyrics: (v) => set({ fullScreenLyrics: v }),

  toggleMiniPlayer: async () => {
    const next = !get().isMiniPlayer;
    const result = await window.sonoraAPI?.toggleMiniPlayer(next);
    set({ isMiniPlayer: Boolean(result) });
  },

  setSleepTimer: (minutes) => {
    if (sleepTimerHandle) {
      clearTimeout(sleepTimerHandle);
      sleepTimerHandle = null;
    }
    if (!minutes || minutes <= 0) {
      set({ sleepTimerMinutes: null, sleepTimerEndsAt: null });
      get().addToast('Sleep timer cancelled', 'info');
      return;
    }

    const endsAt = Date.now() + minutes * 60 * 1000;
    set({ sleepTimerMinutes: minutes, sleepTimerEndsAt: endsAt });
    get().addToast(`Sleep timer set for ${minutes} min`, 'success');

    sleepTimerHandle = setTimeout(() => {
      audioEngine.pause();
      set({ sleepTimerMinutes: null, sleepTimerEndsAt: null, isPlaying: false });
      get().addToast('Sleep timer finished — playback paused', 'info');
    }, minutes * 60 * 1000);
  },

  addToast: (message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, type, message }] }));
    setTimeout(() => {
      get().removeToast(id);
    }, 3500);
  },

  removeToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));
