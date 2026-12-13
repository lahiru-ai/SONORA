import fs from 'fs';
import path from 'path';
import {
  computeFileFingerprint,
  getMediaTypeForFile,
  isSupportedMediaFile,
  scanDirectoryForMedia,
} from '../filesystem/paths';
import { extractMetadata, extractVideoMetadata } from '../metadata/extractor';
import {
  addTrackToPlaylist,
  createPlaylist,
  findDuplicateTrack,
  getAllSettings,
  getPlaylistById,
  getPlaylistTracks,
  insertLocalTrack,
  recordImportHistory,
  saveLyrics,
  TrackRow,
} from '../database/repositories';

export interface ImportSummary {
  imported: number;
  skippedDuplicates: number;
  failed: number;
  errors: Array<{ file: string; reason: string }>;
  tracks: TrackRow[];
}

export type ImportMediaFilter = 'audio' | 'video' | 'all';

export async function importMediaFiles(
  filePaths: string[],
  onProgress?: (current: number, total: number, filePath: string) => void,
  mediaFilter: ImportMediaFilter = 'all'
): Promise<ImportSummary> {
  const summary: ImportSummary = {
    imported: 0,
    skippedDuplicates: 0,
    failed: 0,
    errors: [],
    tracks: [],
  };

  const validFiles = filePaths.filter((fp) => {
    try {
      return fs.existsSync(fp) && fs.statSync(fp).isFile() && isSupportedMediaFile(fp, mediaFilter);
    } catch {
      return false;
    }
  });

  const settings = getAllSettings();
  const total = validFiles.length;
  for (let i = 0; i < total; i++) {
    const filePath = validFiles[i];
    if (onProgress) onProgress(i + 1, total, filePath);

    const mediaType = getMediaTypeForFile(filePath);
    let fileSize = 0;

    try {
      const normalizedPath = path.resolve(filePath);
      const { hash, size } = computeFileFingerprint(normalizedPath);
      fileSize = size;
      const includeHashCheck = settings.duplicateHandling !== 'keep_both';
      const existing = findDuplicateTrack(normalizedPath, hash, includeHashCheck);

      if (existing) {
        summary.skippedDuplicates++;
        recordImportHistory({
          filePath: normalizedPath,
          fileName: path.basename(normalizedPath),
          mediaType,
          fileSize: size,
          status: 'duplicate',
          trackId: existing.id,
        });
        continue;
      }

      const meta =
        mediaType === 'video'
          ? await extractVideoMetadata(normalizedPath, settings.ffmpegPath)
          : await extractMetadata(normalizedPath);

      const track = insertLocalTrack({
        title: meta.title,
        artistName: meta.artistName,
        albumName: meta.albumName,
        genreName: meta.genreName,
        year: meta.year,
        trackNumber: meta.trackNumber,
        duration: meta.duration,
        filePath: normalizedPath,
        fileHash: hash,
        fileSize: size,
        format: meta.format,
        bitrate: meta.bitrate,
        artworkPath: meta.artworkPath,
        embeddedLyrics: meta.embeddedLyrics,
        mediaType,
        width: meta.width ?? null,
        height: meta.height ?? null,
        videoCodec: meta.videoCodec ?? null,
        audioCodec: meta.audioCodec ?? null,
      });

      recordImportHistory({
        filePath: normalizedPath,
        fileName: path.basename(normalizedPath),
        mediaType,
        fileSize: size,
        status: 'imported',
        trackId: track.id,
      });

      summary.imported++;
      summary.tracks.push(track);
    } catch (err: any) {
      summary.failed++;
      const reason = err?.message || 'Unknown import error';
      summary.errors.push({
        file: filePath,
        reason,
      });
      try {
        recordImportHistory({
          filePath,
          fileName: path.basename(filePath),
          mediaType,
          fileSize,
          status: 'failed',
          errorMessage: reason,
        });
      } catch {
        // ignore history logging errors
      }
    }
  }

  return summary;
}

export async function importAudioFiles(
  filePaths: string[],
  onProgress?: (current: number, total: number, filePath: string) => void
): Promise<ImportSummary> {
  return importMediaFiles(filePaths, onProgress, 'audio');
}

export async function importMediaFolder(
  folderPath: string,
  onProgress?: (current: number, total: number, filePath: string) => void,
  mediaFilter: ImportMediaFilter = 'all'
): Promise<ImportSummary> {
  const files = scanDirectoryForMedia(folderPath, mediaFilter);
  return importMediaFiles(files, onProgress, mediaFilter);
}

export async function importAudioFolder(
  folderPath: string,
  onProgress?: (current: number, total: number, filePath: string) => void
): Promise<ImportSummary> {
  return importMediaFolder(folderPath, onProgress, 'audio');
}

export async function importM3UPlaylist(m3uPath: string): Promise<{
  playlist: any;
  importedTracks: number;
  skippedFiles: number;
}> {
  if (!fs.existsSync(m3uPath)) {
    throw new Error('M3U file does not exist.');
  }

  const raw = fs.readFileSync(m3uPath, 'utf-8');
  const baseDir = path.dirname(m3uPath);
  const playlistName = path.basename(m3uPath, path.extname(m3uPath)) || 'Imported Playlist';

  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const resolvedPaths: string[] = [];
  let skippedFiles = 0;

  for (const line of lines) {
    let candidate = line;
    if (candidate.startsWith('file://')) {
      try {
        candidate = decodeURIComponent(new URL(candidate).pathname);
        if (process.platform === 'win32' && candidate.startsWith('/')) {
          candidate = candidate.slice(1);
        }
      } catch {
        skippedFiles++;
        continue;
      }
    }
    const absPath = path.isAbsolute(candidate) ? candidate : path.resolve(baseDir, candidate);
    if (fs.existsSync(absPath) && isSupportedMediaFile(absPath)) {
      resolvedPaths.push(absPath);
    } else {
      skippedFiles++;
    }
  }

  const playlist = createPlaylist(playlistName, `Imported from ${path.basename(m3uPath)}`);
  let importedTracks = 0;

  for (const filePath of resolvedPaths) {
    try {
      const normalized = path.resolve(filePath);
      const { hash, size } = computeFileFingerprint(normalized);
      let track = findDuplicateTrack(normalized, hash);
      if (!track) {
        const meta = await extractMetadata(normalized);
        track = insertLocalTrack({
          title: meta.title,
          artistName: meta.artistName,
          albumName: meta.albumName,
          genreName: meta.genreName,
          year: meta.year,
          trackNumber: meta.trackNumber,
          duration: meta.duration,
          filePath: normalized,
          fileHash: hash,
          fileSize: size,
          format: meta.format,
          bitrate: meta.bitrate,
          artworkPath: meta.artworkPath,
          embeddedLyrics: meta.embeddedLyrics,
        });
      }
      addTrackToPlaylist(playlist.id, track.id);
      importedTracks++;
    } catch {
      skippedFiles++;
    }
  }

  return {
    playlist: getPlaylistById(playlist.id),
    importedTracks,
    skippedFiles,
  };
}

export function exportM3UPlaylist(playlistId: number, destinationPath: string): void {
  const tracks = getPlaylistTracks(playlistId);
  const lines: string[] = ['#EXTM3U'];

  for (const track of tracks) {
    const dur = Math.round(track.duration || 0);
    const artist = track.artist_name || 'Unknown Artist';
    const title = track.title || 'Unknown Title';
    lines.push(`#EXTINF:${dur},${artist} - ${title}`);
    if (track.source_type === 'local' && track.file_path) {
      lines.push(track.file_path);
    } else if (track.external_url) {
      lines.push(track.external_url);
    }
  }

  fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
  fs.writeFileSync(destinationPath, lines.join('\n') + '\n', 'utf-8');
}

export function importLrcFile(lrcPath: string, trackId: number) {
  if (!fs.existsSync(lrcPath)) {
    throw new Error('LRC file does not exist.');
  }
  const content = fs.readFileSync(lrcPath, 'utf-8').trim();
  const isSynced = /\[\d{2}:\d{2}(\.\d{2,3})?\]/.test(content);
  return saveLyrics(trackId, content, isSynced, 'lrc');
}
