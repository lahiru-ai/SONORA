import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'path';
import fs from 'fs';
import { IPC_CHANNELS } from './channels';
import {
  assertBoolean,
  assertIntArray,
  assertOptionalString,
  assertPlainObject,
  assertPositiveInt,
  assertString,
} from './validators';
import {
  addTrackToPlaylist,
  createPlaylist,
  deletePlaylist,
  deleteTrack,
  getAlbums,
  getAllSettings,
  getAllTracks,
  getArtists,
  getFavorites,
  getGenres,
  getImportHistory,
  getLyrics,
  getPlaylistById,
  getPlaylists,
  getPlaylistTracks,
  getRecentlyAdded,
  getRecentlyPlayed,
  getTrackById,
  getTracksByAlbum,
  getTracksByArtist,
  recordPlay,
  removeTrackFromPlaylist,
  reorderPlaylistTracks,
  saveLyrics,
  saveSettings,
  toggleFavorite,
  updatePlaylist,
  verifyLocalFilesExistence,
} from '../database/repositories';
import { cancelConversion, convertVideoToMp4, getFfmpegStatus } from '../media/ffmpeg';
import { backupDatabase, restoreDatabase } from '../database/db';
import {
  exportM3UPlaylist,
  importLrcFile,
  importM3UPlaylist,
  importMediaFiles,
  importMediaFolder,
  ImportMediaFilter,
} from '../audio-import/importer';
import { isSupportedMediaFile, scanDirectoryForMedia } from '../filesystem/paths';
import { updateTrayPlaybackState } from '../system/tray';
import { showTrackNotification } from '../system/notifications';
import { audioCoordinator } from '../media/audioCoordinator';

export interface HandlerContext {
  getMainWindow: () => BrowserWindow | null;
  onQuit: () => void;
  toggleMiniPlayer: (enable: boolean) => boolean;
}

export function registerIpcHandlers(ctx: HandlerContext): void {
  // Library
  ipcMain.handle(IPC_CHANNELS.LIBRARY_GET_TRACKS, (_e, options) => {
    const opts = options ? assertPlainObject(options, 'options') : undefined;
    return getAllTracks(opts);
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_GET_TRACK, (_e, id) => {
    return getTrackById(assertPositiveInt(id, 'trackId'));
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_DELETE_TRACK, (_e, id) => {
    return deleteTrack(assertPositiveInt(id, 'trackId'));
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_VERIFY_MISSING, () => {
    return verifyLocalFilesExistence();
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_GET_ARTISTS, () => getArtists());
  ipcMain.handle(IPC_CHANNELS.LIBRARY_GET_ALBUMS, () => getAlbums());
  ipcMain.handle(IPC_CHANNELS.LIBRARY_GET_GENRES, () => getGenres());

  ipcMain.handle(IPC_CHANNELS.LIBRARY_GET_ALBUM_TRACKS, (_e, albumId) => {
    return getTracksByAlbum(assertPositiveInt(albumId, 'albumId'));
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_GET_ARTIST_TRACKS, (_e, artistId) => {
    return getTracksByArtist(assertPositiveInt(artistId, 'artistId'));
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_GET_RECENT_ADDED, (_e, limit) => {
    const safeLimit = limit !== undefined ? assertPositiveInt(limit, 'limit') : 25;
    return getRecentlyAdded(safeLimit);
  });

function parseImportMediaFilter(options: unknown): ImportMediaFilter {
  if (options === undefined || options === null) return 'all';
  const obj = assertPlainObject(options, 'options');
  if (obj.mediaType === undefined || obj.mediaType === null) return 'all';
  if (obj.mediaType === 'audio' || obj.mediaType === 'video' || obj.mediaType === 'all') {
    return obj.mediaType;
  }
  throw new Error('Invalid mediaType: expected "audio", "video", or "all".');
}

const AUDIO_EXTENSIONS = ['mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg', 'opus'];
const VIDEO_EXTENSIONS = ['mp4', 'webm', 'mkv', 'mov'];

function getDialogFiltersForMedia(mediaFilter: ImportMediaFilter): Electron.FileFilter[] {
  if (mediaFilter === 'audio') {
    return [{ name: 'Audio Files', extensions: AUDIO_EXTENSIONS }];
  }
  if (mediaFilter === 'video') {
    return [{ name: 'Video Files', extensions: VIDEO_EXTENSIONS }];
  }
  return [
    { name: 'Media Files (Audio & Video)', extensions: [...AUDIO_EXTENSIONS, ...VIDEO_EXTENSIONS] },
    { name: 'Audio Files', extensions: AUDIO_EXTENSIONS },
    { name: 'Video Files', extensions: VIDEO_EXTENSIONS },
  ];
}

  // Local Media Import (Audio / Video)
  ipcMain.handle(IPC_CHANNELS.IMPORT_SELECT_FILES, async (_e, options) => {
    const mediaFilter = parseImportMediaFilter(options);
    const win = ctx.getMainWindow();
    const title =
      mediaFilter === 'audio'
        ? 'Import Music Files'
        : mediaFilter === 'video'
          ? 'Import Video Files'
          : 'Import Audio & Video Files';
    const res = await dialog.showOpenDialog(win || (undefined as any), {
      title,
      properties: ['openFile', 'multiSelections'],
      filters: getDialogFiltersForMedia(mediaFilter),
    });
    if (res.canceled || res.filePaths.length === 0) {
      return null;
    }

    return importMediaFiles(
      res.filePaths,
      (current, total, filePath) => {
        win?.webContents.send(IPC_CHANNELS.IMPORT_PROGRESS, { current, total, filePath });
      },
      mediaFilter
    );
  });

  ipcMain.handle(IPC_CHANNELS.IMPORT_SELECT_FOLDER, async (_e, options) => {
    const mediaFilter = parseImportMediaFilter(options);
    const win = ctx.getMainWindow();
    const title =
      mediaFilter === 'audio'
        ? 'Import Music Folder'
        : mediaFilter === 'video'
          ? 'Import Video Folder'
          : 'Import Media Folder';
    const res = await dialog.showOpenDialog(win || (undefined as any), {
      title,
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return null;
    }

    const folderPath = res.filePaths[0];
    const currentSettings = getAllSettings();
    const watchedFolders: string[] = Array.isArray(currentSettings.watchedFolders)
      ? currentSettings.watchedFolders
      : [];
    if (!watchedFolders.includes(folderPath)) {
      saveSettings({ watchedFolders: [...watchedFolders, folderPath] });
    }

    return importMediaFolder(
      folderPath,
      (current, total, filePath) => {
        win?.webContents.send(IPC_CHANNELS.IMPORT_PROGRESS, { current, total, filePath });
      },
      mediaFilter
    );
  });

  ipcMain.handle(IPC_CHANNELS.IMPORT_PATHS, async (_e, rawPaths, options) => {
    if (!Array.isArray(rawPaths)) {
      throw new Error('Invalid paths: expected array of strings.');
    }
    const mediaFilter = parseImportMediaFilter(options);
    const win = ctx.getMainWindow();
    const expandedFiles: string[] = [];
    for (const p of rawPaths) {
      if (typeof p !== 'string' || !p.trim()) continue;
      const resolved = path.resolve(p);
      try {
        const stat = fs.statSync(resolved);
        if (stat.isDirectory()) {
          expandedFiles.push(...scanDirectoryForMedia(resolved, mediaFilter));
        } else if (stat.isFile() && isSupportedMediaFile(resolved, mediaFilter)) {
          expandedFiles.push(resolved);
        }
      } catch {
        // ignore inaccessible paths
      }
    }
    return importMediaFiles(
      expandedFiles,
      (current, total, filePath) => {
        win?.webContents.send(IPC_CHANNELS.IMPORT_PROGRESS, { current, total, filePath });
      },
      mediaFilter
    );
  });

  ipcMain.handle(IPC_CHANNELS.IMPORT_SCAN_FOLDER, async (_e, folderPath, options) => {
    const validPath = assertString(folderPath, 'folderPath');
    const mediaFilter = parseImportMediaFilter(options);
    const win = ctx.getMainWindow();
    return importMediaFolder(
      validPath,
      (current, total, filePath) => {
        win?.webContents.send(IPC_CHANNELS.IMPORT_PROGRESS, { current, total, filePath });
      },
      mediaFilter
    );
  });

  ipcMain.handle(IPC_CHANNELS.IMPORT_GET_HISTORY, (_e, limit) => {
    const safeLimit = limit !== undefined ? assertPositiveInt(limit, 'limit') : 50;
    return getImportHistory(safeLimit);
  });

  // Favorites & History
  ipcMain.handle(IPC_CHANNELS.FAVORITES_TOGGLE, (_e, trackId) => {
    return toggleFavorite(assertPositiveInt(trackId, 'trackId'));
  });

  ipcMain.handle(IPC_CHANNELS.FAVORITES_GET_ALL, () => getFavorites());

  ipcMain.handle(IPC_CHANNELS.HISTORY_RECORD_PLAY, (_e, trackId) => {
    recordPlay(assertPositiveInt(trackId, 'trackId'));
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.HISTORY_GET_RECENT, (_e, limit) => {
    const safeLimit = limit !== undefined ? assertPositiveInt(limit, 'limit') : 50;
    return getRecentlyPlayed(safeLimit);
  });

  // Playlists
  ipcMain.handle(IPC_CHANNELS.PLAYLISTS_GET_ALL, () => getPlaylists());
  ipcMain.handle(IPC_CHANNELS.PLAYLISTS_GET_BY_ID, (_e, id) => {
    return getPlaylistById(assertPositiveInt(id, 'playlistId'));
  });

  ipcMain.handle(IPC_CHANNELS.PLAYLISTS_CREATE, (_e, payload) => {
    const data = assertPlainObject(payload, 'payload');
    const name = assertString(data.name, 'name', 200);
    const description = assertOptionalString(data.description, 'description', 1000) || '';
    return createPlaylist(name, description);
  });

  ipcMain.handle(IPC_CHANNELS.PLAYLISTS_UPDATE, (_e, payload) => {
    const data = assertPlainObject(payload, 'payload');
    const id = assertPositiveInt(data.id, 'playlistId');
    const name = assertOptionalString(data.name, 'name', 200);
    const description = assertOptionalString(data.description, 'description', 1000);
    return updatePlaylist(id, { name, description });
  });

  ipcMain.handle(IPC_CHANNELS.PLAYLISTS_DELETE, (_e, id) => {
    return deletePlaylist(assertPositiveInt(id, 'playlistId'));
  });

  ipcMain.handle(IPC_CHANNELS.PLAYLISTS_GET_TRACKS, (_e, playlistId) => {
    return getPlaylistTracks(assertPositiveInt(playlistId, 'playlistId'));
  });

  ipcMain.handle(IPC_CHANNELS.PLAYLISTS_ADD_TRACK, (_e, payload) => {
    const data = assertPlainObject(payload, 'payload');
    addTrackToPlaylist(
      assertPositiveInt(data.playlistId, 'playlistId'),
      assertPositiveInt(data.trackId, 'trackId')
    );
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.PLAYLISTS_REMOVE_TRACK, (_e, payload) => {
    const data = assertPlainObject(payload, 'payload');
    removeTrackFromPlaylist(
      assertPositiveInt(data.playlistId, 'playlistId'),
      assertPositiveInt(data.playlistTrackId, 'playlistTrackId')
    );
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.PLAYLISTS_REORDER_TRACKS, (_e, payload) => {
    const data = assertPlainObject(payload, 'payload');
    reorderPlaylistTracks(
      assertPositiveInt(data.playlistId, 'playlistId'),
      assertIntArray(data.orderedPlaylistTrackIds, 'orderedPlaylistTrackIds')
    );
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.PLAYLISTS_IMPORT_M3U, async () => {
    const win = ctx.getMainWindow();
    const res = await dialog.showOpenDialog(win || (undefined as any), {
      title: 'Import M3U Playlist',
      properties: ['openFile'],
      filters: [{ name: 'M3U Playlists', extensions: ['m3u', 'm3u8'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return importM3UPlaylist(res.filePaths[0]);
  });

  ipcMain.handle(IPC_CHANNELS.PLAYLISTS_EXPORT_M3U, async (_e, playlistId) => {
    const id = assertPositiveInt(playlistId, 'playlistId');
    const playlist = getPlaylistById(id);
    if (!playlist) throw new Error('Playlist not found.');

    const win = ctx.getMainWindow();
    const res = await dialog.showSaveDialog(win || (undefined as any), {
      title: 'Export Playlist as M3U',
      defaultPath: `${playlist.name.replace(/[<>:"/\\|?*]/g, '_')}.m3u8`,
      filters: [{ name: 'M3U8 Playlist', extensions: ['m3u8', 'm3u'] }],
    });
    if (res.canceled || !res.filePath) return false;
    exportM3UPlaylist(id, res.filePath);
    return true;
  });

  // Lyrics
  ipcMain.handle(IPC_CHANNELS.LYRICS_GET, (_e, trackId) => {
    return getLyrics(assertPositiveInt(trackId, 'trackId'));
  });

  ipcMain.handle(IPC_CHANNELS.LYRICS_SAVE, (_e, payload) => {
    const data = assertPlainObject(payload, 'payload');
    const trackId = assertPositiveInt(data.trackId, 'trackId');
    const content = assertString(data.content, 'content', 100000);
    const isSynced = /\[\d{2}:\d{2}(\.\d{2,3})?\]/.test(content);
    const source = data.source === 'lrc' || data.source === 'embedded' ? data.source : 'manual';
    return saveLyrics(trackId, content, isSynced, source);
  });

  ipcMain.handle(IPC_CHANNELS.LYRICS_IMPORT_LRC, async (_e, trackId) => {
    const id = assertPositiveInt(trackId, 'trackId');
    const win = ctx.getMainWindow();
    const res = await dialog.showOpenDialog(win || (undefined as any), {
      title: 'Import LRC Lyrics File',
      properties: ['openFile'],
      filters: [{ name: 'LRC Lyrics', extensions: ['lrc', 'txt'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return importLrcFile(res.filePaths[0], id);
  });

  // Settings & DB Backup
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET_ALL, () => getAllSettings());

  ipcMain.handle(IPC_CHANNELS.SETTINGS_SAVE, (_e, partial) => {
    const data = assertPlainObject(partial, 'settings');
    const updated = saveSettings(data);

    if (typeof data.startOnBoot === 'boolean') {
      try {
        app.setLoginItemSettings({ openAtLogin: data.startOnBoot });
      } catch {
        // Ignore on unsupported dev environments
      }
    }
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.DB_BACKUP, async () => {
    const win = ctx.getMainWindow();
    const res = await dialog.showSaveDialog(win || (undefined as any), {
      title: 'Backup SONORA Database',
      defaultPath: `sonora-backup-${new Date().toISOString().slice(0, 10)}.db`,
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
    });
    if (res.canceled || !res.filePath) return false;
    await backupDatabase(res.filePath);
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.DB_RESTORE, async () => {
    const win = ctx.getMainWindow();
    const res = await dialog.showOpenDialog(win || (undefined as any), {
      title: 'Restore SONORA Database',
      properties: ['openFile'],
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return false;
    restoreDatabase(res.filePaths[0], app.getPath('userData'));
    return true;
  });

  // Desktop / Window
  ipcMain.handle(IPC_CHANNELS.SYSTEM_PLAYBACK_STATE, (_e, payload) => {
    const data = assertPlainObject(payload, 'playbackState');
    const isPlaying = Boolean(data.isPlaying);
    const title = typeof data.title === 'string' ? data.title : null;
    const artist = typeof data.artist === 'string' ? data.artist : '';
    const artworkPath = typeof data.artworkPath === 'string' ? data.artworkPath : null;
    const notify = Boolean(data.notify);

    updateTrayPlaybackState(
      isPlaying,
      title ? `${title}${artist ? ` - ${artist}` : ''}` : null,
      ctx.getMainWindow,
      ctx.onQuit
    );

    if (notify && title) {
      const settings = getAllSettings();
      const win = ctx.getMainWindow();
      const shouldNotify = settings.desktopNotifications && (!win || !win.isFocused());
      showTrackNotification(title, artist, artworkPath, shouldNotify);
    }

    return true;
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_TOGGLE_MINI_PLAYER, (_e, enable) => {
    return ctx.toggleMiniPlayer(assertBoolean(enable, 'enable'));
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_GET_VERSION, () => {
    return app.getVersion();
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_WINDOW_CONTROL, (_e, action) => {
    const win = ctx.getMainWindow();
    if (!win || win.isDestroyed()) return { isMaximized: false, isFullScreen: false };
    const cmd = assertString(action, 'action', 30);
    if (cmd === 'minimize') {
      win.minimize();
    } else if (cmd === 'maximize') {
      if (win.isMaximized()) win.unmaximize();
      else win.maximize();
    } else if (cmd === 'fullscreen') {
      win.setFullScreen(!win.isFullScreen());
    } else if (cmd === 'close') {
      win.close();
    }
    return {
      isMaximized: !win.isDestroyed() && win.isMaximized(),
      isFullScreen: !win.isDestroyed() && win.isFullScreen(),
    };
  });

  // --- FFmpeg Conversion (for unsupported video formats) ---
  ipcMain.handle(IPC_CHANNELS.FFMPEG_STATUS, () => {
    const settings = getAllSettings();
    return getFfmpegStatus(settings.ffmpegPath);
  });

  ipcMain.handle(IPC_CHANNELS.FFMPEG_CONVERT_VIDEO_MP4, async (_e, payload) => {
    const data = assertPlainObject(payload, 'payload');
    const inputPath = assertString(data.inputPath, 'inputPath', 2000);
    const jobId = assertOptionalString(data.jobId, 'jobId', 100) || `vconv-${Date.now()}`;
    const outputDir = path.dirname(inputPath);
    const settings = getAllSettings();
    const win = ctx.getMainWindow();

    const result = await convertVideoToMp4({
      jobId,
      inputPath,
      outputDir,
      configuredFfmpegPath: settings.ffmpegPath,
      onProgress: (progress) => {
        if (win && !win.isDestroyed()) {
          win.webContents.send(IPC_CHANNELS.FFMPEG_PROGRESS, progress);
        }
      },
    });

    const imp = await importMediaFiles([result.outputPath]);
    return { ...result, tracks: imp.tracks };
  });

  ipcMain.handle(IPC_CHANNELS.FFMPEG_CANCEL, (_e, jobId) => {
    return cancelConversion(assertString(jobId, 'jobId', 100));
  });

  // --- Video Subtitles ---
  ipcMain.handle(IPC_CHANNELS.VIDEO_SELECT_SUBTITLE, async () => {
    const win = ctx.getMainWindow();
    const res = await dialog.showOpenDialog(win || (undefined as any), {
      title: 'Load Subtitle File',
      properties: ['openFile'],
      filters: [{ name: 'Subtitles', extensions: ['vtt', 'srt'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const subPath = res.filePaths[0];
    const content = fs.readFileSync(subPath, 'utf-8');
    return {
      fileName: path.basename(subPath),
      ext: path.extname(subPath).toLowerCase(),
      content,
    };
  });

  // --- Exclusive Audio Coordination ---
  audioCoordinator.configure({
    sendCommand: (cmd) => {
      const win = ctx.getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.AUDIO_COMMAND, cmd);
      }
    },
    sendState: (state) => {
      const win = ctx.getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.AUDIO_STATE, state);
      }
    },
  });

  ipcMain.handle(IPC_CHANNELS.AUDIO_REQUEST_FOCUS, async (_e, source) => {
    if (source !== 'music' && source !== 'video') {
      throw new Error('Invalid audio focus source.');
    }
    return audioCoordinator.requestFocus(source);
  });

  ipcMain.handle(IPC_CHANNELS.AUDIO_REPORT_STATE, (_e, payload) => {
    const data = assertPlainObject(payload, 'payload');
    const source = data.source;
    if (source !== 'music' && source !== 'video') {
      throw new Error('Invalid audio source.');
    }
    const playing = assertBoolean(data.playing, 'playing');
    return audioCoordinator.reportSourceState(source, playing);
  });

  ipcMain.handle(IPC_CHANNELS.AUDIO_GET_STATE, () => {
    return audioCoordinator.getState();
  });
}
