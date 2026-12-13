import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Heart,
  ListPlus,
  MoreHorizontal,
  Music,
  Pause,
  Play,
  PlusCircle,
  Trash2,
} from 'lucide-react';
import { PlaylistTrackItem, Track } from '@/types/sonora';
import { useAppStore } from '@/stores/useAppStore';
import { cn, formatDuration, getArtworkUrl } from '@/utils/format';

interface TrackTableProps {
  tracks: Array<Track | PlaylistTrackItem>;
  playlistId?: number;
  onRemoveFromPlaylist?: (playlistTrackId: number) => void;
  onMoveTrack?: (index: number, direction: 'up' | 'down') => void;
  emptyMessage?: string;
}

export const TrackTable: React.FC<TrackTableProps> = ({
  tracks,
  playlistId,
  onRemoveFromPlaylist,
  onMoveTrack,
  emptyMessage = 'No tracks found.',
}) => {
  const {
    currentTrack,
    isPlaying,
    playlists,
    playTrack,
    togglePlayPause,
    toggleFavorite,
    addToQueue,
    deleteTrack,
    addToast,
    refreshPlaylists,
  } = useAppStore();

  const [menuTrackId, setMenuTrackId] = useState<number | null>(null);
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [playlistSubmenu, setPlaylistSubmenu] = useState(false);

  const openContextMenu = (e: React.MouseEvent, trackId: number) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuTrackId(trackId);
    setMenuPos({ x: Math.min(e.clientX, window.innerWidth - 230), y: Math.min(e.clientY, window.innerHeight - 280) });
    setPlaylistSubmenu(false);
  };

  const closeMenu = () => {
    setMenuTrackId(null);
    setMenuPos(null);
    setPlaylistSubmenu(false);
  };

  const activeMenuTrack = tracks.find((t) => t.id === menuTrackId);

  const handleAddToPlaylist = async (targetPlaylistId: number, trackId: number) => {
    if (!window.sonoraAPI) return;
    await window.sonoraAPI.addTrackToPlaylist(targetPlaylistId, trackId);
    await refreshPlaylists();
    addToast('Added to playlist', 'success');
    closeMenu();
  };

  if (tracks.length === 0) {
    return (
      <div className="py-16 text-center text-[#b3b3b3] text-sm">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="w-full" onClick={closeMenu}>
      <div className="grid grid-cols-[40px_1fr_1fr_100px_90px] gap-4 px-4 py-2 text-xs font-medium uppercase tracking-wider text-[#b3b3b3] border-b border-white/10">
        <span className="text-center">#</span>
        <span>Title</span>
        <span className="hidden md:block">Album</span>
        <span className="text-right">Duration</span>
        <span className="text-right">Actions</span>
      </div>

      <div className="divide-y divide-white/[0.03]">
        {tracks.map((track, idx) => {
          const isCurrent = currentTrack?.id === track.id;
          const art = getArtworkUrl(track.artwork_path);
          const ptId = 'playlist_track_id' in track ? track.playlist_track_id : undefined;

          return (
            <div
              key={ptId ? `pt-${ptId}` : `t-${track.id}`}
              onDoubleClick={() => playTrack(track, tracks)}
              onContextMenu={(e) => openContextMenu(e, track.id)}
              className={cn(
                'group grid grid-cols-[40px_1fr_1fr_100px_90px] gap-4 items-center px-4 py-2.5 rounded-md transition-colors',
                isCurrent ? 'bg-white/10' : 'hover:bg-white/[0.06]',
                track.is_missing && 'opacity-50'
              )}
            >
              {/* Index / Play button */}
              <div className="flex items-center justify-center">
                <span className={cn('text-xs tabular-nums group-hover:hidden', isCurrent ? 'text-[#1db954] font-bold' : 'text-[#b3b3b3]')}>
                  {idx + 1}
                </span>
                <button
                  onClick={() => (isCurrent ? togglePlayPause() : playTrack(track, tracks))}
                  className="hidden group-hover:flex items-center justify-center text-white hover:text-[#1db954]"
                >
                  {isCurrent && isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                </button>
              </div>

              {/* Artwork + Title + Artist */}
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded bg-[#242424] overflow-hidden shrink-0 flex items-center justify-center">
                  {art ? (
                    <img src={art} alt={track.title} className="w-full h-full object-cover" />
                  ) : (
                    <Music className="w-4 h-4 text-white/30" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className={cn('text-sm font-medium truncate', isCurrent ? 'text-[#1db954]' : 'text-white')}>
                      {track.title}
                    </p>
                    {track.is_missing && (
                      <span title="Missing audio file" className="shrink-0 text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#b3b3b3] truncate">{track.artist_name}</p>
                </div>
              </div>

              {/* Album */}
              <div className="hidden md:block text-xs text-[#b3b3b3] truncate">
                {track.album_name}
              </div>

              {/* Duration */}
              <div className="text-right text-xs text-[#b3b3b3] tabular-nums">
                {formatDuration(track.duration)}
              </div>

              {/* Row Actions */}
              <div className="flex items-center justify-end gap-1">
                {onMoveTrack && (
                  <div className="hidden group-hover:flex items-center">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveTrack(idx, 'up');
                      }}
                      disabled={idx === 0}
                      className="p-1 text-[#b3b3b3] hover:text-white disabled:opacity-30"
                      title="Move Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveTrack(idx, 'down');
                      }}
                      disabled={idx === tracks.length - 1}
                      className="p-1 text-[#b3b3b3] hover:text-white disabled:opacity-30"
                      title="Move Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFavorite(track.id);
                  }}
                  className={cn(
                    'p-1.5 rounded-full transition-colors',
                    track.is_favorite ? 'text-[#1db954]' : 'text-[#b3b3b3] opacity-0 group-hover:opacity-100 hover:text-white'
                  )}
                  title="Favorite"
                >
                  <Heart className={cn('w-4 h-4', track.is_favorite && 'fill-[#1db954]')} />
                </button>

                <button
                  onClick={(e) => openContextMenu(e, track.id)}
                  className="p-1.5 rounded-full text-[#b3b3b3] opacity-0 group-hover:opacity-100 hover:text-white"
                  title="More options"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Context Menu */}
      {activeMenuTrack && menuPos && (
        <div
          style={{ top: menuPos.y, left: menuPos.x }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-52 bg-[#242424] border border-white/10 rounded-lg shadow-2xl py-1.5 text-xs text-white"
        >
          <button
            onClick={() => {
              playTrack(activeMenuTrack, tracks);
              closeMenu();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-white/10 text-left"
          >
            <Play className="w-3.5 h-3.5" />
            Play Now
          </button>

          <button
            onClick={() => {
              addToQueue(activeMenuTrack);
              closeMenu();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-white/10 text-left"
          >
            <ListPlus className="w-3.5 h-3.5" />
            Add to Queue
          </button>

          <button
            onClick={() => {
              toggleFavorite(activeMenuTrack.id);
              closeMenu();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-white/10 text-left"
          >
            <Heart className="w-3.5 h-3.5" />
            {activeMenuTrack.is_favorite ? 'Remove from Favorites' : 'Add to Favorites'}
          </button>

          <div className="relative">
            <button
              onClick={() => setPlaylistSubmenu((v) => !v)}
              className="w-full flex items-center justify-between px-3 py-2 hover:bg-white/10 text-left"
            >
              <span className="flex items-center gap-2.5">
                <PlusCircle className="w-3.5 h-3.5" />
                Add to Playlist
              </span>
              <span>›</span>
            </button>

            {playlistSubmenu && (
              <div className="ml-2 mt-1 border-t border-white/10 pt-1 max-h-40 overflow-y-auto">
                {playlists.length === 0 ? (
                  <p className="px-3 py-1.5 text-[#b3b3b3]">No playlists</p>
                ) : (
                  playlists.map((pl) => (
                    <button
                      key={pl.id}
                      onClick={() => handleAddToPlaylist(pl.id, activeMenuTrack.id)}
                      className="w-full text-left px-3 py-1.5 hover:bg-white/10 truncate text-[#b3b3b3] hover:text-white"
                    >
                      {pl.name}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {playlistId && onRemoveFromPlaylist && 'playlist_track_id' in activeMenuTrack && (
            <button
              onClick={() => {
                onRemoveFromPlaylist((activeMenuTrack as PlaylistTrackItem).playlist_track_id);
                closeMenu();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-white/10 text-left text-amber-300 border-t border-white/10 mt-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove from Playlist
            </button>
          )}

          <button
            onClick={() => {
              deleteTrack(activeMenuTrack.id);
              closeMenu();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-white/10 text-left text-red-400 border-t border-white/10 mt-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove from Library
          </button>
        </div>
      )}
    </div>
  );
};
