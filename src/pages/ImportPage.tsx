import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileAudio,
  Film,
  FolderOpen,
  RefreshCw,
  Trash2,
  UploadCloud,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { ImportHistoryItem, ImportResult } from '@/types/sonora';
import { formatBytes } from '@/utils/format';

export const ImportPage: React.FC = () => {
  const { settings, refreshLibrary, updateSettings, addToast } = useAppStore();
  const [importing, setImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState<{
    current: number;
    total: number;
    filePath: string;
  } | null>(null);
  const [lastResult, setLastResult] = useState<ImportResult | null>(null);
  const [importHistory, setImportHistory] = useState<ImportHistoryItem[]>([]);

  const loadHistory = async () => {
    if (!window.sonoraAPI) return;
    const hist = await window.sonoraAPI.getImportHistory(20);
    setImportHistory(hist);
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    if (!window.sonoraAPI) return;
    const unsub = window.sonoraAPI.onImportProgress((data) => {
      setProgress(data);
    });
    return unsub;
  }, []);

  const handleImportFiles = async () => {
    if (!window.sonoraAPI || importing) return;
    setImporting(true);
    setProgress(null);
    try {
      const res = await window.sonoraAPI.selectAndImportFiles();
      if (res) {
        setLastResult(res);
        await refreshLibrary();
        await loadHistory();
        addToast(`Imported ${res.imported} media item(s)`, 'success');
      }
    } finally {
      setImporting(false);
      setProgress(null);
    }
  };

  const handleImportFolder = async () => {
    if (!window.sonoraAPI || importing) return;
    setImporting(true);
    setProgress(null);
    try {
      const res = await window.sonoraAPI.selectAndImportFolder();
      if (res) {
        setLastResult(res);
        const updatedSettings = await window.sonoraAPI.getSettings();
        await updateSettings({ watchedFolders: updatedSettings.watchedFolders });
        await refreshLibrary();
        await loadHistory();
        addToast(`Imported ${res.imported} media item(s) from folder`, 'success');
      }
    } finally {
      setImporting(false);
      setProgress(null);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (!window.sonoraAPI || importing) return;

    const files = Array.from(e.dataTransfer.files || []);
    const paths = files
      .map((f) => {
        try {
          return window.sonoraAPI?.getPathForFile(f) || '';
        } catch {
          return (f as any).path || '';
        }
      })
      .filter(Boolean);

    if (paths.length === 0) {
      addToast('No valid local file or folder paths found in drop.', 'error');
      return;
    }

    setImporting(true);
    setProgress(null);
    try {
      const res = await window.sonoraAPI.importPaths(paths);
      setLastResult(res);
      await refreshLibrary();
      await loadHistory();
      addToast(
        `Imported ${res.imported} item(s)${
          res.skippedDuplicates ? `, ${res.skippedDuplicates} duplicate(s) skipped` : ''
        }`,
        res.imported > 0 ? 'success' : 'info'
      );
    } catch (err: any) {
      addToast(err?.message || 'Drag & drop import failed.', 'error');
    } finally {
      setImporting(false);
      setProgress(null);
    }
  };

  const handleRescanFolder = async (folder: string) => {
    if (!window.sonoraAPI || importing) return;
    setImporting(true);
    setProgress(null);
    try {
      const res = await window.sonoraAPI.scanFolder(folder);
      setLastResult(res);
      await refreshLibrary();
      await loadHistory();
      addToast(`Scanned folder: ${res.imported} new media item(s)`, 'success');
    } finally {
      setImporting(false);
      setProgress(null);
    }
  };

  const handleRemoveWatched = async (folder: string) => {
    const current = settings?.watchedFolders || [];
    await updateSettings({ watchedFolders: current.filter((f) => f !== folder) });
  };

  const watchedFolders = settings?.watchedFolders || [];

  return (
    <div className="p-8 pb-28 space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold text-white">Local Import</h1>
        <p className="text-sm text-[#b3b3b3] mt-1">
          Import local music (MP3, WAV, FLAC, AAC, M4A, OGG, OPUS) and videos (MP4, WebM, MKV, MOV). Original files remain in their current locations.
        </p>
      </div>

      {/* Drag and Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          isDragging
            ? 'border-[#1db954] bg-[#1db954]/10'
            : 'border-white/15 bg-[#181818] hover:border-white/25'
        }`}
      >
        <UploadCloud
          className={`w-10 h-10 mx-auto mb-3 ${isDragging ? 'text-[#1db954]' : 'text-[#b3b3b3]'}`}
        />
        <p className="text-base font-semibold text-white">
          Drag & drop audio or video files and folders here
        </p>
        <p className="text-xs text-[#b3b3b3] mt-1">
          Automatic metadata, artwork & video thumbnail extraction with duplicate detection
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          onClick={handleImportFiles}
          disabled={importing}
          className="flex flex-col items-start gap-3 p-6 rounded-xl bg-[#181818] hover:bg-[#242424] border border-white/10 transition-colors text-left disabled:opacity-50"
        >
          <div className="w-12 h-12 rounded-lg bg-[#1db954]/20 text-[#1db954] flex items-center justify-center gap-1">
            <FileAudio className="w-5 h-5" />
            <Film className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Import Media Files</h3>
            <p className="text-xs text-[#b3b3b3] mt-1">
              Select one or multiple audio and video files to extract metadata, artwork, and add to your library.
            </p>
          </div>
        </button>

        <button
          onClick={handleImportFolder}
          disabled={importing}
          className="flex flex-col items-start gap-3 p-6 rounded-xl bg-[#181818] hover:bg-[#242424] border border-white/10 transition-colors text-left disabled:opacity-50"
        >
          <div className="w-12 h-12 rounded-lg bg-[#1db954]/20 text-[#1db954] flex items-center justify-center">
            <FolderOpen className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Import Entire Folder</h3>
            <p className="text-xs text-[#b3b3b3] mt-1">
              Recursively scan a directory for supported audio and video formats and skip duplicates automatically.
            </p>
          </div>
        </button>
      </div>

      {importing && progress && (
        <div className="bg-[#181818] border border-white/10 rounded-xl p-4 space-y-2">
          <div className="flex justify-between text-xs">
            <span className="text-white font-medium">
              Importing {progress.current} of {progress.total}...
            </span>
            <span className="text-[#1db954] font-semibold">
              {Math.round((progress.current / Math.max(1, progress.total)) * 100)}%
            </span>
          </div>
          <div className="w-full h-2 bg-[#242424] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1db954] transition-all"
              style={{ width: `${(progress.current / Math.max(1, progress.total)) * 100}%` }}
            />
          </div>
          <p className="text-[11px] text-[#b3b3b3] truncate">{progress.filePath}</p>
        </div>
      )}

      {lastResult && (
        <div className="bg-[#181818] border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <CheckCircle2 className="w-4 h-4 text-[#1db954]" />
            Import Summary
          </div>
          <div className="grid grid-cols-3 gap-3 text-xs pt-1">
            <div className="bg-[#242424] p-3 rounded-lg">
              <p className="text-[#b3b3b3]">Imported</p>
              <p className="text-lg font-bold text-[#1db954]">{lastResult.imported}</p>
            </div>
            <div className="bg-[#242424] p-3 rounded-lg">
              <p className="text-[#b3b3b3]">Duplicates Skipped</p>
              <p className="text-lg font-bold text-white">{lastResult.skippedDuplicates}</p>
            </div>
            <div className="bg-[#242424] p-3 rounded-lg">
              <p className="text-[#b3b3b3]">Failed</p>
              <p className="text-lg font-bold text-red-400">{lastResult.failed}</p>
            </div>
          </div>

          {lastResult.errors.length > 0 && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 space-y-1">
              <p className="text-xs font-semibold text-red-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" /> Failed Files
              </p>
              {lastResult.errors.map((err, i) => (
                <p key={i} className="text-xs text-red-200/80 truncate">
                  {err.file}: {err.reason}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Watched Folders */}
      {watchedFolders.length > 0 && (
        <div className="bg-[#181818] border border-white/10 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-semibold text-white">Imported Folders</h3>
          <div className="space-y-2">
            {watchedFolders.map((folder) => (
              <div
                key={folder}
                className="flex items-center justify-between gap-3 bg-[#242424] px-3 py-2 rounded-lg text-xs"
              >
                <span className="text-white truncate">{folder}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleRescanFolder(folder)}
                    disabled={importing}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white"
                  >
                    <RefreshCw className="w-3 h-3" /> Rescan
                  </button>
                  <button
                    onClick={() => handleRemoveWatched(folder)}
                    className="p-1 text-[#b3b3b3] hover:text-red-400"
                    title="Remove from list"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Import History */}
      {importHistory.length > 0 && (
        <div className="bg-[#181818] border border-white/10 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#1db954]" /> Recent Import History
          </h3>
          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
            {importHistory.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 bg-[#121212] px-3 py-2 rounded-lg text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-white truncate">{item.file_name}</p>
                  <p className="text-[11px] text-[#b3b3b3]">
                    {item.media_type.toUpperCase()} • {formatBytes(item.file_size)}
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                    item.status === 'imported'
                      ? 'bg-[#1db954]/15 text-[#1db954]'
                      : item.status === 'duplicate'
                      ? 'bg-white/10 text-[#b3b3b3]'
                      : 'bg-red-500/15 text-red-300'
                  }`}
                >
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
