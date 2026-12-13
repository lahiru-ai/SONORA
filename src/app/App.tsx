import React, { useEffect } from 'react';
import { useAppStore } from '@/stores/useAppStore';
import { TitleBar } from '@/components/layout/TitleBar';
import { Sidebar } from '@/components/layout/Sidebar';
import { ToastContainer } from '@/components/layout/ToastContainer';
import { PlayerBar } from '@/components/player/PlayerBar';
import { MiniPlayer } from '@/components/player/MiniPlayer';
import { QueueDrawer } from '@/components/player/QueueDrawer';
import { EqualizerModal } from '@/components/player/EqualizerModal';
import { LyricsPanel } from '@/components/player/LyricsPanel';
import { HomePage } from '@/pages/HomePage';
import { SearchPage } from '@/pages/SearchPage';
import { LibraryPage } from '@/pages/LibraryPage';
import { PlaylistsPage } from '@/pages/PlaylistsPage';
import { PlaylistDetailPage } from '@/pages/PlaylistDetailPage';
import {
  AlbumDetailPage,
  AlbumsPage,
  ArtistDetailPage,
  ArtistsPage,
  FavoritesPage,
  RecentPage,
} from '@/pages/CollectionPages';
import { ImportPage } from '@/pages/ImportPage';
import { VideoLibraryPage } from '@/pages/VideoLibraryPage';
import { VideoPlayerPage } from '@/pages/VideoPlayerPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { WebPlayerPage } from '@/pages/WebPlayerPage';

export const App: React.FC = () => {
  const {
    currentPage,
    isMiniPlayer,
    initApp,
    togglePlayPause,
    stopPlayback,
    playNext,
    playPrevious,
    seek,
    currentTime,
    volume,
    setVolume,
    toggleMute,
    navigate,
  } = useAppStore();

  useEffect(() => {
    initApp();
  }, [initApp]);

  // Listen for media commands from System Tray & Global Shortcuts
  useEffect(() => {
    if (!window.sonoraAPI) return;
    const unsub = window.sonoraAPI.onMediaCommand((cmd) => {
      if (cmd === 'toggle-play') togglePlayPause();
      else if (cmd === 'next') playNext();
      else if (cmd === 'previous') playPrevious();
      else if (cmd === 'stop') {
        stopPlayback();
      }
    });
    return unsub;
  }, [togglePlayPause, stopPlayback, playNext, playPrevious]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        navigate('search');
        return;
      }

      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.ctrlKey && e.code === 'ArrowRight') {
        e.preventDefault();
        playNext();
      } else if (e.ctrlKey && e.code === 'ArrowLeft') {
        e.preventDefault();
        playPrevious();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        seek(currentTime + 5);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seek(Math.max(0, currentTime - 5));
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        setVolume(Math.min(1, volume + 0.05));
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setVolume(Math.max(0, volume - 0.05));
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleMute();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlayPause, playNext, playPrevious, seek, currentTime, volume, setVolume, toggleMute, navigate]);

  const renderPage = () => {
    switch (currentPage) {
      case 'home':
        return <HomePage />;
      case 'search':
        return <SearchPage />;
      case 'library':
        return <LibraryPage />;
      case 'playlists':
        return <PlaylistsPage />;
      case 'playlist-detail':
        return <PlaylistDetailPage />;
      case 'albums':
        return <AlbumsPage />;
      case 'album-detail':
        return <AlbumDetailPage />;
      case 'artists':
        return <ArtistsPage />;
      case 'artist-detail':
        return <ArtistDetailPage />;
      case 'favorites':
        return <FavoritesPage />;
      case 'recent':
        return <RecentPage />;
      case 'videos':
        return <VideoLibraryPage />;
      case 'video-player':
        return <VideoPlayerPage />;
      case 'web-player':
        return <WebPlayerPage />;
      case 'import':
        return <ImportPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <HomePage />;
    }
  };

  if (isMiniPlayer) {
    return (
      <div className="h-screen w-screen flex flex-col bg-[#121212] overflow-hidden">
        <TitleBar />
        <MiniPlayer />
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[#121212] text-white overflow-hidden">
      <TitleBar />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar />

        <main className="flex-1 bg-gradient-to-b from-[#1a1a1a] to-[#121212] overflow-y-auto min-w-0">
          {renderPage()}
        </main>

        <QueueDrawer />
        <LyricsPanel />
      </div>

      <PlayerBar />
      <EqualizerModal />
      <ToastContainer />
    </div>
  );
};

export default App;
