import React, { useState } from 'react';
import { FileUp, ListMusic, Plus } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { formatDuration, getArtworkUrl } from '@/utils/format';

export const PlaylistsPage: React.FC = () => {
  const { playlists, navigate, refreshPlaylists, refreshLibrary, addToast } = useAppStore();
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !window.sonoraAPI) return;
    const created = await window.sonoraAPI.createPlaylist(name.trim(), description.trim());
    setName('');
    setDescription('');
    setShowCreate(false);
    await refreshPlaylists();
    addToast(`Created playlist "${created.name}"`, 'success');
    navigate('playlist-detail', { playlistId: created.id });
  };

  const handleImportM3U = async () => {
    if (!window.sonoraAPI) return;
    const res = await window.sonoraAPI.importM3U();
    if (res) {
      await refreshLibrary();
      await refreshPlaylists();
      addToast(
        `Imported "${res.playlist.name}" (${res.importedTracks} tracks, ${res.skippedFiles} skipped)`,
        'success'
      );
      navigate('playlist-detail', { playlistId: res.playlist.id });
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Playlists</h1>
          <p className="text-xs text-[#b3b3b3] mt-0.5">{playlists.length} playlists</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleImportM3U}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#242424] hover:bg-[#2f2f2f] text-xs font-medium text-white transition-colors"
          >
            <FileUp className="w-3.5 h-3.5" />
            Import M3U
          </button>
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-xs font-bold transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Playlist
          </button>
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="bg-[#181818] border border-white/10 rounded-xl p-4 space-y-3 max-w-md"
        >
          <h3 className="text-sm font-semibold text-white">Create Playlist</h3>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Playlist name"
            className="w-full bg-[#242424] text-white text-sm px-3 py-2 rounded-md border border-white/10 focus:outline-none focus:border-[#1db954]"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            className="w-full bg-[#242424] text-white text-sm px-3 py-2 rounded-md border border-white/10 focus:outline-none focus:border-[#1db954]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-1.5 rounded-full bg-white/10 text-xs text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-full bg-[#1db954] text-black text-xs font-bold"
            >
              Create
            </button>
          </div>
        </form>
      )}

      {playlists.length === 0 ? (
        <div className="py-16 text-center text-[#b3b3b3] text-sm">
          No playlists yet. Click "New Playlist" or "Import M3U" to get started.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {playlists.map((pl) => {
            const art = getArtworkUrl(pl.artwork_path);
            return (
              <div
                key={pl.id}
                onClick={() => navigate('playlist-detail', { playlistId: pl.id })}
                className="group bg-[#181818] hover:bg-[#242424] p-4 rounded-xl transition-colors cursor-pointer"
              >
                <div className="aspect-square rounded-lg bg-[#2a2a2a] overflow-hidden mb-3 flex items-center justify-center shadow-lg">
                  {art ? (
                    <img src={art} alt={pl.name} className="w-full h-full object-cover" />
                  ) : (
                    <ListMusic className="w-10 h-10 text-white/25" />
                  )}
                </div>
                <p className="text-sm font-bold text-white truncate">{pl.name}</p>
                <p className="text-xs text-[#b3b3b3] truncate mt-0.5">
                  {pl.track_count} tracks • {formatDuration(pl.total_duration)}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
