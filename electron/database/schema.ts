export interface Migration {
  version: number;
  name: string;
  up: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    up: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS artists (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS albums (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL COLLATE NOCASE,
        artist_id INTEGER REFERENCES artists(id) ON DELETE SET NULL,
        year INTEGER,
        artwork_path TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(name, artist_id)
      );

      CREATE TABLE IF NOT EXISTS genres (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE
      );

      CREATE TABLE IF NOT EXISTS tracks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        artist_id INTEGER REFERENCES artists(id) ON DELETE SET NULL,
        album_id INTEGER REFERENCES albums(id) ON DELETE SET NULL,
        genre_id INTEGER REFERENCES genres(id) ON DELETE SET NULL,
        year INTEGER,
        track_number INTEGER,
        duration REAL NOT NULL DEFAULT 0,
        file_path TEXT UNIQUE,
        file_hash TEXT,
        file_size INTEGER,
        format TEXT,
        bitrate INTEGER,
        artwork_path TEXT,
        source_type TEXT NOT NULL DEFAULT 'local' CHECK (source_type IN ('local', 'youtube')),
        external_url TEXT,
        youtube_id TEXT,
        is_missing INTEGER NOT NULL DEFAULT 0,
        play_count INTEGER NOT NULL DEFAULT 0,
        last_played_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS audio_sources (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        track_id INTEGER NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
        source_type TEXT NOT NULL CHECK (source_type IN ('local', 'youtube')),
        source_uri TEXT NOT NULL,
        metadata_json TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS playlists (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        artwork_path TEXT,
        is_system INTEGER NOT NULL DEFAULT 0,
        system_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS playlist_tracks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
        track_id INTEGER NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
        position INTEGER NOT NULL DEFAULT 0,
        added_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS favorites (
        track_id INTEGER PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS play_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        track_id INTEGER NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
        played_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS lyrics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        track_id INTEGER NOT NULL UNIQUE REFERENCES tracks(id) ON DELETE CASCADE,
        content TEXT NOT NULL DEFAULT '',
        is_synced INTEGER NOT NULL DEFAULT 0,
        source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('embedded', 'lrc', 'manual')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- Indexes for large library performance
      CREATE INDEX IF NOT EXISTS idx_tracks_title ON tracks(title COLLATE NOCASE);
      CREATE INDEX IF NOT EXISTS idx_tracks_artist_id ON tracks(artist_id);
      CREATE INDEX IF NOT EXISTS idx_tracks_album_id ON tracks(album_id);
      CREATE INDEX IF NOT EXISTS idx_tracks_genre_id ON tracks(genre_id);
      CREATE INDEX IF NOT EXISTS idx_tracks_file_hash ON tracks(file_hash);
      CREATE INDEX IF NOT EXISTS idx_tracks_youtube_id ON tracks(youtube_id);
      CREATE INDEX IF NOT EXISTS idx_tracks_created_at ON tracks(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_playlist_tracks_playlist_pos ON playlist_tracks(playlist_id, position);
      CREATE INDEX IF NOT EXISTS idx_play_history_played_at ON play_history(played_at DESC);
      CREATE INDEX IF NOT EXISTS idx_play_history_track_id ON play_history(track_id);
    `,
  },
  {
    version: 2,
    name: 'v1_1_downloader_hub',
    up: `
      CREATE TABLE IF NOT EXISTS download_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        file_name TEXT NOT NULL,
        source_url TEXT NOT NULL,
        source_type TEXT NOT NULL DEFAULT 'direct' CHECK (source_type IN ('direct', 'youtube_ref', 'converted')),
        destination_path TEXT,
        file_size INTEGER NOT NULL DEFAULT 0,
        bytes_downloaded INTEGER NOT NULL DEFAULT 0,
        mime_type TEXT,
        format TEXT,
        status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'downloading', 'paused', 'completed', 'failed', 'cancelled')),
        error_message TEXT,
        track_id INTEGER REFERENCES tracks(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        completed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS external_downloader_tools (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        browser TEXT NOT NULL DEFAULT 'default',
        open_in_new_tab INTEGER NOT NULL DEFAULT 1,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS extension_states (
        extension_id TEXT PRIMARY KEY,
        status TEXT NOT NULL DEFAULT 'not_installed' CHECK (status IN ('not_installed', 'store_opened', 'user_confirmed', 'preferred', 'not_compatible', 'manual_setup')),
        is_preferred INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_download_history_status ON download_history(status);
      CREATE INDEX IF NOT EXISTS idx_download_history_created ON download_history(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_download_history_url ON download_history(source_url);
    `,
  },
  {
    version: 3,
    name: 'v1_3_simplified_media_and_web_downloader',
    up: `
      -- Remove obsolete YouTube reference records while preserving all local music & playlists
      DELETE FROM tracks WHERE source_type = 'youtube';

      -- Drop obsolete multi-extension & external downloader tables
      DROP TABLE IF EXISTS external_downloader_tools;
      DROP TABLE IF EXISTS extension_states;

      -- Add video & unified media support columns to tracks
      ALTER TABLE tracks ADD COLUMN media_type TEXT NOT NULL DEFAULT 'audio' CHECK (media_type IN ('audio', 'video'));
      ALTER TABLE tracks ADD COLUMN width INTEGER;
      ALTER TABLE tracks ADD COLUMN height INTEGER;
      ALTER TABLE tracks ADD COLUMN video_codec TEXT;
      ALTER TABLE tracks ADD COLUMN audio_codec TEXT;

      CREATE INDEX IF NOT EXISTS idx_tracks_media_type ON tracks(media_type);

      -- Import history table
      CREATE TABLE IF NOT EXISTS import_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        file_path TEXT NOT NULL,
        file_name TEXT NOT NULL,
        media_type TEXT NOT NULL CHECK (media_type IN ('audio', 'video')),
        file_size INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (status IN ('imported', 'duplicate', 'failed')),
        error_message TEXT,
        track_id INTEGER REFERENCES tracks(id) ON DELETE SET NULL,
        imported_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_import_history_imported_at ON import_history(imported_at DESC);

      -- Migrate download_history to v1.3 Video DownloadHelper folder-monitor workflow
      CREATE TABLE IF NOT EXISTS download_history_v3 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        file_name TEXT NOT NULL,
        file_path TEXT,
        source_url TEXT,
        file_size INTEGER NOT NULL DEFAULT 0,
        file_hash TEXT,
        media_type TEXT NOT NULL DEFAULT 'video' CHECK (media_type IN ('audio', 'video')),
        format TEXT,
        status TEXT NOT NULL DEFAULT 'detected' CHECK (status IN ('detected', 'imported', 'dismissed')),
        track_id INTEGER REFERENCES tracks(id) ON DELETE SET NULL,
        detected_at TEXT NOT NULL DEFAULT (datetime('now')),
        imported_at TEXT
      );

      INSERT INTO download_history_v3 (file_name, file_path, source_url, file_size, format, status, track_id, detected_at, imported_at)
      SELECT
        file_name,
        destination_path,
        source_url,
        file_size,
        format,
        CASE WHEN status = 'completed' AND track_id IS NOT NULL THEN 'imported' ELSE 'dismissed' END,
        track_id,
        created_at,
        completed_at
      FROM download_history;

      DROP TABLE IF EXISTS download_history;
      ALTER TABLE download_history_v3 RENAME TO download_history;

      CREATE INDEX IF NOT EXISTS idx_download_history_status ON download_history(status);
      CREATE INDEX IF NOT EXISTS idx_download_history_detected ON download_history(detected_at DESC);
    `,
  },
  {
    version: 4,
    name: 'v1_4_embedded_browser_downloads',
    up: `
      CREATE TABLE IF NOT EXISTS browser_downloads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        file_name TEXT NOT NULL,
        source_url TEXT NOT NULL,
        source_host TEXT,
        destination_path TEXT,
        mime_type TEXT,
        file_size INTEGER NOT NULL DEFAULT 0,
        bytes_received INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'waiting'
          CHECK (status IN ('waiting', 'downloading', 'paused', 'completed', 'failed', 'cancelled')),
        error_message TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        completed_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_browser_downloads_created ON browser_downloads(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_browser_downloads_status ON browser_downloads(status);
    `,
  },
  {
    version: 5,
    name: 'v2_0_unified_media_app_remove_downloads',
    up: `
      -- SONORA 2.0 is a playback-first app. Download history tables are no
      -- longer used; local imports and all media/library data stay untouched.
      DROP TABLE IF EXISTS browser_downloads;
      DROP TABLE IF EXISTS download_history;

      -- Remove settings that only controlled download monitoring/extension setup.
      DELETE FROM app_settings WHERE key IN (
        'downloadFolderType',
        'downloadFolderPath',
        'autoMonitorDownloads',
        'vdhConfirmedInstalled',
        'lastDownloadUrl'
      );
    `,
  },
];
