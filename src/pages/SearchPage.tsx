import React, { useMemo } from 'react';
import { Search as SearchIcon, X } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { TrackTable } from '@/components/library/TrackTable';

export const SearchPage: React.FC = () => {
  const { tracks, albums, artists, searchQuery, setSearchQuery, navigate } = useAppStore();

  const q = searchQuery.trim().toLowerCase();

  const filteredTracks = useMemo(() => {
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist_name.toLowerCase().includes(q) ||
        t.album_name.toLowerCase().includes(q) ||
        t.genre_name.toLowerCase().includes(q)
    );
  }, [tracks, q]);

  const filteredArtists = useMemo(() => {
    if (!q) return [];
    return artists.filter((a) => a.name.toLowerCase().includes(q)).slice(0, 6);
  }, [artists, q]);

  const filteredAlbums = useMemo(() => {
    if (!q) return [];
    return albums.filter(
      (al) => al.name.toLowerCase().includes(q) || al.artist_name.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [albums, q]);

  return (
    <div className="p-6 space-y-6">
      <div className="max-w-xl relative">
        <SearchIcon className="w-4 h-4 text-[#b3b3b3] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          autoFocus
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search songs, artists, albums, or genres..."
          className="w-full bg-[#242424] text-white text-sm pl-10 pr-9 py-2.5 rounded-full border border-white/10 focus:outline-none focus:border-[#1db954]"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#b3b3b3] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {q && (filteredArtists.length > 0 || filteredAlbums.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredArtists.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">Artists</h2>
              <div className="flex flex-wrap gap-2">
                {filteredArtists.map((ar) => (
                  <button
                    key={ar.id}
                    onClick={() => navigate('artist-detail', { artistId: ar.id })}
                    className="px-3.5 py-2 rounded-lg bg-[#181818] hover:bg-[#242424] text-xs font-semibold text-white transition-colors"
                  >
                    {ar.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredAlbums.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">Albums</h2>
              <div className="flex flex-wrap gap-2">
                {filteredAlbums.map((al) => (
                  <button
                    key={al.id}
                    onClick={() => navigate('album-detail', { albumId: al.id })}
                    className="px-3.5 py-2 rounded-lg bg-[#181818] hover:bg-[#242424] text-xs font-semibold text-white transition-colors"
                  >
                    {al.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="space-y-2">
        <h2 className="text-base font-bold text-white">
          {q ? `Matching Songs (${filteredTracks.length})` : `All Songs (${tracks.length})`}
        </h2>
        <TrackTable tracks={filteredTracks} emptyMessage="No matching songs found." />
      </div>
    </div>
  );
};
