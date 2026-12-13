import { contextBridge, ipcRenderer, webUtils } from 'electron';

// NOTE: Preload runs with sandbox: true, so relative require() is forbidden.
// Keep all IPC channel names inlined here (must match electron/ipc/channels.ts).
const CHANNELS = {
  LIBRARY_GET_TRACKS: 'sonora:library:get-tracks',
  LIBRARY_GET_TRACK: 'sonora:library:get-track',
  LIBRARY_DELETE_TRACK: 'sonora:library:delete-track',
  LIBRARY_VERIFY_MISSING: 'sonora:library:verify-missing',
  LIBRARY_GET_ARTISTS: 'sonora:library:get-artists',
  LIBRARY_GET_ALBUMS: 'sonora:library:get-albums',
  LIBRARY_GET_GENRES: 'sonora:library:get-genres',
  LIBRARY_GET_ALBUM_TRACKS: 'sonora:library:get-album-tracks',
  LIBRARY_GET_ARTIST_TRACKS: 'sonora:library:get-artist-tracks',
  LIBRARY_GET_RECENT_ADDED: 'sonora:library:get-recent-added',

  IMPORT_SELECT_FILES: 'sonora:import:select-files',
  IMPORT_SELECT_FOLDER: 'sonora:import:select-folder',
  IMPORT_PATHS: 'sonora:import:paths',
  IMPORT_SCAN_FOLDER: 'sonora:import:scan-folder',
  IMPORT_GET_HISTORY: 'sonora:import:get-history',
  IMPORT_PROGRESS: 'sonora:import:progress',

  FAVORITES_TOGGLE: 'sonora:favorites:toggle',
  FAVORITES_GET_ALL: 'sonora:favorites:get-all',
  HISTORY_RECORD_PLAY: 'sonora:history:record-play',
  HISTORY_GET_RECENT: 'sonora:history:get-recent',

  PLAYLISTS_GET_ALL: 'sonora:playlists:get-all',
  PLAYLISTS_GET_BY_ID: 'sonora:playlists:get-by-id',
  PLAYLISTS_CREATE: 'sonora:playlists:create',
  PLAYLISTS_UPDATE: 'sonora:playlists:update',
  PLAYLISTS_DELETE: 'sonora:playlists:delete',
  PLAYLISTS_GET_TRACKS: 'sonora:playlists:get-tracks',
  PLAYLISTS_ADD_TRACK: 'sonora:playlists:add-track',
  PLAYLISTS_REMOVE_TRACK: 'sonora:playlists:remove-track',
  PLAYLISTS_REORDER_TRACKS: 'sonora:playlists:reorder-tracks',
  PLAYLISTS_IMPORT_M3U: 'sonora:playlists:import-m3u',
  PLAYLISTS_EXPORT_M3U: 'sonora:playlists:export-m3u',

  LYRICS_GET: 'sonora:lyrics:get',
  LYRICS_SAVE: 'sonora:lyrics:save',
  LYRICS_IMPORT_LRC: 'sonora:lyrics:import-lrc',

  SETTINGS_GET_ALL: 'sonora:settings:get-all',
  SETTINGS_SAVE: 'sonora:settings:save',
  DB_BACKUP: 'sonora:db:backup',
  DB_RESTORE: 'sonora:db:restore',

  SYSTEM_PLAYBACK_STATE: 'sonora:system:playback-state',
  SYSTEM_TOGGLE_MINI_PLAYER: 'sonora:system:toggle-mini-player',
  SYSTEM_WINDOW_CONTROL: 'sonora:system:window-control',
  SYSTEM_WINDOW_STATE: 'sonora:system:window-state',
  SYSTEM_GET_VERSION: 'sonora:system:get-version',
  MEDIA_COMMAND: 'sonora:media-command',

  FFMPEG_STATUS: 'sonora:ffmpeg:status',
  FFMPEG_CONVERT_VIDEO_MP4: 'sonora:ffmpeg:convert-video-mp4',
  FFMPEG_CANCEL: 'sonora:ffmpeg:cancel',
  FFMPEG_PROGRESS: 'sonora:ffmpeg:progress',

  VIDEO_SELECT_SUBTITLE: 'sonora:video:select-subtitle',

  BROWSER_NAVIGATE: 'sonora:browser:navigate',
  BROWSER_CONTROL: 'sonora:browser:control',
  BROWSER_BOUNDS: 'sonora:browser:bounds',
  BROWSER_EXTERNAL: 'sonora:browser:external',
  BROWSER_GET_STATE: 'sonora:browser:get-state',
  BROWSER_STATE: 'sonora:browser:state',

  AUDIO_REQUEST_FOCUS: 'sonora:audio:request-focus',
  AUDIO_REPORT_STATE: 'sonora:audio:report-state',
  AUDIO_GET_STATE: 'sonora:audio:get-state',
  AUDIO_COMMAND: 'sonora:audio:command',
  AUDIO_STATE: 'sonora:audio:state',
} as const;

const sonoraAPI = {
  // Library
  getTracks: (options?: any) => ipcRenderer.invoke(CHANNELS.LIBRARY_GET_TRACKS, options),
  getTrack: (id: number) => ipcRenderer.invoke(CHANNELS.LIBRARY_GET_TRACK, id),
  deleteTrack: (id: number) => ipcRenderer.invoke(CHANNELS.LIBRARY_DELETE_TRACK, id),
  verifyMissingFiles: () => ipcRenderer.invoke(CHANNELS.LIBRARY_VERIFY_MISSING),
  getArtists: () => ipcRenderer.invoke(CHANNELS.LIBRARY_GET_ARTISTS),
  getAlbums: () => ipcRenderer.invoke(CHANNELS.LIBRARY_GET_ALBUMS),
  getGenres: () => ipcRenderer.invoke(CHANNELS.LIBRARY_GET_GENRES),
  getAlbumTracks: (albumId: number) => ipcRenderer.invoke(CHANNELS.LIBRARY_GET_ALBUM_TRACKS, albumId),
  getArtistTracks: (artistId: number) => ipcRenderer.invoke(CHANNELS.LIBRARY_GET_ARTIST_TRACKS, artistId),
  getRecentlyAdded: (limit?: number) => ipcRenderer.invoke(CHANNELS.LIBRARY_GET_RECENT_ADDED, limit),

  // Local Media Import
  selectAndImportFiles: (options?: { mediaType?: 'audio' | 'video' | 'all' }) =>
    ipcRenderer.invoke(CHANNELS.IMPORT_SELECT_FILES, options),
  selectAndImportFolder: (options?: { mediaType?: 'audio' | 'video' | 'all' }) =>
    ipcRenderer.invoke(CHANNELS.IMPORT_SELECT_FOLDER, options),
  importPaths: (paths: string[], options?: { mediaType?: 'audio' | 'video' | 'all' }) =>
    ipcRenderer.invoke(CHANNELS.IMPORT_PATHS, paths, options),
  scanFolder: (folderPath: string, options?: { mediaType?: 'audio' | 'video' | 'all' }) =>
    ipcRenderer.invoke(CHANNELS.IMPORT_SCAN_FOLDER, folderPath, options),
  getImportHistory: (limit?: number) => ipcRenderer.invoke(CHANNELS.IMPORT_GET_HISTORY, limit),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  onImportProgress: (callback: (data: { current: number; total: number; filePath: string }) => void) => {
    const listener = (_event: any, data: any) => callback(data);
    ipcRenderer.on(CHANNELS.IMPORT_PROGRESS, listener);
    return () => ipcRenderer.removeListener(CHANNELS.IMPORT_PROGRESS, listener);
  },

  // Favorites & History
  toggleFavorite: (trackId: number) => ipcRenderer.invoke(CHANNELS.FAVORITES_TOGGLE, trackId),
  getFavorites: () => ipcRenderer.invoke(CHANNELS.FAVORITES_GET_ALL),
  recordPlay: (trackId: number) => ipcRenderer.invoke(CHANNELS.HISTORY_RECORD_PLAY, trackId),
  getRecentlyPlayed: (limit?: number) => ipcRenderer.invoke(CHANNELS.HISTORY_GET_RECENT, limit),

  // Playlists
  getPlaylists: () => ipcRenderer.invoke(CHANNELS.PLAYLISTS_GET_ALL),
  getPlaylistById: (id: number) => ipcRenderer.invoke(CHANNELS.PLAYLISTS_GET_BY_ID, id),
  createPlaylist: (name: string, description?: string) =>
    ipcRenderer.invoke(CHANNELS.PLAYLISTS_CREATE, { name, description }),
  updatePlaylist: (id: number, updates: { name?: string; description?: string }) =>
    ipcRenderer.invoke(CHANNELS.PLAYLISTS_UPDATE, { id, ...updates }),
  deletePlaylist: (id: number) => ipcRenderer.invoke(CHANNELS.PLAYLISTS_DELETE, id),
  getPlaylistTracks: (playlistId: number) => ipcRenderer.invoke(CHANNELS.PLAYLISTS_GET_TRACKS, playlistId),
  addTrackToPlaylist: (playlistId: number, trackId: number) =>
    ipcRenderer.invoke(CHANNELS.PLAYLISTS_ADD_TRACK, { playlistId, trackId }),
  removeTrackFromPlaylist: (playlistId: number, playlistTrackId: number) =>
    ipcRenderer.invoke(CHANNELS.PLAYLISTS_REMOVE_TRACK, { playlistId, playlistTrackId }),
  reorderPlaylistTracks: (playlistId: number, orderedPlaylistTrackIds: number[]) =>
    ipcRenderer.invoke(CHANNELS.PLAYLISTS_REORDER_TRACKS, { playlistId, orderedPlaylistTrackIds }),
  importM3U: () => ipcRenderer.invoke(CHANNELS.PLAYLISTS_IMPORT_M3U),
  exportM3U: (playlistId: number) => ipcRenderer.invoke(CHANNELS.PLAYLISTS_EXPORT_M3U, playlistId),

  // Lyrics
  getLyrics: (trackId: number) => ipcRenderer.invoke(CHANNELS.LYRICS_GET, trackId),
  saveLyrics: (trackId: number, content: string, source: 'embedded' | 'lrc' | 'manual' = 'manual') =>
    ipcRenderer.invoke(CHANNELS.LYRICS_SAVE, { trackId, content, source }),
  importLrc: (trackId: number) => ipcRenderer.invoke(CHANNELS.LYRICS_IMPORT_LRC, trackId),

  // Settings & DB
  getSettings: () => ipcRenderer.invoke(CHANNELS.SETTINGS_GET_ALL),
  saveSettings: (partial: Record<string, any>) => ipcRenderer.invoke(CHANNELS.SETTINGS_SAVE, partial),
  backupDatabase: () => ipcRenderer.invoke(CHANNELS.DB_BACKUP),
  restoreDatabase: () => ipcRenderer.invoke(CHANNELS.DB_RESTORE),

  // System / Desktop
  syncPlaybackState: (payload: {
    isPlaying: boolean;
    title?: string;
    artist?: string;
    artworkPath?: string | null;
    notify?: boolean;
  }) => ipcRenderer.invoke(CHANNELS.SYSTEM_PLAYBACK_STATE, payload),
  toggleMiniPlayer: (enable: boolean) => ipcRenderer.invoke(CHANNELS.SYSTEM_TOGGLE_MINI_PLAYER, enable),
  getAppVersion: () => ipcRenderer.invoke(CHANNELS.SYSTEM_GET_VERSION),
  windowControl: (action: 'minimize' | 'maximize' | 'fullscreen' | 'close' | 'get-state') =>
    ipcRenderer.invoke(CHANNELS.SYSTEM_WINDOW_CONTROL, action),
  onWindowStateChange: (
    callback: (state: { isMaximized: boolean; isFullScreen?: boolean }) => void
  ) => {
    const listener = (_event: any, state: { isMaximized: boolean; isFullScreen?: boolean }) =>
      callback(state);
    ipcRenderer.on(CHANNELS.SYSTEM_WINDOW_STATE, listener);
    return () => ipcRenderer.removeListener(CHANNELS.SYSTEM_WINDOW_STATE, listener);
  },
  onMediaCommand: (callback: (cmd: string) => void) => {
    const listener = (_event: any, cmd: string) => callback(cmd);
    ipcRenderer.on(CHANNELS.MEDIA_COMMAND, listener);
    return () => ipcRenderer.removeListener(CHANNELS.MEDIA_COMMAND, listener);
  },

  // FFmpeg Video Conversion
  getFfmpegStatus: () => ipcRenderer.invoke(CHANNELS.FFMPEG_STATUS),
  convertVideoToMp4: (payload: { jobId?: string; inputPath: string }) =>
    ipcRenderer.invoke(CHANNELS.FFMPEG_CONVERT_VIDEO_MP4, payload),
  cancelConversion: (jobId: string) => ipcRenderer.invoke(CHANNELS.FFMPEG_CANCEL, jobId),
  onConversionProgress: (callback: (data: any) => void) => {
    const listener = (_event: any, data: any) => callback(data);
    ipcRenderer.on(CHANNELS.FFMPEG_PROGRESS, listener);
    return () => ipcRenderer.removeListener(CHANNELS.FFMPEG_PROGRESS, listener);
  },

  // Video Subtitles
  selectSubtitleFile: () => ipcRenderer.invoke(CHANNELS.VIDEO_SELECT_SUBTITLE),

  // Isolated Web Player
  browserNavigate: (url: string) => ipcRenderer.invoke(CHANNELS.BROWSER_NAVIGATE, url),
  browserControl: (action: string) => ipcRenderer.invoke(CHANNELS.BROWSER_CONTROL, action),
  browserBounds: (bounds: { x: number; y: number; width: number; height: number } | null) =>
    ipcRenderer.send(CHANNELS.BROWSER_BOUNDS, bounds),
  browserExternal: () => ipcRenderer.invoke(CHANNELS.BROWSER_EXTERNAL),
  browserGetState: () => ipcRenderer.invoke(CHANNELS.BROWSER_GET_STATE),
  onBrowserState: (callback: (data: any) => void) => {
    const listener = (_event: any, data: any) => callback(data);
    ipcRenderer.on(CHANNELS.BROWSER_STATE, listener);
    return () => ipcRenderer.removeListener(CHANNELS.BROWSER_STATE, listener);
  },

  // Exclusive Audio Coordination
  requestAudioFocus: (source: 'music' | 'video') =>
    ipcRenderer.invoke(CHANNELS.AUDIO_REQUEST_FOCUS, source),
  reportAudioState: (source: 'music' | 'video', playing: boolean) =>
    ipcRenderer.invoke(CHANNELS.AUDIO_REPORT_STATE, { source, playing }),
  getAudioCoordinatorState: () => ipcRenderer.invoke(CHANNELS.AUDIO_GET_STATE),
  onAudioCommand: (callback: (cmd: { target: 'music' | 'video'; action: 'pause'; reason?: string }) => void) => {
    const listener = (_event: any, cmd: any) => callback(cmd);
    ipcRenderer.on(CHANNELS.AUDIO_COMMAND, listener);
    return () => ipcRenderer.removeListener(CHANNELS.AUDIO_COMMAND, listener);
  },
  onAudioStateChange: (callback: (state: any) => void) => {
    const listener = (_event: any, state: any) => callback(state);
    ipcRenderer.on(CHANNELS.AUDIO_STATE, listener);
    return () => ipcRenderer.removeListener(CHANNELS.AUDIO_STATE, listener);
  },
};

contextBridge.exposeInMainWorld('sonoraAPI', sonoraAPI);

export type SonoraAPI = typeof sonoraAPI;
