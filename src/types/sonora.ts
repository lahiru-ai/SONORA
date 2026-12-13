export type SourceType = 'local';
export type MediaType = 'audio' | 'video';

export interface Track {
  id: number;
  title: string;
  artist_id: number | null;
  artist_name: string;
  album_id: number | null;
  album_name: string;
  genre_id: number | null;
  genre_name: string;
  year: number | null;
  track_number: number | null;
  duration: number;
  file_path: string | null;
  file_hash: string | null;
  file_size: number | null;
  format: string | null;
  bitrate: number | null;
  artwork_path: string | null;
  source_type: SourceType;
  media_type: MediaType;
  width: number | null;
  height: number | null;
  video_codec: string | null;
  audio_codec: string | null;
  external_url: string | null;
  is_missing: boolean;
  is_favorite: boolean;
  play_count: number;
  last_played_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Artist {
  id: number;
  name: string;
  track_count?: number;
  album_count?: number;
  artwork_path?: string | null;
}

export interface Album {
  id: number;
  name: string;
  artist_id: number | null;
  artist_name: string;
  year: number | null;
  artwork_path: string | null;
  track_count?: number;
  total_duration?: number;
}

export interface Playlist {
  id: number;
  name: string;
  description: string;
  artwork_path: string | null;
  is_system: boolean;
  system_key: string | null;
  track_count: number;
  total_duration: number;
  created_at: string;
  updated_at: string;
}

export interface PlaylistTrackItem extends Track {
  playlist_track_id: number;
  position: number;
  added_at: string;
}

export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface LyricsData {
  id?: number;
  track_id: number;
  content: string;
  is_synced: boolean;
  source: 'embedded' | 'lrc' | 'manual';
  updated_at?: string;
}

export interface EqualizerPreset {
  id: string;
  name: string;
  gains: number[];
  bass: number;
  treble: number;
  preamp: number;
  isCustom?: boolean;
}

export interface AppSettings {
  minimizeToTray: boolean;
  closeToTray: boolean;
  startOnBoot: boolean;
  desktopNotifications: boolean;
  defaultVolume: number;
  resumeOnStartup: boolean;
  lastTrackId: number | null;
  lastPosition: number;
  shuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  eqEnabled: boolean;
  eqActivePreset: string;
  eqCustomPresets: EqualizerPreset[];
  eqGains: number[];
  eqBass: number;
  eqTreble: number;
  eqPreamp: number;
  watchedFolders: string[];
  duplicateHandling: 'skip' | 'keep_both';
  ffmpegPath: string;
  lastVideoId: number | null;
  lastVideoPosition: number;
  videoPositions: Record<string, number>;
  lastWebUrl: string;
  browserZoom: number;
  recentSites: RecentSite[];
}

export interface RecentSite {
  url: string;
  title: string;
  visitedAt: string;
}

export interface ImportHistoryItem {
  id: number;
  file_path: string;
  file_name: string;
  media_type: MediaType;
  file_size: number;
  status: 'imported' | 'duplicate' | 'failed';
  error_message: string | null;
  track_id: number | null;
  imported_at: string;
}

export interface FfmpegStatus {
  available: boolean;
  path: string | null;
  version: string | null;
}

export interface ImportResult {
  imported: number;
  skippedDuplicates: number;
  failed: number;
  errors: Array<{ file: string; reason: string }>;
  tracks: Track[];
}

export type NavPage =
  | 'home'
  | 'search'
  | 'library'
  | 'videos'
  | 'video-player'
  | 'web-player'
  | 'import'
  | 'playlists'
  | 'albums'
  | 'artists'
  | 'favorites'
  | 'recent'
  | 'settings'
  | 'playlist-detail'
  | 'album-detail'
  | 'artist-detail';

export type RepeatMode = 'off' | 'all' | 'one';

export interface PlaybackState {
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
}
