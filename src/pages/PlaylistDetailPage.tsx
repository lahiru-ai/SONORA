import React, { useEffect, useState } from 'react';
import { Edit2, ListMusic, Play, Save, Trash2 } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { Playlist, PlaylistTrackItem } from '@/types/sonora';
import { formatDuration, getArtworkUrl } from '@/utils/format';
import { TrackTable } from '@/components/library/TrackTable';

export const PlaylistDetailPage: React.FC = () => {
  const {
    selectedPlaylistId,
    navigate,
    playTrack,
    refreshPlaylists,
    addToast,
  } = useAppStore();

  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [tracks, setTracks] = useState<PlaylistTrackItem[]>([]);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const loadData = async () => {
    if (!selectedPlaylistId || !window.sonoraAPI) return;
    const [pl, tr] = await Promise.all([
      window.sonoraAPI.getPlaylistById(selectedPlaylistId),
      window.sonoraAPI.getPlaylistTracks(selectedPlaylistId),
    ]);
    setPlaylist(pl);
    setTracks(tr);
    if (pl) {
      setEditName(pl.name);
      setEditDesc(pl.description || '');
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedPlaylistId]);

  if (!playlist) {
    return <div className="p-6 text-sm text-[#b3b3b3]">Loading playlist...</div>;
  }

  const art = getArtworkUrl(playlist.artwork_path);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.sonoraAPI || !editName.trim()) return;
    await window.sonoraAPI.updatePlaylist(playlist.id, {
      name: editName.trim(),
      description: editDesc.trim(),
    });
    setEditing(false);
    await loadData();
    await refreshPlaylists();
    addToast('Playlist updated', 'success');
  };

  const handleDelete = async () => {
    if (!window.sonoraAPI) return;
    await window.sonoraAPI.deletePlaylist(playlist.id);
    await refreshPlaylists();
    addToast(`Deleted playlist "${playlist.name}"`, 'info');
    navigate('playlists');
  };

  const handleRemoveTrack = async (playlistTrackId: number) => {
    if (!window.sonoraAPI) return;
    await window.sonoraAPI.removeTrackFromPlaylist(playlist.id, playlistTrackId);
    await loadData();
    await refreshPlaylists();
    addToast('Removed track from playlist', 'info');
  };

  const handleMoveTrack = async (idx: number, direction: 'up' | 'down') => {
    if (!window.sonoraAPI) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= tracks.length) return;
    const reordered = [...tracks];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    setTracks(reordered);
    await window.sonoraAPI.reorderPlaylistTracks(
      playlist.id,
      reordered.map((t) => t.playlist_track_id)
    );
  };

  const handleExportM3U = async () => {
    if (!window.sonoraAPI) return;
    const ok = await window.sonoraAPI.exportM3U(playlist.id);
    if (ok) addToast('Exported playlist as M3U', 'success');
  };

  const playableFirst = tracks.find((t) => t.source_type === 'local' && !t.is_missing);

  return (
    <div className="flex flex-col">
      {/* Large Spotify-style Playlist Header */}
      <div className="p-6 bg-gradient-to-b from-[#1db954]/25 to-transparent flex flex-col md:flex-row md:items-end gap-6">
        <div className="w-44 h-44 rounded-xl bg-[#242424] shadow-2xl overflow-hidden shrink-0 flex items-center justify-center">
          {art ? (
            <img src={art} alt={playlist.name} className="w-full h-full object-cover" />
          ) : (
            <ListMusic className="w-16 h-16 text-white/25" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-widest text-white/80">
            Playlist
          </span>
          {editing ? (
            <form onSubmit={handleSaveEdit} className="space-y-2 max-w-md">
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full bg-[#242424] text-white text-xl font-bold px-3 py-1.5 rounded border border-white/15 focus:outline-none focus:border-[#1db954]"
              />
              <input
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="Description"
                className="w-full bg-[#242424] text-white text-xs px-3 py-1.5 rounded border border-white/15 focus:outline-none focus:border-[#1db954]"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="px-4 py-1 rounded-full bg-[#1db954] text-black text-xs font-bold"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-1 rounded-full bg-white/10 text-white text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <h1 className="text-4xl font-black text-white truncate">{playlist.name}</h1>
              {playlist.description && (
                <p className="text-sm text-[#b3b3b3]">{playlist.description}</p>
              )}
              <p className="text-xs text-white/80 font-medium">
                {playlist.track_count} songs • {formatDuration(playlist.total_duration)}
              </p>
            </>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2">
            {playableFirst && (
              <button
                onClick={() => playTrack(playableFirst, tracks)}
                className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-xs font-bold transition-transform hover:scale-105"
              >
                <Play className="w-4 h-4 fill-black" />
                Play
              </button>
            )}
            <button
              onClick={() => setEditing(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white"
            >
              <Edit2 className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              onClick={handleExportM3U}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white"
            >
              <Save className="w-3.5 h-3.5" />
              Export M3U
            </button>
            {!playlist.is_system && (
              <button
                onClick={handleDelete}
                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-500/15 hover:bg-red-500/25 text-xs font-medium text-red-300"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="p-6">
        <TrackTable
          tracks={tracks}
          playlistId={playlist.id}
          onRemoveFromPlaylist={handleRemoveTrack}
          onMoveTrack={handleMoveTrack}
          emptyMessage="This playlist is empty. Right-click any song in your library to add it here."
        />
      </div>
    </div>
  );
};
