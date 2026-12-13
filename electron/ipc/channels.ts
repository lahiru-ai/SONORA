export const IPC_CHANNELS = {
  // Library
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

  // Local Media Import
  IMPORT_SELECT_FILES: 'sonora:import:select-files',
  IMPORT_SELECT_FOLDER: 'sonora:import:select-folder',
  IMPORT_PATHS: 'sonora:import:paths',
  IMPORT_SCAN_FOLDER: 'sonora:import:scan-folder',
  IMPORT_GET_HISTORY: 'sonora:import:get-history',
  IMPORT_PROGRESS: 'sonora:import:progress',

  // Favorites & History
  FAVORITES_TOGGLE: 'sonora:favorites:toggle',
  FAVORITES_GET_ALL: 'sonora:favorites:get-all',
  HISTORY_RECORD_PLAY: 'sonora:history:record-play',
  HISTORY_GET_RECENT: 'sonora:history:get-recent',

  // Playlists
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

  // Lyrics
  LYRICS_GET: 'sonora:lyrics:get',
  LYRICS_SAVE: 'sonora:lyrics:save',
  LYRICS_IMPORT_LRC: 'sonora:lyrics:import-lrc',

  // Settings & DB Backup
  SETTINGS_GET_ALL: 'sonora:settings:get-all',
  SETTINGS_SAVE: 'sonora:settings:save',
  DB_BACKUP: 'sonora:db:backup',
  DB_RESTORE: 'sonora:db:restore',

  // Desktop / Window
  SYSTEM_PLAYBACK_STATE: 'sonora:system:playback-state',
  SYSTEM_TOGGLE_MINI_PLAYER: 'sonora:system:toggle-mini-player',
  SYSTEM_WINDOW_CONTROL: 'sonora:system:window-control',
  SYSTEM_WINDOW_STATE: 'sonora:system:window-state',
  SYSTEM_GET_VERSION: 'sonora:system:get-version',
  MEDIA_COMMAND: 'sonora:media-command',

  // FFmpeg Conversion (for incompatible video formats)
  FFMPEG_STATUS: 'sonora:ffmpeg:status',
  FFMPEG_CONVERT_VIDEO_MP4: 'sonora:ffmpeg:convert-video-mp4',
  FFMPEG_CANCEL: 'sonora:ffmpeg:cancel',
  FFMPEG_PROGRESS: 'sonora:ffmpeg:progress',

  // Subtitle Picker for Video Player
  VIDEO_SELECT_SUBTITLE: 'sonora:video:select-subtitle',

  // Isolated embedded Web Player
  BROWSER_NAVIGATE: 'sonora:browser:navigate',
  BROWSER_CONTROL: 'sonora:browser:control',
  BROWSER_BOUNDS: 'sonora:browser:bounds',
  BROWSER_EXTERNAL: 'sonora:browser:external',
  BROWSER_GET_STATE: 'sonora:browser:get-state',
  BROWSER_STATE: 'sonora:browser:state',

  // Exclusive Audio Coordination
  AUDIO_REQUEST_FOCUS: 'sonora:audio:request-focus',
  AUDIO_REPORT_STATE: 'sonora:audio:report-state',
  AUDIO_GET_STATE: 'sonora:audio:get-state',
  AUDIO_COMMAND: 'sonora:audio:command',
  AUDIO_STATE: 'sonora:audio:state',
} as const;
