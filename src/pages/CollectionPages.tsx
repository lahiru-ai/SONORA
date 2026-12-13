import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock, Disc, Heart, Mic2, Play } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { Track } from '@/types/sonora';
import { formatDuration, getArtworkUrl } from '@/utils/format';
import { TrackTable } from '@/components/library/TrackTable';

export const AlbumsPage: React.FC = () => {
  const { albums, navigate } = useAppStore();
  return (
    <div className="p-6 space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white">Albums</h1>
        <p className="text-xs text-[#b3b3b3] mt-0.5">{albums.length} albums</p>
      </div>
      {albums.length === 0 ? (
        <div className="py-16 text-center text-[#b3b3b3] text-sm">No albums in your library.</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {albums.map((al) => {
            const art = getArtworkUrl(al.artwork_path);
            return (
              <div
                key={al.id}
                onClick={() => navigate('album-detail', { albumId: al.id })}
                className="bg-[#181818] hover:bg-[#242424] p-4 rounded-xl transition-colors cursor-pointer"
              >
                <div className="aspect-square rounded-lg bg-[#2a2a2a] overflow-hidden mb-3 flex items-center justify-center shadow-lg">
                  {art ? (
                    <img src={art} alt={al.name} className="w-full h-full object-cover" />
                  ) : (
                    <Disc className="w-10 h-10 text-white/25" />
                  )}
                </div>
                <p className="text-sm font-bold text-white truncate">{al.name}</p>
                <p className="text-xs text-[#b3b3b3] truncate mt-0.5">
                  {al.artist_name} {al.year ? `• ${al.year}` : ''}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ArtistsPage: React.FC = () => {
  const { artists, navigate } = useAppStore();
  return (
    <div className="p-6 space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white">Artists</h1>
        <p className="text-xs text-[#b3b3b3] mt-0.5">{artists.length} artists</p>
      </div>
      {artists.length === 0 ? (
        <div className="py-16 text-center text-[#b3b3b3] text-sm">No artists in your library.</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {artists.map((ar) => {
            const art = getArtworkUrl(ar.artwork_path);
            return (
              <div
                key={ar.id}
                onClick={() => navigate('artist-detail', { artistId: ar.id })}
                className="bg-[#181818] hover:bg-[#242424] p-4 rounded-xl transition-colors cursor-pointer text-center"
              >
                <div className="aspect-square rounded-full bg-[#2a2a2a] overflow-hidden mb-3 mx-auto flex items-center justify-center shadow-lg">
                  {art ? (
                    <img src={art} alt={ar.name} className="w-full h-full object-cover" />
                  ) : (
                    <Mic2 className="w-10 h-10 text-white/25" />
                  )}
                </div>
                <p className="text-sm font-bold text-white truncate">{ar.name}</p>
                <p className="text-xs text-[#b3b3b3] mt-0.5">{ar.track_count} songs</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const AlbumDetailPage: React.FC = () => {
  const { selectedAlbumId, albums, navigate, playTrack } = useAppStore();
  const [tracks, setTracks] = useState<Track[]>([]);
  const album = albums.find((a) => a.id === selectedAlbumId);

  useEffect(() => {
    if (selectedAlbumId && window.sonoraAPI) {
      window.sonoraAPI.getAlbumTracks(selectedAlbumId).then(setTracks);
    }
  }, [selectedAlbumId]);

  const art = getArtworkUrl(album?.artwork_path);
  const playable = tracks.find((t) => t.source_type === 'local' && !t.is_missing);

  return (
    <div className="p-6 space-y-6">
      <button
        onClick={() => navigate('albums')}
        className="flex items-center gap-1.5 text-xs text-[#b3b3b3] hover:text-white"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Albums
      </button>

      <div className="flex items-end gap-6">
        <div className="w-40 h-40 rounded-xl bg-[#242424] overflow-hidden shrink-0 flex items-center justify-center shadow-2xl">
          {art ? <img src={art} alt={album?.name} className="w-full h-full object-cover" /> : <Disc className="w-12 h-12 text-white/25" />}
        </div>
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-widest text-white/70">Album</span>
          <h1 className="text-3xl font-black text-white">{album?.name || 'Album'}</h1>
          <p className="text-xs text-[#b3b3b3]">
            {album?.artist_name} • {tracks.length} songs • {formatDuration(album?.total_duration)}
          </p>
          {playable && (
            <button
              onClick={() => playTrack(playable, tracks)}
              className="flex items-center gap-2 px-6 py-2 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-xs font-bold mt-2"
            >
              <Play className="w-4 h-4 fill-black" />
              Play Album
            </button>
          )}
        </div>
      </div>

      <TrackTable tracks={tracks} />
    </div>
  );
};

export const ArtistDetailPage: React.FC = () => {
  const { selectedArtistId, artists, navigate, playTrack } = useAppStore();
  const [tracks, setTracks] = useState<Track[]>([]);
  const artist = artists.find((a) => a.id === selectedArtistId);

  useEffect(() => {
    if (selectedArtistId && window.sonoraAPI) {
      window.sonoraAPI.getArtistTracks(selectedArtistId).then(setTracks);
    }
  }, [selectedArtistId]);

  const art = getArtworkUrl(artist?.artwork_path);
  const playable = tracks.find((t) => t.source_type === 'local' && !t.is_missing);

  return (
    <div className="p-6 space-y-6">
      <button
        onClick={() => navigate('artists')}
        className="flex items-center gap-1.5 text-xs text-[#b3b3b3] hover:text-white"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Artists
      </button>

      <div className="flex items-end gap-6">
        <div className="w-40 h-40 rounded-full bg-[#242424] overflow-hidden shrink-0 flex items-center justify-center shadow-2xl">
          {art ? <img src={art} alt={artist?.name} className="w-full h-full object-cover" /> : <Mic2 className="w-12 h-12 text-white/25" />}
        </div>
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-widest text-white/70">Artist</span>
          <h1 className="text-3xl font-black text-white">{artist?.name || 'Artist'}</h1>
          <p className="text-xs text-[#b3b3b3]">{tracks.length} songs</p>
          {playable && (
            <button
              onClick={() => playTrack(playable, tracks)}
              className="flex items-center gap-2 px-6 py-2 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-xs font-bold mt-2"
            >
              <Play className="w-4 h-4 fill-black" />
              Play All
            </button>
          )}
        </div>
      </div>

      <TrackTable tracks={tracks} />
    </div>
  );
};

export const FavoritesPage: React.FC = () => {
  const { favorites, playTrack } = useAppStore();
  const playable = favorites.find((t) => t.source_type === 'local' && !t.is_missing);
  return (
    <div className="flex flex-col">
      <div className="p-6 bg-gradient-to-b from-indigo-600/30 to-transparent flex items-end gap-6">
        <div className="w-40 h-40 rounded-xl bg-gradient-to-br from-indigo-600 to-emerald-500 flex items-center justify-center shadow-2xl shrink-0">
          <Heart className="w-16 h-16 text-white fill-white" />
        </div>
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-widest text-white/80">Playlist</span>
          <h1 className="text-4xl font-black text-white">Favorites</h1>
          <p className="text-xs text-white/80">{favorites.length} liked songs</p>
          {playable && (
            <button
              onClick={() => playTrack(playable, favorites)}
              className="flex items-center gap-2 px-6 py-2 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-xs font-bold mt-2"
            >
              <Play className="w-4 h-4 fill-black" />
              Play Favorites
            </button>
          )}
        </div>
      </div>
      <div className="p-6">
        <TrackTable tracks={favorites} emptyMessage="No favorite songs yet. Click the heart icon on any track." />
      </div>
    </div>
  );
};

export const RecentPage: React.FC = () => {
  const { recentlyPlayed, playTrack } = useAppStore();
  const playable = recentlyPlayed.find((t) => t.source_type === 'local' && !t.is_missing);
  return (
    <div className="flex flex-col">
      <div className="p-6 bg-gradient-to-b from-emerald-700/30 to-transparent flex items-end gap-6">
        <div className="w-40 h-40 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-800 flex items-center justify-center shadow-2xl shrink-0">
          <Clock className="w-16 h-16 text-white" />
        </div>
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-widest text-white/80">History</span>
          <h1 className="text-4xl font-black text-white">Recently Played</h1>
          <p className="text-xs text-white/80">{recentlyPlayed.length} tracks</p>
          {playable && (
            <button
              onClick={() => playTrack(playable, recentlyPlayed)}
              className="flex items-center gap-2 px-6 py-2 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-xs font-bold mt-2"
            >
              <Play className="w-4 h-4 fill-black" />
              Play Recent
            </button>
          )}
        </div>
      </div>
      <div className="p-6">
        <TrackTable tracks={recentlyPlayed} emptyMessage="No playback history yet." />
      </div>
    </div>
  );
};
