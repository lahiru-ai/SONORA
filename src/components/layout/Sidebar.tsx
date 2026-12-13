import React, { useState } from 'react';
import {
  Clock,
  Film,
  Globe,
  Heart,
  Home,
  ListMusic,
  Music,
  Plus,
  Settings,
} from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { NavPage } from '@/types/sonora';
import { cn } from '@/utils/format';

export const Sidebar: React.FC = () => {
  const { currentPage, selectedPlaylistId, playlists, navigate, refreshPlaylists, addToast } =
    useAppStore();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');

  const mainNav: Array<{ id: NavPage; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { id: 'library', label: 'Music Library', icon: <Music className="w-4 h-4" /> },
    { id: 'videos', label: 'Video Library', icon: <Film className="w-4 h-4" /> },
    { id: 'web-player', label: 'Web Player', icon: <Globe className="w-4 h-4" /> },
    { id: 'playlists', label: 'Playlists', icon: <ListMusic className="w-4 h-4" /> },
    { id: 'favorites', label: 'Favourites', icon: <Heart className="w-4 h-4" /> },
    { id: 'recent', label: 'Recently Played', icon: <Clock className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !window.sonoraAPI) return;
    const created = await window.sonoraAPI.createPlaylist(newName.trim());
    setNewName('');
    setCreating(false);
    await refreshPlaylists();
    addToast(`Created playlist "${created.name}"`, 'success');
    navigate('playlist-detail', { playlistId: created.id });
  };

  const isNavActive = (id: NavPage) => {
    if (id === 'videos' && (currentPage === 'videos' || currentPage === 'video-player')) {
      return true;
    }
    if (id === 'web-player' && currentPage === 'web-player') {
      return true;
    }
    if (id === 'playlists' && (currentPage === 'playlists' || currentPage === 'playlist-detail')) {
      return true;
    }
    if (
      id === 'library' &&
      (currentPage === 'library' ||
        currentPage === 'albums' ||
        currentPage === 'album-detail' ||
        currentPage === 'artists' ||
        currentPage === 'artist-detail' ||
        currentPage === 'search' ||
        currentPage === 'import')
    ) {
      return true;
    }
    return currentPage === id;
  };

  return (
    <aside className="w-60 bg-black flex flex-col shrink-0 border-r border-white/5 h-full overflow-hidden">
      <div className="p-3 space-y-1">
        {mainNav.map((item) => {
          const active = isNavActive(item.id);
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors',
                active
                  ? 'bg-[#242424] text-white'
                  : 'text-[#b3b3b3] hover:text-white hover:bg-white/5'
              )}
            >
              <span className={active ? 'text-[#1db954]' : ''}>{item.icon}</span>
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="mt-2 px-3 pt-3 border-t border-white/10 flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between px-3 mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#b3b3b3]/70">
            Your Playlists
          </span>
          <button
            onClick={() => setCreating((v) => !v)}
            title="Create Playlist"
            className="p-1 rounded hover:bg-white/10 text-[#b3b3b3] hover:text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {creating && (
          <form onSubmit={handleCreatePlaylist} className="px-2 mb-2">
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Playlist name..."
              className="w-full bg-[#242424] text-white text-xs px-2.5 py-1.5 rounded border border-white/15 focus:outline-none focus:border-[#1db954]"
            />
          </form>
        )}

        <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              onClick={() => navigate('playlist-detail', { playlistId: pl.id })}
              className={cn(
                'w-full text-left px-3 py-1.5 rounded-md text-xs truncate transition-colors',
                currentPage === 'playlist-detail' && selectedPlaylistId === pl.id
                  ? 'bg-[#242424] text-[#1db954] font-semibold'
                  : 'text-[#b3b3b3] hover:text-white hover:bg-white/5'
              )}
            >
              {pl.name}
            </button>
          ))}
          {playlists.length === 0 && (
            <p className="px-3 text-xs text-[#b3b3b3]/50 italic">No playlists yet</p>
          )}
        </div>
      </div>
    </aside>
  );
};
