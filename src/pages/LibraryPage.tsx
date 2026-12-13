import React, { useMemo, useState } from 'react';
import { ArrowUpDown, FileAudio, FolderPlus, Play, RefreshCw, Search } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { TrackTable } from '@/components/library/TrackTable';

export const LibraryPage: React.FC = () => {
  const { tracks, genres, isImporting, playTrack, verifyMissingFiles, importMedia, navigate } = useAppStore();
  const [filterText, setFilterText] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('all');
  const [sortBy, setSortBy] = useState<'created_at' | 'title' | 'artist' | 'album' | 'duration'>('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const visibleTracks = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const list = tracks.filter((t) => {
      if (t.media_type === 'video') return false;
      if (selectedGenre !== 'all' && t.genre_name !== selectedGenre) return false;
      if (q) {
        return (
          t.title.toLowerCase().includes(q) ||
          t.artist_name.toLowerCase().includes(q) ||
          t.album_name.toLowerCase().includes(q)
        );
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'title') cmp = a.title.localeCompare(b.title);
      else if (sortBy === 'artist') cmp = a.artist_name.localeCompare(b.artist_name);
      else if (sortBy === 'album') cmp = a.album_name.localeCompare(b.album_name);
      else if (sortBy === 'duration') cmp = a.duration - b.duration;
      else cmp = a.created_at.localeCompare(b.created_at);

      return sortOrder === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [tracks, filterText, selectedGenre, sortBy, sortOrder]);

  const playableFirst = visibleTracks.find((t) => !t.is_missing);

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Music Library</h1>
          <p className="text-xs text-[#b3b3b3] mt-0.5">{visibleTracks.length} songs</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => navigate('albums')}
            className="px-3 py-1.5 rounded-full bg-[#242424] hover:bg-[#2f2f2f] text-xs text-white transition-colors"
          >
            Albums
          </button>
          <button
            onClick={() => navigate('artists')}
            className="px-3 py-1.5 rounded-full bg-[#242424] hover:bg-[#2f2f2f] text-xs text-white transition-colors"
          >
            Artists
          </button>
          <button
            onClick={() => navigate('favorites')}
            className="px-3 py-1.5 rounded-full bg-[#242424] hover:bg-[#2f2f2f] text-xs text-white transition-colors"
          >
            Favorites
          </button>
          <button
            onClick={() => importMedia('files', 'audio')}
            disabled={isImporting}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-xs font-bold transition-colors disabled:opacity-50"
          >
            <FileAudio className="w-3.5 h-3.5" />
            Import Music
          </button>
          <button
            onClick={() => importMedia('folder', 'audio')}
            disabled={isImporting}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#242424] hover:bg-[#2f2f2f] text-white text-xs font-medium border border-white/10 transition-colors disabled:opacity-50"
          >
            <FolderPlus className="w-3.5 h-3.5 text-[#1db954]" />
            Import Folder
          </button>
          <button
            onClick={() => verifyMissingFiles()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#242424] hover:bg-[#2f2f2f] text-xs font-medium text-white transition-colors"
            title="Check for missing local files"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Verify Files
          </button>
          {playableFirst && (
            <button
              onClick={() => playTrack(playableFirst, visibleTracks)}
              className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-xs font-bold transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-black" />
              Play All
            </button>
          )}
        </div>
      </div>

      {/* Filters & Sorting */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-[#b3b3b3] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter library..."
            className="w-full bg-[#242424] text-white text-xs pl-8 pr-3 py-2 rounded-md border border-white/10 focus:outline-none focus:border-[#1db954]"
          />
        </div>

        <select
          value={selectedGenre}
          onChange={(e) => setSelectedGenre(e.target.value)}
          className="bg-[#242424] text-white text-xs px-3 py-2 rounded-md border border-white/10 focus:outline-none"
        >
          <option value="all">All Genres</option>
          {genres.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="bg-[#242424] text-white text-xs px-3 py-2 rounded-md border border-white/10 focus:outline-none"
          >
            <option value="created_at">Recently Added</option>
            <option value="title">Title</option>
            <option value="artist">Artist</option>
            <option value="album">Album</option>
            <option value="duration">Duration</option>
          </select>
          <button
            onClick={() => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
            className="p-2 rounded-md bg-[#242424] border border-white/10 text-[#b3b3b3] hover:text-white"
            title={`Sort ${sortOrder === 'asc' ? 'Ascending' : 'Descending'}`}
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <TrackTable
        tracks={visibleTracks}
        emptyMessage="No tracks in your library yet. Use Import Music or Import Folder above to add songs."
      />
    </div>
  );
};
