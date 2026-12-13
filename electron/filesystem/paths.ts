import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export const SUPPORTED_AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.wav',
  '.flac',
  '.aac',
  '.m4a',
  '.ogg',
  '.opus',
]);

export const SUPPORTED_VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.webm',
  '.mkv',
  '.mov',
]);

export const SUPPORTED_MEDIA_EXTENSIONS = new Set([
  ...SUPPORTED_AUDIO_EXTENSIONS,
  ...SUPPORTED_VIDEO_EXTENSIONS,
]);

let artworkDirPath = '';

export function initArtworkDir(userDataDir: string): string {
  artworkDirPath = path.join(userDataDir, 'artwork');
  fs.mkdirSync(artworkDirPath, { recursive: true });
  return artworkDirPath;
}

export function getArtworkDir(): string {
  if (!artworkDirPath) {
    throw new Error('Artwork directory not initialized.');
  }
  return artworkDirPath;
}

export function isSupportedAudioFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return SUPPORTED_AUDIO_EXTENSIONS.has(ext);
}

export function isSupportedVideoFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return SUPPORTED_VIDEO_EXTENSIONS.has(ext);
}

export function isSupportedMediaFile(
  filePath: string,
  mediaType: 'audio' | 'video' | 'all' = 'all'
): boolean {
  if (mediaType === 'audio') return isSupportedAudioFile(filePath);
  if (mediaType === 'video') return isSupportedVideoFile(filePath);
  const ext = path.extname(filePath).toLowerCase();
  return SUPPORTED_MEDIA_EXTENSIONS.has(ext);
}

export function getMediaTypeForFile(filePath: string): 'audio' | 'video' {
  return isSupportedVideoFile(filePath) ? 'video' : 'audio';
}

export function scanDirectoryForAudio(dirPath: string): string[] {
  return scanDirectoryForMedia(dirPath, 'audio');
}

export function scanDirectoryForVideo(dirPath: string): string[] {
  return scanDirectoryForMedia(dirPath, 'video');
}

export function scanDirectoryForMedia(
  dirPath: string,
  mediaType: 'audio' | 'video' | 'all' = 'all'
): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dirPath)) return results;

  const stack: string[] = [dirPath];
  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile() && isSupportedMediaFile(fullPath, mediaType)) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

export function computeFileFingerprint(filePath: string): { hash: string; size: number } {
  const stat = fs.statSync(filePath);
  const size = stat.size;
  const hash = crypto.createHash('sha256');
  hash.update(String(size));

  const fd = fs.openSync(filePath, 'r');
  try {
    const chunkSize = 65536; // 64KB
    const buf = Buffer.alloc(Math.min(chunkSize, size));
    if (size > 0) {
      const bytesReadStart = fs.readSync(fd, buf, 0, buf.length, 0);
      hash.update(buf.subarray(0, bytesReadStart));

      if (size > chunkSize) {
        const tailOffset = Math.max(0, size - chunkSize);
        const tailBuf = Buffer.alloc(Math.min(chunkSize, size - tailOffset));
        const bytesReadEnd = fs.readSync(fd, tailBuf, 0, tailBuf.length, tailOffset);
        hash.update(tailBuf.subarray(0, bytesReadEnd));
      }
    }
  } finally {
    fs.closeSync(fd);
  }

  return { hash: hash.digest('hex'), size };
}

export function getMimeTypeForAudio(filePath: string): string {
  return getMimeTypeForMedia(filePath);
}

export function getMimeTypeForMedia(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.mp3':
      return 'audio/mpeg';
    case '.wav':
      return 'audio/wav';
    case '.flac':
      return 'audio/flac';
    case '.aac':
      return 'audio/aac';
    case '.m4a':
      return 'audio/mp4';
    case '.ogg':
      return 'audio/ogg';
    case '.opus':
      return 'audio/opus';
    case '.mp4':
      return 'video/mp4';
    case '.webm':
      return 'video/webm';
    case '.mkv':
      return 'video/x-matroska';
    case '.mov':
      return 'video/quicktime';
    default:
      return 'application/octet-stream';
  }
}

export function getMimeTypeForImage(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.jpg':
    case '.jpeg':
    default:
      return 'image/jpeg';
  }
}
