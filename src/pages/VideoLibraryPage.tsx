import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Clock,
  Film,
  FolderPlus,
  Heart,
  Play,
  Search,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { Track } from '@/types/sonora';
import { formatDuration, formatBytes, getArtworkUrl } from '@/utils/format';

type VideoSortKey = 'created_at' | 'title' | 'duration' | 'file_size';

export const VideoLibraryPage: React.FC = () => {
  const { tracks, recentlyPlayed, settings, isImporting, playVideo, toggleFavorite, deleteTrack, importMedia, navigate, addToast } =
    useAppStore();
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<VideoSortKey>('created_at');
  const [sortAsc, setSortAsc] = useState(false);

  const videos = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = tracks.filter((t) => {
      if (t.media_type !== 'video') return false;
      if (!q) return true;
      return t.title.toLowerCase().includes(q) || (t.format || '').toLowerCase().includes(q);
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'title') cmp = a.title.localeCompare(b.title);
      else if (sortBy === 'duration') cmp = (a.duration || 0) - (b.duration || 0);
      else if (sortBy === 'file_size') cmp = (a.file_size || 0) - (b.file_size || 0);
      else cmp = a.created_at.localeCompare(b.created_at);
      return sortAsc ? cmp : -cmp;
    });
  }, [tracks, search, sortBy, sortAsc]);

  const recentVideos = useMemo(
    () => recentlyPlayed.filter((t) => t.media_type === 'video').slice(0, 5),
    [recentlyPlayed]
  );

  const handleSort = (key: VideoSortKey) => {
    if (sortBy === key) setSortAsc(!sortAsc);
    else {
      setSortBy(key);
      setSortAsc(key === 'title');
    }
  };

  const progressFor = (video: Track) => {
    const saved = Number(settings?.videoPositions?.[String(video.id)] || 0);
    if (!saved || !video.duration) return 0;
    if (saved >= video.duration - 5) return 0;
    return Math.max(0, Math.min(1, saved / video.duration));
  };

  return (
    <div className="p-8 pb-28 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Film className="w-7 h-7 text-[#1db954]" />
            Video Library
          </h1>
          <p className="text-sm text-[#b3b3b3] mt-1">
            {videos.length} local {videos.length === 1 ? 'video' : 'videos'} ready to play
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => importMedia('files', 'video')}
            disabled={isImporting}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-sm font-semibold transition-colors disabled:opacity-50"
          >
            <Film className="w-4 h-4" />
            Import Video
          </button>
          <button
            onClick={() => importMedia('folder', 'video')}
            disabled={isImporting}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#242424] hover:bg-[#2a2a2a] text-white text-sm font-medium border border-white/10 transition-colors disabled:opacity-50"
          >
            <FolderPlus className="w-4 h-4 text-[#1db954]" />
            Import Folder
          </button>
          <button
            onClick={() => navigate('web-player')}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#242424] hover:bg-[#2a2a2a] text-white text-sm font-medium border border-white/10 transition-colors"
          >
            <Play className="w-4 h-4 text-[#1db954]" />
            Web Player
          </button>
        </div>
      </div>

      {recentVideos.length > 0 && (
        <section className="mb-8 space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#1db954]" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#b3b3b3]">
              Recently Played Videos
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {recentVideos.map((video) => {
              const thumb = getArtworkUrl(video.artwork_path);
              const progress = progressFor(video);
              return (
                <button
                  key={`recent-${video.id}`}
                  onClick={() => playVideo(video, videos)}
                  className="group text-left bg-[#181818] hover:bg-[#222] border border-white/5 rounded-lg overflow-hidden transition-colors"
                >
                  <div className="relative aspect-video bg-[#111] flex items-center justify-center">
                    {thumb ? (
                      <img src={thumb} alt={video.title} className="w-full h-full object-cover" />
                    ) : (
                      <Film className="w-8 h-8 text-white/25" />
                    )}
                    <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="w-9 h-9 rounded-full bg-[#1db954] text-black flex items-center justify-center">
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </span>
                    </span>
                    {progress > 0 && (
                      <span className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                        <span className="block h-full bg-[#1db954]" style={{ width: `${progress * 100}%` }} />
                      </span>
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs font-semibold text-white truncate">{video.title}</p>
                    <p className="text-[10px] text-[#b3b3b3] mt-0.5">
                      {progress > 0
                        ? `Resume at ${formatDuration(progress * video.duration)}`
                        : formatDuration(video.duration)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Search & Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-[#b3b3b3] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search videos by title or format..."
            className="w-full bg-[#242424] text-white text-sm pl-10 pr-4 py-2 rounded-full border border-white/10 focus:outline-none focus:border-[#1db954]"
          />
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#b3b3b3] flex items-center gap-1">
            <ArrowUpDown className="w-3.5 h-3.5" /> Sort:
          </span>
          {(
            [
              ['created_at', 'Date Added'],
              ['title', 'Title'],
              ['duration', 'Duration'],
              ['file_size', 'Size'],
            ] as Array<[VideoSortKey, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => handleSort(key)}
              className={`px-3 py-1.5 rounded-full transition-colors ${
                sortBy === key
                  ? 'bg-[#1db954] text-black font-semibold'
                  : 'bg-[#242424] text-[#b3b3b3] hover:text-white'
              }`}
            >
              {label} {sortBy === key ? (sortAsc ? '↑' : '↓') : ''}
            </button>
          ))}
        </div>
      </div>

      {videos.length === 0 ? (
        <div className="bg-[#181818] border border-white/10 rounded-xl p-12 text-center">
          <Film className="w-12 h-12 text-[#b3b3b3]/50 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-white mb-1">
            {search ? 'No matching videos found' : 'Your Video Library is empty'}
          </h2>
          <p className="text-sm text-[#b3b3b3] mb-6 max-w-md mx-auto">
            {search
              ? 'Try clearing your search filter.'
              : 'Import local MP4, WebM, MKV, or MOV videos from your PC. SONORA extracts thumbnails, duration, and technical metadata automatically.'}
          </p>
          {!search && (
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => importMedia('files', 'video')}
                disabled={isImporting}
                className="px-5 py-2.5 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-sm font-semibold transition-colors disabled:opacity-50"
              >
                Import Video
              </button>
              <button
                onClick={() => importMedia('folder', 'video')}
                disabled={isImporting}
                className="px-5 py-2.5 rounded-full bg-[#242424] hover:bg-[#2a2a2a] text-white text-sm font-medium border border-white/10 transition-colors disabled:opacity-50"
              >
                Import Folder
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {videos.map((video) => {
            const thumb = getArtworkUrl(video.artwork_path);
            const progress = progressFor(video);
            return (
              <div
                key={video.id}
                className="group bg-[#181818] hover:bg-[#222222] border border-white/5 rounded-xl overflow-hidden transition-all flex flex-col"
              >
                <div
                  onClick={() => playVideo(video, videos)}
                  className="relative aspect-video bg-[#111] cursor-pointer overflow-hidden flex items-center justify-center"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={video.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <Film className="w-12 h-12 text-[#b3b3b3]/40" />
                  )}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <div className="w-12 h-12 rounded-full bg-[#1db954] text-black flex items-center justify-center shadow-lg">
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    </div>
                  </div>
                  {progress > 0 && (
                    <span className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                      <span className="block h-full bg-[#1db954]" style={{ width: `${progress * 100}%` }} />
                    </span>
                  )}
                  {video.duration > 0 && (
                    <span className="absolute bottom-2 right-2 bg-black/80 text-white text-[11px] font-mono px-2 py-0.5 rounded">
                      {formatDuration(video.duration)}
                    </span>
                  )}
                  {video.is_missing && (
                    <span className="absolute top-2 left-2 bg-red-600/90 text-white text-[10px] font-semibold px-2 py-0.5 rounded">
                      File Missing
                    </span>
                  )}
                  {progress > 0 && !video.is_missing && (
                    <span className="absolute top-2 left-2 bg-[#1db954]/90 text-black text-[10px] font-semibold px-2 py-0.5 rounded">
                      Resume
                    </span>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3
                      onClick={() => playVideo(video, videos)}
                      className="text-sm font-semibold text-white truncate cursor-pointer hover:text-[#1db954]"
                      title={video.title}
                    >
                      {video.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-[#b3b3b3]">
                      <span className="px-1.5 py-0.5 rounded bg-white/10 text-white/90 font-medium">
                        {video.format || 'VIDEO'}
                      </span>
                      {video.file_size ? <span>{formatBytes(video.file_size)}</span> : null}
                      {video.width && video.height ? (
                        <span>
                          {video.width}×{video.height}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/5">
                    <button
                      onClick={() => playVideo(video, videos)}
                      className="text-xs font-semibold text-[#1db954] hover:underline flex items-center gap-1"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {progress > 0 ? 'Resume Video' : 'Play Video'}
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => toggleFavorite(video.id)}
                        title={video.is_favorite ? 'Remove from Favourites' : 'Add to Favourites'}
                        className={`p-1.5 rounded-full hover:bg-white/10 transition-colors ${
                          video.is_favorite ? 'text-[#1db954]' : 'text-[#b3b3b3]'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${video.is_favorite ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        onClick={async () => {
                          await deleteTrack(video.id);
                          addToast(`Removed "${video.title}" from library`, 'info');
                        }}
                        title="Remove from Library"
                        className="p-1.5 rounded-full hover:bg-white/10 text-[#b3b3b3] hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
