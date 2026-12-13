import fs from 'fs';
import { getDatabase } from './db';

export interface TrackRow {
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
  source_type: 'local';
  media_type: 'audio' | 'video';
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

const TRACK_SELECT = `
  SELECT
    t.id,
    t.title,
    t.artist_id,
    COALESCE(ar.name, 'Unknown Artist') AS artist_name,
    t.album_id,
    COALESCE(al.name, 'Unknown Album') AS album_name,
    t.genre_id,
    COALESCE(g.name, 'Unknown Genre') AS genre_name,
    t.year,
    t.track_number,
    t.duration,
    t.file_path,
    t.file_hash,
    t.file_size,
    t.format,
    t.bitrate,
    COALESCE(t.artwork_path, al.artwork_path) AS artwork_path,
    t.source_type,
    COALESCE(t.media_type, 'audio') AS media_type,
    t.width,
    t.height,
    t.video_codec,
    t.audio_codec,
    t.external_url,
    t.is_missing,
    CASE WHEN f.track_id IS NOT NULL THEN 1 ELSE 0 END AS is_favorite,
    t.play_count,
    t.last_played_at,
    t.created_at,
    t.updated_at
  FROM tracks t
  LEFT JOIN artists ar ON ar.id = t.artist_id
  LEFT JOIN albums al ON al.id = t.album_id
  LEFT JOIN genres g ON g.id = t.genre_id
  LEFT JOIN favorites f ON f.track_id = t.id
`;

function mapTrackRow(row: any): TrackRow {
  return {
    ...row,
    is_missing: Boolean(row.is_missing),
    is_favorite: Boolean(row.is_favorite),
  };
}

export function getOrCreateArtist(name: string): number {
  const db = getDatabase();
  const cleanName = name.trim() || 'Unknown Artist';
  const existing = db.prepare('SELECT id FROM artists WHERE name = ?').get(cleanName) as { id: number } | undefined;
  if (existing) return existing.id;
  const info = db.prepare('INSERT INTO artists (name) VALUES (?)').run(cleanName);
  return Number(info.lastInsertRowid);
}

export function getOrCreateAlbum(
  name: string,
  artistId: number | null,
  year: number | null,
  artworkPath: string | null
): number {
  const db = getDatabase();
  const cleanName = name.trim() || 'Unknown Album';
  const existing = db
    .prepare('SELECT id, artwork_path FROM albums WHERE name = ? AND (artist_id IS ? OR artist_id = ?)')
    .get(cleanName, artistId, artistId) as { id: number; artwork_path: string | null } | undefined;

  if (existing) {
    if (!existing.artwork_path && artworkPath) {
      db.prepare('UPDATE albums SET artwork_path = ? WHERE id = ?').run(artworkPath, existing.id);
    }
    return existing.id;
  }

  const info = db
    .prepare('INSERT INTO albums (name, artist_id, year, artwork_path) VALUES (?, ?, ?, ?)')
    .run(cleanName, artistId, year, artworkPath);
  return Number(info.lastInsertRowid);
}

export function getOrCreateGenre(name: string): number {
  const db = getDatabase();
  const cleanName = name.trim() || 'Unknown Genre';
  const existing = db.prepare('SELECT id FROM genres WHERE name = ?').get(cleanName) as { id: number } | undefined;
  if (existing) return existing.id;
  const info = db.prepare('INSERT INTO genres (name) VALUES (?)').run(cleanName);
  return Number(info.lastInsertRowid);
}

export interface InsertLocalTrackInput {
  title: string;
  artistName: string;
  albumName: string;
  genreName: string;
  year: number | null;
  trackNumber: number | null;
  duration: number;
  filePath: string;
  fileHash: string;
  fileSize: number;
  format: string;
  bitrate: number | null;
  artworkPath: string | null;
  embeddedLyrics?: string | null;
  mediaType?: 'audio' | 'video';
  width?: number | null;
  height?: number | null;
  videoCodec?: string | null;
  audioCodec?: string | null;
}

export function findDuplicateTrack(filePath: string, fileHash: string, includeHashCheck = true): TrackRow | null {
  const db = getDatabase();
  const byPath = db.prepare(`${TRACK_SELECT} WHERE t.file_path = ?`).get(filePath);
  if (byPath) return mapTrackRow(byPath);

  if (includeHashCheck && fileHash) {
    const byHash = db.prepare(`${TRACK_SELECT} WHERE t.file_hash = ? LIMIT 1`).get(fileHash);
    if (byHash) return mapTrackRow(byHash);
  }
  return null;
}

export function insertLocalTrack(input: InsertLocalTrackInput): TrackRow {
  const db = getDatabase();
  const mediaType = input.mediaType || 'audio';

  const tx = db.transaction(() => {
    const artistId = getOrCreateArtist(input.artistName);
    const albumId = getOrCreateAlbum(input.albumName, artistId, input.year, input.artworkPath);
    const genreId = getOrCreateGenre(input.genreName);

    const info = db
      .prepare(
        `INSERT INTO tracks (
          title, artist_id, album_id, genre_id, year, track_number, duration,
          file_path, file_hash, file_size, format, bitrate, artwork_path, source_type,
          media_type, width, height, video_codec, audio_codec
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'local', ?, ?, ?, ?, ?)`
      )
      .run(
        input.title,
        artistId,
        albumId,
        genreId,
        input.year,
        input.trackNumber,
        input.duration,
        input.filePath,
        input.fileHash,
        input.fileSize,
        input.format,
        input.bitrate,
        input.artworkPath,
        mediaType,
        input.width ?? null,
        input.height ?? null,
        input.videoCodec ?? null,
        input.audioCodec ?? null
      );

    const trackId = Number(info.lastInsertRowid);

    db.prepare(
      `INSERT INTO audio_sources (track_id, source_type, source_uri, metadata_json)
       VALUES (?, 'local', ?, ?)`
    ).run(
      trackId,
      input.filePath,
      JSON.stringify({
        mediaType,
        format: input.format,
        bitrate: input.bitrate,
        width: input.width ?? null,
        height: input.height ?? null,
      })
    );

    if (input.embeddedLyrics && input.embeddedLyrics.trim()) {
      const isSynced = /\[\d{2}:\d{2}(\.\d{2,3})?\]/.test(input.embeddedLyrics) ? 1 : 0;
      db.prepare(
        `INSERT OR IGNORE INTO lyrics (track_id, content, is_synced, source)
         VALUES (?, ?, ?, 'embedded')`
      ).run(trackId, input.embeddedLyrics.trim(), isSynced);
    }

    return trackId;
  });

  const trackId = tx();
  return getTrackById(trackId)!;
}

export function getTrackById(id: number): TrackRow | null {
  const db = getDatabase();
  const row = db.prepare(`${TRACK_SELECT} WHERE t.id = ?`).get(id);
  return row ? mapTrackRow(row) : null;
}

export function getAllTracks(options?: {
  search?: string;
  genre?: string;
  mediaType?: 'audio' | 'video' | 'all';
  sortBy?: 'title' | 'artist' | 'album' | 'duration' | 'created_at' | 'play_count' | 'file_size';
  sortOrder?: 'asc' | 'desc';
}): TrackRow[] {
  const db = getDatabase();
  const conditions: string[] = [];
  const params: any[] = [];

  if (options?.search && options.search.trim()) {
    const q = `%${options.search.trim()}%`;
    conditions.push('(t.title LIKE ? OR ar.name LIKE ? OR al.name LIKE ?)');
    params.push(q, q, q);
  }

  if (options?.genre && options.genre !== 'all') {
    conditions.push('g.name = ?');
    params.push(options.genre);
  }

  if (options?.mediaType && options.mediaType !== 'all') {
    conditions.push("COALESCE(t.media_type, 'audio') = ?");
    params.push(options.mediaType);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sortColMap: Record<string, string> = {
    title: 't.title COLLATE NOCASE',
    artist: 'ar.name COLLATE NOCASE',
    album: 'al.name COLLATE NOCASE',
    duration: 't.duration',
    created_at: 't.created_at',
    play_count: 't.play_count',
    file_size: 't.file_size',
  };
  const sortCol = sortColMap[options?.sortBy || 'created_at'] || 't.created_at';
  const sortDir = options?.sortOrder === 'asc' ? 'ASC' : 'DESC';

  const rows = db
    .prepare(`${TRACK_SELECT} ${whereClause} ORDER BY ${sortCol} ${sortDir}, t.id DESC`)
    .all(...params);
  return rows.map(mapTrackRow);
}

export function verifyLocalFilesExistence(): { checked: number; missing: number } {
  const db = getDatabase();
  const localTracks = db
    .prepare("SELECT id, file_path, is_missing FROM tracks WHERE source_type = 'local'")
    .all() as Array<{ id: number; file_path: string | null; is_missing: number }>;

  const updateStmt = db.prepare('UPDATE tracks SET is_missing = ? WHERE id = ?');
  let missingCount = 0;

  const tx = db.transaction(() => {
    for (const track of localTracks) {
      const exists = track.file_path ? fs.existsSync(track.file_path) : false;
      const newMissing = exists ? 0 : 1;
      if (newMissing === 1) missingCount++;
      if (newMissing !== track.is_missing) {
        updateStmt.run(newMissing, track.id);
      }
    }
  });
  tx();

  return { checked: localTracks.length, missing: missingCount };
}

export function deleteTrack(id: number): boolean {
  const db = getDatabase();
  const info = db.prepare('DELETE FROM tracks WHERE id = ?').run(id);
  return info.changes > 0;
}

export function getArtists() {
  const db = getDatabase();
  return db
    .prepare(
      `SELECT
        ar.id,
        ar.name,
        COUNT(DISTINCT t.id) AS track_count,
        COUNT(DISTINCT t.album_id) AS album_count,
        MAX(COALESCE(t.artwork_path, al.artwork_path)) AS artwork_path
      FROM artists ar
      INNER JOIN tracks t ON t.artist_id = ar.id
      LEFT JOIN albums al ON al.id = t.album_id
      GROUP BY ar.id
      ORDER BY ar.name COLLATE NOCASE ASC`
    )
    .all();
}

export function getAlbums() {
  const db = getDatabase();
  return db
    .prepare(
      `SELECT
        al.id,
        al.name,
        al.artist_id,
        COALESCE(ar.name, 'Unknown Artist') AS artist_name,
        al.year,
        COALESCE(al.artwork_path, MAX(t.artwork_path)) AS artwork_path,
        COUNT(t.id) AS track_count,
        COALESCE(SUM(t.duration), 0) AS total_duration
      FROM albums al
      INNER JOIN tracks t ON t.album_id = al.id
      LEFT JOIN artists ar ON ar.id = al.artist_id
      GROUP BY al.id
      ORDER BY al.name COLLATE NOCASE ASC`
    )
    .all();
}

export function getGenres(): string[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT DISTINCT g.name
       FROM genres g
       INNER JOIN tracks t ON t.genre_id = g.id
       ORDER BY g.name COLLATE NOCASE ASC`
    )
    .all() as Array<{ name: string }>;
  return rows.map((r) => r.name);
}

export function getTracksByAlbum(albumId: number): TrackRow[] {
  const db = getDatabase();
  const rows = db
    .prepare(`${TRACK_SELECT} WHERE t.album_id = ? ORDER BY t.track_number ASC, t.title ASC`)
    .all(albumId);
  return rows.map(mapTrackRow);
}

export function getTracksByArtist(artistId: number): TrackRow[] {
  const db = getDatabase();
  const rows = db
    .prepare(`${TRACK_SELECT} WHERE t.artist_id = ? ORDER BY al.name ASC, t.track_number ASC, t.title ASC`)
    .all(artistId);
  return rows.map(mapTrackRow);
}

export function toggleFavorite(trackId: number): boolean {
  const db = getDatabase();
  const existing = db.prepare('SELECT track_id FROM favorites WHERE track_id = ?').get(trackId);
  if (existing) {
    db.prepare('DELETE FROM favorites WHERE track_id = ?').run(trackId);
    return false;
  } else {
    db.prepare('INSERT INTO favorites (track_id) VALUES (?)').run(trackId);
    return true;
  }
}

export function getFavorites(): TrackRow[] {
  const db = getDatabase();
  const rows = db
    .prepare(`${TRACK_SELECT} WHERE f.track_id IS NOT NULL ORDER BY f.created_at DESC`)
    .all();
  return rows.map(mapTrackRow);
}

export function recordPlay(trackId: number): void {
  const db = getDatabase();
  const tx = db.transaction(() => {
    db.prepare("UPDATE tracks SET play_count = play_count + 1, last_played_at = datetime('now') WHERE id = ?").run(
      trackId
    );
    db.prepare('INSERT INTO play_history (track_id) VALUES (?)').run(trackId);
  });
  tx();
}

export function getRecentlyPlayed(limit = 50): TrackRow[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT
        t.id,
        t.title,
        t.artist_id,
        COALESCE(ar.name, 'Unknown Artist') AS artist_name,
        t.album_id,
        COALESCE(al.name, 'Unknown Album') AS album_name,
        t.genre_id,
        COALESCE(g.name, 'Unknown Genre') AS genre_name,
        t.year,
        t.track_number,
        t.duration,
        t.file_path,
        t.file_hash,
        t.file_size,
        t.format,
        t.bitrate,
        COALESCE(t.artwork_path, al.artwork_path) AS artwork_path,
        t.source_type,
        COALESCE(t.media_type, 'audio') AS media_type,
        t.width,
        t.height,
        t.video_codec,
        t.audio_codec,
        t.external_url,
        t.is_missing,
        CASE WHEN f.track_id IS NOT NULL THEN 1 ELSE 0 END AS is_favorite,
        t.play_count,
        t.last_played_at,
        t.created_at,
        t.updated_at,
        MAX(ph.played_at) AS latest_play
      FROM play_history ph
      INNER JOIN tracks t ON t.id = ph.track_id
      LEFT JOIN artists ar ON ar.id = t.artist_id
      LEFT JOIN albums al ON al.id = t.album_id
      LEFT JOIN genres g ON g.id = t.genre_id
      LEFT JOIN favorites f ON f.track_id = t.id
      GROUP BY t.id
      ORDER BY latest_play DESC
      LIMIT ?`
    )
    .all(limit);
  return rows.map(mapTrackRow);
}

export function getRecentlyAdded(limit = 25): TrackRow[] {
  const db = getDatabase();
  const rows = db
    .prepare(`${TRACK_SELECT} ORDER BY t.created_at DESC, t.id DESC LIMIT ?`)
    .all(limit);
  return rows.map(mapTrackRow);
}

export function getPlaylists() {
  const db = getDatabase();
  return db
    .prepare(
      `SELECT
        p.*,
        COUNT(pt.id) AS track_count,
        COALESCE(SUM(t.duration), 0) AS total_duration,
        COALESCE(p.artwork_path, MAX(COALESCE(t.artwork_path, al.artwork_path))) AS resolved_artwork
      FROM playlists p
      LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
      LEFT JOIN tracks t ON t.id = pt.track_id
      LEFT JOIN albums al ON al.id = t.album_id
      GROUP BY p.id
      ORDER BY p.is_system DESC, p.updated_at DESC`
    )
    .all()
    .map((row: any) => ({
      ...row,
      is_system: Boolean(row.is_system),
      artwork_path: row.artwork_path || row.resolved_artwork || null,
    }));
}

export function getPlaylistById(id: number) {
  const db = getDatabase();
  const row = db
    .prepare(
      `SELECT
        p.*,
        COUNT(pt.id) AS track_count,
        COALESCE(SUM(t.duration), 0) AS total_duration,
        COALESCE(p.artwork_path, MAX(COALESCE(t.artwork_path, al.artwork_path))) AS resolved_artwork
      FROM playlists p
      LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
      LEFT JOIN tracks t ON t.id = pt.track_id
      LEFT JOIN albums al ON al.id = t.album_id
      WHERE p.id = ?
      GROUP BY p.id`
    )
    .get(id) as any;
  if (!row) return null;
  return {
    ...row,
    is_system: Boolean(row.is_system),
    artwork_path: row.artwork_path || row.resolved_artwork || null,
  };
}

export function createPlaylist(name: string, description = '', artworkPath: string | null = null) {
  const db = getDatabase();
  const info = db
    .prepare('INSERT INTO playlists (name, description, artwork_path) VALUES (?, ?, ?)')
    .run(name.trim() || 'New Playlist', description, artworkPath);
  return getPlaylistById(Number(info.lastInsertRowid));
}

export function updatePlaylist(
  id: number,
  updates: { name?: string; description?: string; artworkPath?: string | null }
) {
  const db = getDatabase();
  const current = db.prepare('SELECT * FROM playlists WHERE id = ?').get(id) as any;
  if (!current) return null;

  db.prepare(
    `UPDATE playlists
     SET name = ?, description = ?, artwork_path = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    updates.name !== undefined ? updates.name.trim() || current.name : current.name,
    updates.description !== undefined ? updates.description : current.description,
    updates.artworkPath !== undefined ? updates.artworkPath : current.artwork_path,
    id
  );
  return getPlaylistById(id);
}

export function deletePlaylist(id: number): boolean {
  const db = getDatabase();
  const info = db.prepare('DELETE FROM playlists WHERE id = ? AND is_system = 0').run(id);
  return info.changes > 0;
}

export function getPlaylistTracks(playlistId: number) {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT
        t.id,
        t.title,
        t.artist_id,
        COALESCE(ar.name, 'Unknown Artist') AS artist_name,
        t.album_id,
        COALESCE(al.name, 'Unknown Album') AS album_name,
        t.genre_id,
        COALESCE(g.name, 'Unknown Genre') AS genre_name,
        t.year,
        t.track_number,
        t.duration,
        t.file_path,
        t.file_hash,
        t.file_size,
        t.format,
        t.bitrate,
        COALESCE(t.artwork_path, al.artwork_path) AS artwork_path,
        t.source_type,
        COALESCE(t.media_type, 'audio') AS media_type,
        t.width,
        t.height,
        t.video_codec,
        t.audio_codec,
        t.external_url,
        t.is_missing,
        CASE WHEN f.track_id IS NOT NULL THEN 1 ELSE 0 END AS is_favorite,
        t.play_count,
        t.last_played_at,
        t.created_at,
        t.updated_at,
        pt.id AS playlist_track_id,
        pt.position,
        pt.added_at
      FROM playlist_tracks pt
      INNER JOIN tracks t ON t.id = pt.track_id
      LEFT JOIN artists ar ON ar.id = t.artist_id
      LEFT JOIN albums al ON al.id = t.album_id
      LEFT JOIN genres g ON g.id = t.genre_id
      LEFT JOIN favorites f ON f.track_id = t.id
      WHERE pt.playlist_id = ?
      ORDER BY pt.position ASC, pt.id ASC`
    )
    .all(playlistId);
  return rows.map(mapTrackRow);
}

export function addTrackToPlaylist(playlistId: number, trackId: number): void {
  const db = getDatabase();
  const maxPosRow = db
    .prepare('SELECT COALESCE(MAX(position), -1) AS max_pos FROM playlist_tracks WHERE playlist_id = ?')
    .get(playlistId) as { max_pos: number };
  const nextPos = maxPosRow.max_pos + 1;

  db.prepare('INSERT INTO playlist_tracks (playlist_id, track_id, position) VALUES (?, ?, ?)').run(
    playlistId,
    trackId,
    nextPos
  );
  db.prepare("UPDATE playlists SET updated_at = datetime('now') WHERE id = ?").run(playlistId);
}

export function removeTrackFromPlaylist(playlistId: number, playlistTrackId: number): void {
  const db = getDatabase();
  db.prepare('DELETE FROM playlist_tracks WHERE id = ? AND playlist_id = ?').run(playlistTrackId, playlistId);
  db.prepare("UPDATE playlists SET updated_at = datetime('now') WHERE id = ?").run(playlistId);
}

export function reorderPlaylistTracks(playlistId: number, orderedPlaylistTrackIds: number[]): void {
  const db = getDatabase();
  const stmt = db.prepare('UPDATE playlist_tracks SET position = ? WHERE id = ? AND playlist_id = ?');
  const tx = db.transaction(() => {
    orderedPlaylistTrackIds.forEach((ptId, idx) => {
      stmt.run(idx, ptId, playlistId);
    });
    db.prepare("UPDATE playlists SET updated_at = datetime('now') WHERE id = ?").run(playlistId);
  });
  tx();
}

export function getLyrics(trackId: number) {
  const db = getDatabase();
  const row = db.prepare('SELECT * FROM lyrics WHERE track_id = ?').get(trackId) as any;
  if (!row) return null;
  return { ...row, is_synced: Boolean(row.is_synced) };
}

export function saveLyrics(
  trackId: number,
  content: string,
  isSynced: boolean,
  source: 'embedded' | 'lrc' | 'manual'
) {
  const db = getDatabase();
  db.prepare(
    `INSERT INTO lyrics (track_id, content, is_synced, source, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(track_id) DO UPDATE SET
       content = excluded.content,
       is_synced = excluded.is_synced,
       source = excluded.source,
       updated_at = datetime('now')`
  ).run(trackId, content, isSynced ? 1 : 0, source);
  return getLyrics(trackId);
}

export const DEFAULT_SETTINGS = {
  minimizeToTray: false,
  closeToTray: false,
  startOnBoot: false,
  desktopNotifications: true,
  defaultVolume: 0.8,
  resumeOnStartup: true,
  lastTrackId: null as number | null,
  lastPosition: 0,
  shuffle: false,
  repeatMode: 'off' as 'off' | 'all' | 'one',
  eqEnabled: false,
  eqActivePreset: 'normal',
  eqCustomPresets: [] as any[],
  eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  eqBass: 0,
  eqTreble: 0,
  eqPreamp: 0,
  watchedFolders: [] as string[],
  duplicateHandling: 'skip' as 'skip' | 'keep_both',
  ffmpegPath: '',
  // Video resume state
  lastVideoId: null as number | null,
  lastVideoPosition: 0,
  videoPositions: {} as Record<string, number>,
  // Web Player state
  lastWebUrl: '',
  browserZoom: 0,
  recentSites: [] as Array<{ url: string; title: string; visitedAt: string }>,
};

export function getAllSettings() {
  const db = getDatabase();
  const rows = db.prepare('SELECT key, value FROM app_settings').all() as Array<{ key: string; value: string }>;
  const settings: Record<string, any> = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    try {
      settings[row.key] = JSON.parse(row.value);
    } catch {
      settings[row.key] = row.value;
    }
  }
  return settings;
}

export function saveSettings(partial: Record<string, any>) {
  const db = getDatabase();
  const stmt = db.prepare(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );
  const tx = db.transaction(() => {
    for (const [k, v] of Object.entries(partial)) {
      if (v !== undefined) {
        stmt.run(k, JSON.stringify(v));
      }
    }
  });
  tx();
  return getAllSettings();
}

// --- Local Import History ---

export interface ImportHistoryRow {
  id: number;
  file_path: string;
  file_name: string;
  media_type: 'audio' | 'video';
  file_size: number;
  status: 'imported' | 'duplicate' | 'failed';
  error_message: string | null;
  track_id: number | null;
  imported_at: string;
}

export function recordImportHistory(input: {
  filePath: string;
  fileName: string;
  mediaType: 'audio' | 'video';
  fileSize: number;
  status: 'imported' | 'duplicate' | 'failed';
  errorMessage?: string | null;
  trackId?: number | null;
}): void {
  const db = getDatabase();
  db.prepare(
    `INSERT INTO import_history (file_path, file_name, media_type, file_size, status, error_message, track_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    input.filePath,
    input.fileName,
    input.mediaType,
    input.fileSize,
    input.status,
    input.errorMessage ?? null,
    input.trackId ?? null
  );
}

export function getImportHistory(limit = 50): ImportHistoryRow[] {
  const db = getDatabase();
  return db
    .prepare('SELECT * FROM import_history ORDER BY imported_at DESC, id DESC LIMIT ?')
    .all(limit) as ImportHistoryRow[];
}
