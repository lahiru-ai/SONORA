import { execFileSync, spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';

export interface FfmpegStatus {
  available: boolean;
  path: string | null;
  version: string | null;
}

export interface ConversionProgress {
  jobId: string;
  percent: number;
  outTimeSec: number;
  durationSec: number;
}

export interface ConversionResult {
  outputPath: string;
  format: string;
  bitrateKbps: number;
  sizeBytes: number;
}

const activeConversions = new Map<string, ChildProcess>();

export function resolveFfmpegPath(configuredPath?: string): string | null {
  if (configuredPath && configuredPath.trim() && fs.existsSync(configuredPath.trim())) {
    return configuredPath.trim();
  }

  // Check PATH via where.exe on Windows
  try {
    const out = execFileSync(process.platform === 'win32' ? 'where.exe' : 'which', ['ffmpeg'], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const first = out.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    if (first && fs.existsSync(first)) return first;
  } catch {
    // Not on PATH
  }

  // Check common WinGet Gyan.FFmpeg location
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const wingetPkgRoot = path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages');
    if (fs.existsSync(wingetPkgRoot)) {
      try {
        const dirs = fs.readdirSync(wingetPkgRoot).filter((d) => d.startsWith('Gyan.FFmpeg'));
        for (const d of dirs) {
          const pkgDir = path.join(wingetPkgRoot, d);
          const subDirs = fs.readdirSync(pkgDir);
          for (const sub of subDirs) {
            const candidate = path.join(pkgDir, sub, 'bin', 'ffmpeg.exe');
            if (fs.existsSync(candidate)) return candidate;
          }
        }
      } catch {
        // ignore
      }
    }
  }

  return null;
}

export function getFfmpegStatus(configuredPath?: string): FfmpegStatus {
  const resolved = resolveFfmpegPath(configuredPath);
  if (!resolved) {
    return { available: false, path: null, version: null };
  }
  try {
    const out = execFileSync(resolved, ['-version'], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const firstLine = out.split(/\r?\n/)[0]?.trim() || 'ffmpeg';
    return { available: true, path: resolved, version: firstLine };
  } catch {
    return { available: false, path: resolved, version: null };
  }
}

async function getInputDuration(inputPath: string): Promise<number> {
  try {
    const mm = await import('music-metadata');
    const meta = await mm.parseFile(inputPath, { duration: true });
    return typeof meta.format?.duration === 'number' && isFinite(meta.format.duration)
      ? meta.format.duration
      : 0;
  } catch {
    return 0;
  }
}

export async function convertVideoToMp4(options: {
  jobId: string;
  inputPath: string;
  outputDir: string;
  configuredFfmpegPath?: string;
  onProgress?: (progress: ConversionProgress) => void;
}): Promise<ConversionResult> {
  const ffmpegExe = resolveFfmpegPath(options.configuredFfmpegPath);
  if (!ffmpegExe) {
    throw new Error('FFmpeg executable was not found. Configure FFmpeg path in Settings or install FFmpeg.');
  }

  if (!fs.existsSync(options.inputPath)) {
    throw new Error('Input video file does not exist.');
  }

  fs.mkdirSync(options.outputDir, { recursive: true });
  const baseName = path.basename(options.inputPath, path.extname(options.inputPath));
  const safeBase = baseName.replace(/[<>:"/\\|?*]/g, '_').trim() || 'converted';
  let outputPath = path.join(options.outputDir, `${safeBase}_compatible.mp4`);

  let counter = 1;
  while (fs.existsSync(outputPath)) {
    outputPath = path.join(options.outputDir, `${safeBase}_compatible (${counter}).mp4`);
    counter++;
  }

  const durationSec = await getInputDuration(options.inputPath);
  const args = [
    '-y',
    '-i',
    options.inputPath,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '22',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    '-progress',
    'pipe:1',
    '-nostats',
    outputPath,
  ];

  await new Promise<void>((resolve, reject) => {
    const proc = spawn(ffmpegExe, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    activeConversions.set(options.jobId, proc);

    let stderrText = '';
    proc.stderr?.on('data', (chunk) => {
      stderrText += chunk.toString();
    });

    proc.stdout?.on('data', (chunk) => {
      const text = chunk.toString();
      const match = /out_time_ms=(\d+)/.exec(text);
      if (match && options.onProgress) {
        const outTimeSec = parseInt(match[1], 10) / 1_000_000;
        const percent = durationSec > 0 ? Math.min(99, Math.round((outTimeSec / durationSec) * 100)) : 50;
        options.onProgress({ jobId: options.jobId, percent, outTimeSec, durationSec });
      }
    });

    proc.on('error', (err) => {
      activeConversions.delete(options.jobId);
      reject(err);
    });

    proc.on('close', (code) => {
      activeConversions.delete(options.jobId);
      if (code === 0) {
        options.onProgress?.({ jobId: options.jobId, percent: 100, outTimeSec: durationSec, durationSec });
        resolve();
      } else {
        if (fs.existsSync(outputPath)) {
          try { fs.unlinkSync(outputPath); } catch {}
        }
        reject(new Error(`FFmpeg video conversion failed (exit code ${code}): ${stderrText.slice(-300)}`));
      }
    });
  });

  if (!fs.existsSync(outputPath) || fs.statSync(outputPath).size === 0) {
    throw new Error('FFmpeg finished but output MP4 file is missing or empty.');
  }

  return {
    outputPath,
    format: 'MP4',
    bitrateKbps: 192,
    sizeBytes: fs.statSync(outputPath).size,
  };
}

export function cancelConversion(jobId: string): boolean {
  const proc = activeConversions.get(jobId);
  if (!proc) return false;
  proc.kill('SIGTERM');
  activeConversions.delete(jobId);
  return true;
}
