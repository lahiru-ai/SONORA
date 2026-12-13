import React, { useEffect, useMemo, useState } from 'react';
import { Edit3, FileUp, Maximize2, Minimize2, Save, X } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { cn, getArtworkUrl, parseLrcLyrics } from '@/utils/format';

export const LyricsPanel: React.FC = () => {
  const {
    showLyricsPanel,
    fullScreenLyrics,
    currentTrack,
    currentLyrics,
    currentTime,
    setShowLyricsPanel,
    setFullScreenLyrics,
    saveLyricsForTrack,
    loadLyricsForTrack,
    seek,
    addToast,
  } = useAppStore();

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    setDraft(currentLyrics?.content || '');
    setEditing(false);
  }, [currentTrack?.id, currentLyrics?.content]);

  const parsedLines = useMemo(() => {
    if (!currentLyrics?.is_synced || !currentLyrics.content) return [];
    return parseLrcLyrics(currentLyrics.content);
  }, [currentLyrics]);

  const activeLineIdx = useMemo(() => {
    if (parsedLines.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < parsedLines.length; i++) {
      if (currentTime >= parsedLines[i].time) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [parsedLines, currentTime]);

  if (!showLyricsPanel) return null;

  const handleImportLrc = async () => {
    if (!currentTrack || !window.sonoraAPI) return;
    const res = await window.sonoraAPI.importLrc(currentTrack.id);
    if (res) {
      await loadLyricsForTrack(currentTrack.id);
      addToast('Imported LRC lyrics', 'success');
    }
  };

  const handleSave = async () => {
    if (!currentTrack) return;
    await saveLyricsForTrack(currentTrack.id, draft, 'manual');
    setEditing(false);
  };

  const artworkUrl = getArtworkUrl(currentTrack?.artwork_path);

  const containerClass = fullScreenLyrics
    ? 'fixed inset-0 top-9 bottom-[88px] z-40 bg-gradient-to-b from-[#1e3a28] via-[#121212] to-[#121212] flex flex-col'
    : 'w-80 bg-[#181818] border-l border-white/10 flex flex-col h-full shrink-0';

  return (
    <aside className={containerClass}>
      <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {fullScreenLyrics && artworkUrl && (
            <img src={artworkUrl} alt="" className="w-10 h-10 rounded object-cover" />
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white truncate">
              {currentTrack ? currentTrack.title : 'Lyrics'}
            </h2>
            <p className="text-xs text-[#b3b3b3] truncate">
              {currentTrack ? currentTrack.artist_name : 'No track playing'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {currentTrack && (
            <>
              <button
                onClick={handleImportLrc}
                title="Import LRC File"
                className="p-1.5 rounded hover:bg-white/10 text-[#b3b3b3] hover:text-white"
              >
                <FileUp className="w-4 h-4" />
              </button>
              <button
                onClick={() => setEditing((v) => !v)}
                title="Edit Lyrics"
                className={cn(
                  'p-1.5 rounded hover:bg-white/10 transition-colors',
                  editing ? 'text-[#1db954]' : 'text-[#b3b3b3] hover:text-white'
                )}
              >
                <Edit3 className="w-4 h-4" />
              </button>
            </>
          )}
          <button
            onClick={() => setFullScreenLyrics(!fullScreenLyrics)}
            title={fullScreenLyrics ? 'Exit Full-Screen Lyrics' : 'Full-Screen Lyrics'}
            className="p-1.5 rounded hover:bg-white/10 text-[#b3b3b3] hover:text-white"
          >
            {fullScreenLyrics ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            onClick={() => {
              setFullScreenLyrics(false);
              setShowLyricsPanel(false);
            }}
            className="p-1.5 rounded hover:bg-white/10 text-[#b3b3b3] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {!currentTrack ? (
          <p className="text-sm text-[#b3b3b3] text-center mt-12">Play a track to view or add lyrics.</p>
        ) : editing ? (
          <div className="flex flex-col h-full gap-3 max-w-2xl mx-auto">
            <p className="text-xs text-[#b3b3b3]">
              Paste plain text or synced LRC timestamps (e.g. [00:15.20]Line text):
            </p>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="flex-1 min-h-[260px] bg-[#121212] text-white text-sm p-3 rounded-lg border border-white/15 focus:outline-none focus:border-[#1db954] font-mono resize-none"
              placeholder="[00:00.00] Enter lyrics here..."
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setEditing(false)}
                className="px-4 py-1.5 rounded-full bg-white/10 text-xs font-medium text-white hover:bg-white/20"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#1db954] text-black text-xs font-bold hover:bg-[#1ed760]"
              >
                <Save className="w-3.5 h-3.5" />
                Save Lyrics
              </button>
            </div>
          </div>
        ) : parsedLines.length > 0 ? (
          <div className={cn('space-y-3', fullScreenLyrics ? 'max-w-3xl mx-auto py-8 text-center' : '')}>
            {parsedLines.map((line, i) => {
              const isActive = i === activeLineIdx;
              return (
                <p
                  key={`${line.time}-${i}`}
                  onClick={() => seek(line.time)}
                  className={cn(
                    'cursor-pointer transition-all duration-200 leading-relaxed',
                    fullScreenLyrics ? 'text-2xl font-bold' : 'text-sm font-medium',
                    isActive
                      ? 'text-white scale-[1.02]'
                      : 'text-white/40 hover:text-white/80'
                  )}
                >
                  {line.text || '♪'}
                </p>
              );
            })}
          </div>
        ) : currentLyrics?.content ? (
          <div
            className={cn(
              'whitespace-pre-wrap leading-relaxed text-white/90',
              fullScreenLyrics ? 'max-w-2xl mx-auto text-xl font-semibold text-center py-8' : 'text-sm'
            )}
          >
            {currentLyrics.content}
          </div>
        ) : (
          <div className="text-center py-12 space-y-3">
            <p className="text-sm text-[#b3b3b3]">No lyrics available for this track.</p>
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={handleImportLrc}
                className="px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white"
              >
                Import .LRC
              </button>
              <button
                onClick={() => setEditing(true)}
                className="px-4 py-1.5 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-xs font-bold text-black"
              >
                Add Manually
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
