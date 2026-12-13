import {
  Album,
  AppSettings,
  Artist,
  FfmpegStatus,
  ImportHistoryItem,
  ImportResult,
  LyricsData,
  Playlist,
  PlaylistTrackItem,
  Track,
} from './sonora';

export interface SonoraAPI {
  getTracks: (options?: Record<string, any>) => Promise<Track[]>;
  getTrack: (id: number) => Promise<Track | null>;
  deleteTrack: (id: number) => Promise<boolean>;
  verifyMissingFiles: () => Promise<{ checked: number; missing: number }>;
  getArtists: () => Promise<Artist[]>;
  getAlbums: () => Promise<Album[]>;
  getGenres: () => Promise<string[]>;
  getAlbumTracks: (albumId: number) => Promise<Track[]>;
  getArtistTracks: (artistId: number) => Promise<Track[]>;
  getRecentlyAdded: (limit?: number) => Promise<Track[]>;

  selectAndImportFiles: (options?: { mediaType?: 'audio' | 'video' | 'all' }) => Promise<ImportResult | null>;
  selectAndImportFolder: (options?: { mediaType?: 'audio' | 'video' | 'all' }) => Promise<ImportResult | null>;
  importPaths: (paths: string[], options?: { mediaType?: 'audio' | 'video' | 'all' }) => Promise<ImportResult>;
  scanFolder: (folderPath: string, options?: { mediaType?: 'audio' | 'video' | 'all' }) => Promise<ImportResult>;
  getImportHistory: (limit?: number) => Promise<ImportHistoryItem[]>;
  getPathForFile: (file: File) => string;
  onImportProgress: (
    callback: (data: { current: number; total: number; filePath: string }) => void
  ) => () => void;

  toggleFavorite: (trackId: number) => Promise<boolean>;
  getFavorites: () => Promise<Track[]>;
  recordPlay: (trackId: number) => Promise<boolean>;
  getRecentlyPlayed: (limit?: number) => Promise<Track[]>;

  getPlaylists: () => Promise<Playlist[]>;
  getPlaylistById: (id: number) => Promise<Playlist | null>;
  createPlaylist: (name: string, description?: string) => Promise<Playlist>;
  updatePlaylist: (id: number, updates: { name?: string; description?: string }) => Promise<Playlist | null>;
  deletePlaylist: (id: number) => Promise<boolean>;
  getPlaylistTracks: (playlistId: number) => Promise<PlaylistTrackItem[]>;
  addTrackToPlaylist: (playlistId: number, trackId: number) => Promise<boolean>;
  removeTrackFromPlaylist: (playlistId: number, playlistTrackId: number) => Promise<boolean>;
  reorderPlaylistTracks: (playlistId: number, orderedPlaylistTrackIds: number[]) => Promise<boolean>;
  importM3U: () => Promise<{ playlist: Playlist; importedTracks: number; skippedFiles: number } | null>;
  exportM3U: (playlistId: number) => Promise<boolean>;

  getLyrics: (trackId: number) => Promise<LyricsData | null>;
  saveLyrics: (
    trackId: number,
    content: string,
    source?: 'embedded' | 'lrc' | 'manual'
  ) => Promise<LyricsData>;
  importLrc: (trackId: number) => Promise<LyricsData | null>;

  getSettings: () => Promise<AppSettings>;
  saveSettings: (partial: Record<string, any>) => Promise<AppSettings>;
  backupDatabase: () => Promise<boolean>;
  restoreDatabase: () => Promise<boolean>;

  syncPlaybackState: (payload: {
    isPlaying: boolean;
    title?: string;
    artist?: string;
    artworkPath?: string | null;
    notify?: boolean;
  }) => Promise<boolean>;
  toggleMiniPlayer: (enable: boolean) => Promise<boolean>;
  getAppVersion: () => Promise<string>;
  windowControl: (
    action: 'minimize' | 'maximize' | 'fullscreen' | 'close' | 'get-state'
  ) => Promise<{ isMaximized: boolean; isFullScreen: boolean }>;
  onWindowStateChange: (
    callback: (state: { isMaximized: boolean; isFullScreen?: boolean }) => void
  ) => () => void;
  onMediaCommand: (callback: (cmd: string) => void) => () => void;

  // FFmpeg Video Conversion
  getFfmpegStatus: () => Promise<FfmpegStatus>;
  convertVideoToMp4: (payload: {
    jobId?: string;
    inputPath: string;
  }) => Promise<{ outputPath: string; format: string; bitrateKbps: number; sizeBytes: number; tracks: Track[] }>;
  cancelConversion: (jobId: string) => Promise<boolean>;
  onConversionProgress: (
    callback: (data: { jobId: string; percent: number; outTimeSec: number; durationSec: number }) => void
  ) => () => void;

  // Video Subtitles
  selectSubtitleFile: () => Promise<{ fileName: string; ext: string; content: string } | null>;

  // Isolated Web Player
  browserNavigate: (url: string) => Promise<boolean>;
  browserControl: (action: string) => Promise<boolean>;
  browserBounds: (bounds: { x: number; y: number; width: number; height: number } | null) => void;
  browserExternal: () => Promise<boolean>;
  browserGetState: () => Promise<any>;
  onBrowserState: (callback: (data: any) => void) => () => void;

  // Exclusive Audio Coordination
  requestAudioFocus: (source: 'music' | 'video') => Promise<{
    granted: boolean;
    activeSource: 'none' | 'music' | 'video' | 'web';
    pausedSources: Array<'music' | 'video' | 'web'>;
    webPauseResult?: { pausedCount: number; stillAudible: boolean; limitation?: string };
  }>;
  reportAudioState: (source: 'music' | 'video', playing: boolean) => Promise<{
    activeSource: 'none' | 'music' | 'video' | 'web';
    musicPlaying: boolean;
    videoPlaying: boolean;
    webAudible: boolean;
    lastReason: string | null;
  }>;
  getAudioCoordinatorState: () => Promise<{
    activeSource: 'none' | 'music' | 'video' | 'web';
    musicPlaying: boolean;
    videoPlaying: boolean;
    webAudible: boolean;
    lastReason: string | null;
  }>;
  onAudioCommand: (
    callback: (cmd: { target: 'music' | 'video'; action: 'pause'; reason?: string }) => void
  ) => () => void;
  onAudioStateChange: (
    callback: (state: {
      activeSource: 'none' | 'music' | 'video' | 'web';
      musicPlaying: boolean;
      videoPlaying: boolean;
      webAudible: boolean;
      lastReason: string | null;
    }) => void
  ) => () => void;
}

declare global {
  interface Window {
    sonoraAPI?: SonoraAPI;
  }
}
