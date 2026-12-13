import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import Database from 'better-sqlite3';
import {
  initDatabase,
  closeDatabase,
  backupDatabase,
  restoreDatabase,
  getDatabase,
} from '../electron/database/db';
import { MIGRATIONS } from '../electron/database/schema';
import {
  insertLocalTrack,
  getAllTracks,
  toggleFavorite,
  getFavorites,
  recordPlay,
  getRecentlyPlayed,
  createPlaylist,
  addTrackToPlaylist,
  getPlaylistTracks,
  reorderPlaylistTracks,
  removeTrackFromPlaylist,
  deletePlaylist,
  saveLyrics,
  getLyrics,
  saveSettings,
  getAllSettings,
  findDuplicateTrack,
  verifyLocalFilesExistence,
  recordImportHistory,
  getImportHistory,
} from '../electron/database/repositories';

function insertAudio(filePath: string, title: string, hash: string) {
  return insertLocalTrack({
    title,
    artistName: 'Neon Pulse',
    albumName: 'Night Drive',
    genreName: 'Synthwave',
    year: 2025,
    trackNumber: 1,
    duration: 215,
    filePath,
    fileHash: hash,
    fileSize: 1024,
    format: 'MP3',
    bitrate: 320,
    artworkPath: null,
    mediaType: 'audio',
  });
}

describe('SONORA SQLite Database & Repositories', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-test-'));
    initDatabase(tmpDir);
  });

  afterEach(() => {
    closeDatabase();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('creates the v5 schema and inserts/queries local tracks', () => {
    const fakeMp3 = path.join(tmpDir, 'song1.mp3');
    fs.writeFileSync(fakeMp3, 'dummy-audio');

    const track = insertAudio(fakeMp3, 'Midnight Echo', 'abc123hash');

    expect(track.id).toBeGreaterThan(0);
    expect(track.title).toBe('Midnight Echo');
    expect(track.artist_name).toBe('Neon Pulse');
    expect(track.album_name).toBe('Night Drive');
    expect(getAllTracks().length).toBe(1);

    const db = getDatabase();
    expect(
      db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='browser_downloads'").get()
    ).toBeUndefined();
    expect(
      db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='download_history'").get()
    ).toBeUndefined();
    expect(
      (db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as { version: number })
        .version
    ).toBe(5);

    // Duplicate detection by hash
    const dup = findDuplicateTrack(path.join(tmpDir, 'other.mp3'), 'abc123hash');
    expect(dup?.id).toBe(track.id);
  });

  it('handles favorites, play history, and missing files gracefully', () => {
    const fakeMp3 = path.join(tmpDir, 'missing.mp3');
    fs.writeFileSync(fakeMp3, 'dummy');

    const track = insertAudio(fakeMp3, 'Lost Track', 'hash-lost');

    expect(toggleFavorite(track.id)).toBe(true);
    expect(getFavorites().length).toBe(1);
    expect(toggleFavorite(track.id)).toBe(false);
    expect(getFavorites().length).toBe(0);

    recordPlay(track.id);
    const recent = getRecentlyPlayed(10);
    expect(recent.length).toBe(1);
    expect(recent[0].play_count).toBe(1);

    fs.unlinkSync(fakeMp3);
    const check = verifyLocalFilesExistence();
    expect(check.missing).toBe(1);
    expect(getAllTracks()[0].is_missing).toBe(true);
  });

  it('stores audio and video tracks with media-specific metadata', () => {
    const f1 = path.join(tmpDir, 't1.mp3');
    const f2 = path.join(tmpDir, 't2.mp4');
    fs.writeFileSync(f1, 'audio-1');
    fs.writeFileSync(f2, 'video-2');

    const t1 = insertAudio(f1, 'Track One', 'h1');
    const t2 = insertLocalTrack({
      title: 'Video Two',
      artistName: 'Local Video',
      albumName: 'Videos',
      genreName: 'Video',
      year: null,
      trackNumber: null,
      duration: 60,
      filePath: f2,
      fileHash: 'h2',
      fileSize: 7,
      format: 'MP4',
      bitrate: 1500,
      artworkPath: path.join(tmpDir, 'thumb.jpg'),
      mediaType: 'video',
      width: 1280,
      height: 720,
      videoCodec: 'H264',
      audioCodec: 'AAC',
    });

    expect(t1.media_type).toBe('audio');
    expect(t2.media_type).toBe('video');
    expect(t2.width).toBe(1280);
    expect(t2.height).toBe(720);
    expect(t2.video_codec).toBe('H264');
    const videos = getAllTracks({ mediaType: 'video' });
    expect(videos.map((t) => t.title)).toEqual(['Video Two']);
  });

  it('creates, populates, reorders, and persists playlists', () => {
    const f1 = path.join(tmpDir, 'one.mp3');
    const f2 = path.join(tmpDir, 'two.mp3');
    fs.writeFileSync(f1, 'one');
    fs.writeFileSync(f2, 'two');
    const t1 = insertAudio(f1, 'Track One', 'p1');
    const t2 = insertAudio(f2, 'Track Two', 'p2');

    const pl = createPlaylist('Roadtrip', 'Best tracks');
    addTrackToPlaylist(pl.id, t1.id);
    addTrackToPlaylist(pl.id, t2.id);

    let items = getPlaylistTracks(pl.id);
    expect(items.map((i) => i.title)).toEqual(['Track One', 'Track Two']);

    reorderPlaylistTracks(pl.id, [
      items[1].playlist_track_id,
      items[0].playlist_track_id,
    ]);
    items = getPlaylistTracks(pl.id);
    expect(items.map((i) => i.title)).toEqual(['Track Two', 'Track One']);

    removeTrackFromPlaylist(pl.id, items[0].playlist_track_id);
    expect(getPlaylistTracks(pl.id).length).toBe(1);
    expect(deletePlaylist(pl.id)).toBe(true);
  });

  it('persists lyrics, media settings, import history, and backup/restore', async () => {
    const f = path.join(tmpDir, 'lyric.mp3');
    fs.writeFileSync(f, 'lyric-audio');
    const t1 = insertAudio(f, 'Lyric Song', 'lyric-hash');

    saveLyrics(t1.id, '[00:01.00]Hello world', true, 'lrc');
    const lyr = getLyrics(t1.id);
    expect(lyr?.is_synced).toBe(true);
    expect(lyr?.content).toContain('Hello world');

    saveSettings({
      eqEnabled: true,
      eqBass: 4.5,
      closeToTray: false,
      lastVideoId: t1.id,
      lastVideoPosition: 42,
      videoPositions: { [String(t1.id)]: 42 },
      lastWebUrl: 'https://example.com/watch',
      browserZoom: 1.5,
      recentSites: [
        { url: 'https://example.com/watch', title: 'Example', visitedAt: '2026-01-01T00:00:00.000Z' },
      ],
    });
    const settings = getAllSettings();
    expect(settings.eqEnabled).toBe(true);
    expect(settings.eqBass).toBe(4.5);
    expect(settings.closeToTray).toBe(false);
    expect(settings.videoPositions[String(t1.id)]).toBe(42);
    expect(settings.recentSites[0].url).toBe('https://example.com/watch');
    expect(settings.browserZoom).toBe(1.5);
    expect('downloadFolderType' in settings).toBe(false);
    expect('autoMonitorDownloads' in settings).toBe(false);

    recordImportHistory({
      filePath: path.join(tmpDir, 'song.mp3'),
      fileName: 'song.mp3',
      mediaType: 'audio',
      fileSize: 1024,
      status: 'imported',
    });
    expect(getImportHistory(10).length).toBe(1);

    const backupFile = path.join(tmpDir, 'backup.db');
    await backupDatabase(backupFile);
    expect(fs.existsSync(backupFile)).toBe(true);

    restoreDatabase(backupFile, tmpDir);
    expect(getAllTracks().length).toBe(1);
    expect(getImportHistory(10).length).toBe(1);
  });

  it('copies a v4 database before safely removing download data', () => {
    closeDatabase();
    const dbPath = path.join(tmpDir, 'sonora.db');
    for (const suffix of ['', '-wal', '-shm']) {
      const candidate = `${dbPath}${suffix}`;
      if (fs.existsSync(candidate)) fs.unlinkSync(candidate);
    }

    const legacy = new Database(dbPath);
    legacy.pragma('foreign_keys = ON');
    for (const migration of MIGRATIONS.filter((item) => item.version <= 4)) {
      legacy.exec(migration.up);
      legacy
        .prepare('INSERT INTO schema_migrations (version, name) VALUES (?, ?)')
        .run(migration.version, migration.name);
    }

    const artistId = Number(
      legacy.prepare('INSERT INTO artists (name) VALUES (?)').run('Kept Artist').lastInsertRowid
    );
    const trackId = Number(
      legacy
        .prepare(
          'INSERT INTO tracks (title, artist_id, duration, file_path, format) VALUES (?, ?, ?, ?, ?)'
        )
        .run('Kept Track', artistId, 42, path.join(tmpDir, 'kept.mp3'), 'MP3').lastInsertRowid
    );
    const playlistId = Number(
      legacy.prepare('INSERT INTO playlists (name) VALUES (?)').run('Kept Playlist').lastInsertRowid
    );
    legacy
      .prepare('INSERT INTO playlist_tracks (playlist_id, track_id) VALUES (?, ?)')
      .run(playlistId, trackId);
    legacy.prepare('INSERT INTO favorites (track_id) VALUES (?)').run(trackId);
    legacy.prepare('INSERT INTO play_history (track_id) VALUES (?)').run(trackId);
    legacy
      .prepare(
        "INSERT INTO app_settings (key, value) VALUES ('downloadFolderType', '\"custom\"'), ('autoMonitorDownloads', 'true'), ('eqBass', '3')"
      )
      .run();
    legacy
      .prepare(
        "INSERT INTO download_history (file_name, file_path, status) VALUES ('old.mp4', 'C:/old.mp4', 'detected')"
      )
      .run();
    legacy
      .prepare(
        "INSERT INTO browser_downloads (file_name, source_url, status) VALUES ('old.mp3', 'https://example.com/old', 'completed')"
      )
      .run();
    legacy.close();

    initDatabase(tmpDir);

    const upgraded = getDatabase();
    expect(upgraded.prepare('SELECT title FROM tracks WHERE id = ?').get(trackId)).toEqual({
      title: 'Kept Track',
    });
    expect(upgraded.prepare('SELECT name FROM playlists WHERE id = ?').get(playlistId)).toEqual({
      name: 'Kept Playlist',
    });
    expect(upgraded.prepare('SELECT track_id FROM favorites WHERE track_id = ?').get(trackId)).toEqual(
      { track_id: trackId }
    );
    expect(upgraded.prepare('SELECT track_id FROM play_history WHERE track_id = ?').get(trackId)).toEqual(
      { track_id: trackId }
    );
    expect(
      upgraded
        .prepare('SELECT value FROM app_settings WHERE key = ?')
        .get('downloadFolderType')
    ).toBeUndefined();
    expect(getAllSettings().eqBass).toBe(3);

    // Pre-migration snapshot must still contain the removed tables/settings.
    const backupDir = path.join(tmpDir, 'backups');
    const backups = fs.readdirSync(backupDir).filter((name) => name.endsWith('.db'));
    expect(backups.length).toBe(1);
    const snapshot = new Database(path.join(backupDir, backups[0]), { readonly: true });
    expect(
      snapshot
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='browser_downloads'")
        .get()
    ).toEqual({ name: 'browser_downloads' });
    expect(
      snapshot.prepare('SELECT title FROM tracks WHERE id = ?').get(trackId)
    ).toEqual({ title: 'Kept Track' });
    snapshot.close();
  });
});
