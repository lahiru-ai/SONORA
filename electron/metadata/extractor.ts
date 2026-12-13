import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { getArtworkDir } from '../filesystem/paths';
import { resolveFfmpegPath } from '../media/ffmpeg';

export interface ExtractedMetadata {
  title: string;
  artistName: string;
  albumName: string;
  genreName: string;
  year: number | null;
  trackNumber: number | null;
  duration: number;
  format: string;
  bitrate: number | null;
  artworkPath: string | null;
  embeddedLyrics: string | null;
  width?: number | null;
  height?: number | null;
  videoCodec?: string | null;
  audioCodec?: string | null;
}

// music-metadata v10 is ESM-only; dynamic import works cleanly in CommonJS Electron main
let parseFileFn: ((filePath: string, options?: any) => Promise<any>) | null = null;

async function getParseFile() {
  if (!parseFileFn) {
    const mm = await import('music-metadata');
    parseFileFn = mm.parseFile;
  }
  return parseFileFn;
}

export async function extractMetadata(filePath: string): Promise<ExtractedMetadata> {
  const fallbackTitle = path.basename(filePath, path.extname(filePath));
  const extFormat = path.extname(filePath).replace('.', '').toUpperCase() || 'AUDIO';

  try {
    const parseFile = await getParseFile();
    const metadata = await parseFile(filePath, { duration: true });
    const common = metadata.common || {};
    const format = metadata.format || {};

    const title = (common.title && common.title.trim()) || fallbackTitle;
    const artistName =
      (common.artist && common.artist.trim()) ||
      (common.albumartist && common.albumartist.trim()) ||
      'Unknown Artist';
    const albumName = (common.album && common.album.trim()) || 'Unknown Album';
    const genreName =
      Array.isArray(common.genre) && common.genre.length > 0 && common.genre[0]
        ? String(common.genre[0]).trim()
        : 'Unknown Genre';
    const year = typeof common.year === 'number' && common.year > 0 ? common.year : null;
    const trackNumber =
      common.track && typeof common.track.no === 'number' && common.track.no > 0
        ? common.track.no
        : null;
    const duration = typeof format.duration === 'number' && isFinite(format.duration) ? format.duration : 0;
    const bitrate =
      typeof format.bitrate === 'number' && isFinite(format.bitrate)
        ? Math.round(format.bitrate / 1000)
        : null;
    const audioFormat = (format.container || format.codec || extFormat).toUpperCase();

    let artworkPath: string | null = null;
    if (Array.isArray(common.picture) && common.picture.length > 0) {
      const pic = common.picture[0];
      if (pic && pic.data) {
        artworkPath = saveArtworkBuffer(Buffer.from(pic.data), pic.format);
      }
    }

    let embeddedLyrics: string | null = null;
    if (Array.isArray(common.lyrics) && common.lyrics.length > 0) {
      const firstLyric = common.lyrics[0];
      if (typeof firstLyric === 'string') {
        embeddedLyrics = firstLyric;
      } else if (firstLyric && typeof firstLyric.text === 'string') {
        embeddedLyrics = firstLyric.text;
      } else if (firstLyric && Array.isArray(firstLyric.syncText)) {
        embeddedLyrics = firstLyric.syncText
          .map((line: any) => {
            const ms = line.timestamp ?? 0;
            const mins = Math.floor(ms / 60000);
            const secs = ((ms % 60000) / 1000).toFixed(2).padStart(5, '0');
            return `[${String(mins).padStart(2, '0')}:${secs}]${line.text || ''}`;
          })
          .join('\n');
      }
    }

    return {
      title,
      artistName,
      albumName,
      genreName,
      year,
      trackNumber,
      duration,
      format: audioFormat,
      bitrate,
      artworkPath,
      embeddedLyrics,
    };
  } catch {
    return {
      title: fallbackTitle,
      artistName: 'Unknown Artist',
      albumName: 'Unknown Album',
      genreName: 'Unknown Genre',
      year: null,
      trackNumber: null,
      duration: 0,
      format: extFormat,
      bitrate: null,
      artworkPath: null,
      embeddedLyrics: null,
    };
  }
}

function saveArtworkBuffer(data: Buffer, mimeType?: string): string {
  const hash = crypto.createHash('sha1').update(data).digest('hex');
  let ext = '.jpg';
  if (mimeType && mimeType.toLowerCase().includes('png')) ext = '.png';
  else if (mimeType && mimeType.toLowerCase().includes('webp')) ext = '.webp';
  else if (mimeType && mimeType.toLowerCase().includes('gif')) ext = '.gif';

  const fileName = `${hash}${ext}`;
  const targetPath = path.join(getArtworkDir(), fileName);
  if (!fs.existsSync(targetPath)) {
    fs.writeFileSync(targetPath, data);
  }
  return targetPath;
}

function resolveFfprobePath(configuredFfmpegPath?: string): string | null {
  const ffmpegExe = resolveFfmpegPath(configuredFfmpegPath);
  if (ffmpegExe) {
    const dir = path.dirname(ffmpegExe);
    const probeName = process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
    const sibling = path.join(dir, probeName);
    if (fs.existsSync(sibling)) return sibling;
  }
  try {
    const out = execFileSync(process.platform === 'win32' ? 'where.exe' : 'which', ['ffprobe'], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const first = out.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    if (first && fs.existsSync(first)) return first;
  } catch {
    // ignore
  }
  return null;
}

export async function extractVideoMetadata(
  filePath: string,
  configuredFfmpegPath?: string
): Promise<ExtractedMetadata> {
  const fallbackTitle = path.basename(filePath, path.extname(filePath));
  const extFormat = path.extname(filePath).replace('.', '').toUpperCase() || 'VIDEO';

  let duration = 0;
  let bitrate: number | null = null;
  let width: number | null = null;
  let height: number | null = null;
  let videoCodec: string | null = null;
  let audioCodec: string | null = null;
  let title = fallbackTitle;
  let artworkPath: string | null = null;

  const ffprobeExe = resolveFfprobePath(configuredFfmpegPath);
  if (ffprobeExe) {
    try {
      const raw = execFileSync(
        ffprobeExe,
        ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
        { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10000 }
      );
      const parsed = JSON.parse(raw);
      const fmt = parsed.format || {};
      const streams: any[] = Array.isArray(parsed.streams) ? parsed.streams : [];

      if (fmt.duration && !isNaN(Number(fmt.duration))) {
        duration = Number(fmt.duration);
      }
      if (fmt.bit_rate && !isNaN(Number(fmt.bit_rate))) {
        bitrate = Math.round(Number(fmt.bit_rate) / 1000);
      }
      if (fmt.tags?.title && String(fmt.tags.title).trim()) {
        title = String(fmt.tags.title).trim();
      }

      const vStream = streams.find((s) => s.codec_type === 'video');
      if (vStream) {
        width = typeof vStream.width === 'number' ? vStream.width : null;
        height = typeof vStream.height === 'number' ? vStream.height : null;
        videoCodec = vStream.codec_name ? String(vStream.codec_name).toUpperCase() : null;
      }
      const aStream = streams.find((s) => s.codec_type === 'audio');
      if (aStream) {
        audioCodec = aStream.codec_name ? String(aStream.codec_name).toUpperCase() : null;
      }
    } catch {
      // Fallback to music-metadata below
    }
  }

  if (duration === 0) {
    try {
      const parseFile = await getParseFile();
      const mmMeta = await parseFile(filePath, { duration: true });
      if (typeof mmMeta.format?.duration === 'number' && isFinite(mmMeta.format.duration)) {
        duration = mmMeta.format.duration;
      }
      if (typeof mmMeta.format?.bitrate === 'number' && isFinite(mmMeta.format.bitrate)) {
        bitrate = Math.round(mmMeta.format.bitrate / 1000);
      }
    } catch {
      // ignore
    }
  }

  // Extract a thumbnail frame using ffmpeg if available
  const ffmpegExe = resolveFfmpegPath(configuredFfmpegPath);
  if (ffmpegExe) {
    try {
      const thumbHash = crypto.createHash('sha1').update(`${filePath}:${duration}`).digest('hex');
      const thumbPath = path.join(getArtworkDir(), `vid_${thumbHash}.jpg`);
      if (!fs.existsSync(thumbPath)) {
        const seekSec = duration > 4 ? Math.min(duration * 0.2, 5).toFixed(2) : '0.5';
        execFileSync(
          ffmpegExe,
          ['-y', '-ss', seekSec, '-i', filePath, '-vframes', '1', '-vf', 'scale=480:-1', '-q:v', '4', thumbPath],
          { stdio: 'ignore', timeout: 10000 }
        );
      }
      if (fs.existsSync(thumbPath)) {
        artworkPath = thumbPath;
      }
    } catch {
      // Thumbnail extraction is optional
    }
  }

  return {
    title,
    artistName: 'Local Video',
    albumName: 'Videos',
    genreName: 'Video',
    year: null,
    trackNumber: null,
    duration,
    format: extFormat,
    bitrate,
    artworkPath,
    embeddedLyrics: null,
    width,
    height,
    videoCodec,
    audioCodec,
  };
}
