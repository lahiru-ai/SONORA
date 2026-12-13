import { LyricLine } from '@/types/sonora';

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || !isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function getArtworkUrl(artworkPath: string | null | undefined): string | null {
  if (!artworkPath) return null;
  if (artworkPath.startsWith('http://') || artworkPath.startsWith('https://') || artworkPath.startsWith('data:')) {
    return artworkPath;
  }
  return `sonora-media://artwork?path=${encodeURIComponent(artworkPath)}`;
}

export function getAudioStreamUrl(filePath: string | null | undefined): string | null {
  if (!filePath) return null;
  return `sonora-media://local?path=${encodeURIComponent(filePath)}`;
}

export function parseLrcLyrics(content: string): LyricLine[] {
  const lines = content.split(/\r?\n/);
  const result: LyricLine[] = [];
  const timeRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const line of lines) {
    const matches = [...line.matchAll(timeRegex)];
    if (matches.length === 0) continue;
    const text = line.replace(timeRegex, '').trim();
    for (const match of matches) {
      const mins = parseInt(match[1], 10);
      const secs = parseInt(match[2], 10);
      const msPart = match[3] ? match[3].padEnd(3, '0') : '000';
      const ms = parseInt(msPart, 10);
      const time = mins * 60 + secs + ms / 1000;
      result.push({ time, text });
    }
  }

  return result.sort((a, b) => a.time - b.time);
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || !isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
}
