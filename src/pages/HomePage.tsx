import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Film,
  FolderPlus,
  Globe,
  Heart,
  History,
  ListMusic,
  Music,
  Play,
} from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { ImportHistoryItem, Track } from '@/types/sonora';
import { formatDuration, getArtworkUrl } from '@/utils/format';

export const HomePage: React.FC = () => {
  const {
    tracks,
    favorites,
    recentlyPlayed,
    recentlyAdded,
    playlists,
    settings,
    playTrack,
    playVideo,
    navigate,
    updateSettings,
  } = useAppStore();
  const [importHistory, setImportHistory] = useState<ImportHistoryItem[]>([]);

  useEffect(() => {
    if (!window.sonoraAPI) return;
    window.sonoraAPI.getImportHistory(6).then(setImportHistory);
  }, []);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const audioTracks = useMemo(() => tracks.filter((t) => t.media_type !== 'video'), [tracks]);
  const videos = useMemo(() => tracks.filter((t) => t.media_type === 'video'), [tracks]);
  const recentMusic = useMemo(
    () => recentlyPlayed.filter((t) => t.media_type !== 'video').slice(0, 6),
    [recentlyPlayed]
  );
  const recentVideos = useMemo(
    () => recentlyPlayed.filter((t) => t.media_type === 'video').slice(0, 4),
    [recentlyPlayed]
  );
  const recentSites = settings?.recentSites || [];
  const lastAudio = settings?.lastTrackId
    ? tracks.find((t) => t.id === settings.lastTrackId && t.media_type !== 'video')
    : undefined;
  const lastVideo = settings?.lastVideoId
    ? tracks.find((t) => t.id === settings.lastVideoId && t.media_type === 'video')
    : undefined;

  const lastVideoProgress = lastVideo
    ? Math.min(1, Number(settings?.videoPositions?.[String(lastVideo.id)] || 0) / Math.max(1, lastVideo.duration))
    : 0;

  const continueAudio = lastAudio && (settings?.lastPosition || 0) > 3 ? lastAudio : undefined;
  const continueVideo = lastVideo && lastVideoProgress > 0.02 && lastVideoProgress < 0.97 ? lastVideo : undefined;

  return (
    <div className="p-6 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">{greeting}</h1>
          <p className="text-sm text-[#b3b3b3] mt-1">
            {audioTracks.length} songs • {videos.length} videos • {playlists.length} playlists
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('import')}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-xs font-bold transition-colors"
          >
            <FolderPlus className="w-4 h-4" />
            Import Media
          </button>
          <button
            onClick={() => navigate('web-player')}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#242424] hover:bg-[#2f2f2f] text-white text-xs font-semibold border border-white/10 transition-colors"
          >
            <Globe className="w-4 h-4 text-[#1db954]" />
            Open Web Player
          </button>
        </div>
      </div>

      {/* Quick Access Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          onClick={() => navigate('library')}
          className="group flex items-center gap-3 bg-[#242424]/80 hover:bg-[#2a2a2a] rounded-md overflow-hidden transition-colors text-left"
        >
          <div className="w-14 h-14 bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center shrink-0">
            <Music className="w-6 h-6 text-white" />
          </div>
          <div className="min-w-0 pr-3">
            <p className="text-sm font-bold text-white truncate">Music Library</p>
            <p className="text-xs text-[#b3b3b3]">{audioTracks.length} songs</p>
          </div>
        </button>

        <button
          onClick={() => navigate('videos')}
          className="group flex items-center gap-3 bg-[#242424]/80 hover:bg-[#2a2a2a] rounded-md overflow-hidden transition-colors text-left"
        >
          <div className="w-14 h-14 bg-gradient-to-br from-emerald-600 to-teal-800 flex items-center justify-center shrink-0">
            <Film className="w-6 h-6 text-white" />
          </div>
          <div className="min-w-0 pr-3">
            <p className="text-sm font-bold text-white truncate">Video Library</p>
            <p className="text-xs text-[#b3b3b3]">{videos.length} videos</p>
          </div>
        </button>

        <button
          onClick={() => navigate('favorites')}
          className="group flex items-center gap-3 bg-[#242424]/80 hover:bg-[#2a2a2a] rounded-md overflow-hidden transition-colors text-left"
        >
          <div className="w-14 h-14 bg-gradient-to-br from-indigo-600 to-emerald-500 flex items-center justify-center shrink-0">
            <Heart className="w-6 h-6 text-white fill-white" />
          </div>
          <div className="min-w-0 pr-3">
            <p className="text-sm font-bold text-white truncate">Favourites</p>
            <p className="text-xs text-[#b3b3b3]">{favorites.length} liked items</p>
          </div>
        </button>

        <button
          onClick={() => navigate('recent')}
          className="group flex items-center gap-3 bg-[#242424]/80 hover:bg-[#2a2a2a] rounded-md overflow-hidden transition-colors text-left"
        >
          <div className="w-14 h-14 bg-gradient-to-br from-amber-600 to-orange-600 flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6 text-white" />
          </div>
          <div className="min-w-0 pr-3">
            <p className="text-sm font-bold text-white truncate">Recently Played</p>
            <p className="text-xs text-[#b3b3b3]">{recentlyPlayed.length} items</p>
          </div>
        </button>
      </div>

      {/* Continue listening / watching */}
      {(continueAudio || continueVideo) && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#1db954]" />
            <h2 className="text-lg font-bold text-white">Continue</h2>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {continueAudio && (
              <button
                onClick={() => playTrack(continueAudio, audioTracks, settings?.lastPosition || 0)}
                className="group flex items-center gap-4 bg-[#181818] hover:bg-[#222] border border-white/5 rounded-xl p-3 text-left"
              >
                <div className="w-20 h-20 rounded-lg bg-[#242424] overflow-hidden shrink-0 flex items-center justify-center">
                  {getArtworkUrl(continueAudio.artwork_path) ? (
                    <img
                      src={getArtworkUrl(continueAudio.artwork_path)!}
                      alt={continueAudio.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Music className="w-7 h-7 text-white/25" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1db954]">
                    Continue listening
                  </p>
                  <p className="text-sm font-semibold text-white truncate mt-0.5">{continueAudio.title}</p>
                  <p className="text-xs text-[#b3b3b3] truncate">{continueAudio.artist_name}</p>
                  <div className="mt-2 h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#1db954]"
                      style={{
                        width: `${Math.min(
                          100,
                          ((settings?.lastPosition || 0) / Math.max(1, continueAudio.duration)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="text-[10px] text-[#b3b3b3] mt-1">
                    {formatDuration(settings?.lastPosition || 0)} / {formatDuration(continueAudio.duration)}
                  </p>
                </div>
                <span className="w-10 h-10 rounded-full bg-[#1db954] text-black flex items-center justify-center shrink-0">
                  <Play className="w-4 h-4 fill-black ml-0.5" />
                </span>
              </button>
            )}

            {continueVideo && (
              <button
                onClick={() => playVideo(continueVideo, videos)}
                className="group flex items-center gap-4 bg-[#181818] hover:bg-[#222] border border-white/5 rounded-xl p-3 text-left"
              >
                <div className="relative w-32 aspect-video rounded-lg bg-[#111] overflow-hidden shrink-0 flex items-center justify-center">
                  {getArtworkUrl(continueVideo.artwork_path) ? (
                    <img
                      src={getArtworkUrl(continueVideo.artwork_path)!}
                      alt={continueVideo.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Film className="w-7 h-7 text-white/25" />
                  )}
                  <span className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                    <span className="block h-full bg-[#1db954]" style={{ width: `${lastVideoProgress * 100}%` }} />
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1db954]">
                    Continue watching
                  </p>
                  <p className="text-sm font-semibold text-white truncate mt-0.5">{continueVideo.title}</p>
                  <p className="text-xs text-[#b3b3b3]">
                    {formatDuration((settings?.videoPositions?.[String(continueVideo.id)] || 0))} /{' '}
                    {formatDuration(continueVideo.duration)}
                  </p>
                </div>
                <span className="w-10 h-10 rounded-full bg-[#1db954] text-black flex items-center justify-center shrink-0">
                  <Play className="w-4 h-4 fill-black ml-0.5" />
                </span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Recently played music */}
      {recentMusic.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Recently Played Music</h2>
            <button
              onClick={() => navigate('recent')}
              className="text-xs font-semibold text-[#b3b3b3] hover:text-white"
            >
              Show all
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {recentMusic.map((track) => (
              <MusicCard key={`rp-${track.id}`} track={track} onPlay={() => playTrack(track, recentMusic)} />
            ))}
          </div>
        </section>
      )}

      {/* Recently played videos */}
      {recentVideos.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Recently Played Videos</h2>
            <button
              onClick={() => navigate('videos')}
              className="text-xs font-semibold text-[#b3b3b3] hover:text-white"
            >
              View videos
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {recentVideos.map((video) => (
              <VideoCard key={`rv-${video.id}`} video={video} onPlay={() => playVideo(video, videos)} />
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recently opened websites */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#1db954]" />
              Recently Opened Websites
            </h2>
            <button
              onClick={() => navigate('web-player')}
              className="text-xs font-semibold text-[#b3b3b3] hover:text-white"
            >
              Open Web Player
            </button>
          </div>
          <div className="bg-[#181818] border border-white/5 rounded-xl divide-y divide-white/5">
            {recentSites.length === 0 ? (
              <p className="p-4 text-xs text-[#b3b3b3]">
                No websites yet. Open the Web Player to browse and play HTML5 media.
              </p>
            ) : (
              recentSites.slice(0, 4).map((site) => (
                <button
                  key={site.url}
                  onClick={async () => {
                    await updateSettings({ lastWebUrl: site.url });
                    await window.sonoraAPI?.browserNavigate(site.url).catch(() => undefined);
                    navigate('web-player');
                  }}
                  className="w-full flex items-center gap-3 p-3 text-left hover:bg-white/5 transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#242424] flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4 text-[#1db954]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">{site.title}</p>
                    <p className="text-[10px] text-[#b3b3b3] truncate">{site.url}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Recent imports */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <FolderPlus className="w-4 h-4 text-[#1db954]" />
              Recent Imports
            </h2>
            <button
              onClick={() => navigate('import')}
              className="text-xs font-semibold text-[#b3b3b3] hover:text-white"
            >
              Import more
            </button>
          </div>
          <div className="bg-[#181818] border border-white/5 rounded-xl divide-y divide-white/5">
            {importHistory.length === 0 ? (
              <p className="p-4 text-xs text-[#b3b3b3]">
                No imports yet. Import local music or video files to build your library.
              </p>
            ) : (
              importHistory.slice(0, 4).map((item) => (
                <div key={item.id} className="flex items-center gap-3 p-3">
                  <div className="w-8 h-8 rounded-lg bg-[#242424] flex items-center justify-center shrink-0">
                    {item.media_type === 'video' ? (
                      <Film className="w-4 h-4 text-[#1db954]" />
                    ) : (
                      <Music className="w-4 h-4 text-[#1db954]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-white truncate">{item.file_name}</p>
                    <p className="text-[10px] text-[#b3b3b3]">
                      {item.media_type.toUpperCase()} • {item.status}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Recently Added */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Recently Added</h2>
          <button
            onClick={() => navigate('library')}
            className="text-xs font-semibold text-[#b3b3b3] hover:text-white"
          >
            View library
          </button>
        </div>

        {recentlyAdded.length === 0 ? (
          <div className="bg-[#181818] border border-white/5 rounded-xl p-10 text-center space-y-3">
            <Music className="w-10 h-10 text-[#1db954] mx-auto" />
            <h3 className="text-base font-semibold text-white">Your library is empty</h3>
            <p className="text-xs text-[#b3b3b3] max-w-md mx-auto">
              Import MP3, WAV, FLAC, AAC, M4A, OGG, OPUS, MP4, WebM, MKV, or MOV files from your computer to start
              with SONORA.
            </p>
            <button
              onClick={() => navigate('import')}
              className="px-5 py-2 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-xs font-bold"
            >
              Import Media Now
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {recentlyAdded.slice(0, 12).map((track) =>
              track.media_type === 'video' ? (
                <VideoCard key={`ra-${track.id}`} video={track} onPlay={() => playVideo(track, videos)} />
              ) : (
                <MusicCard key={`ra-${track.id}`} track={track} onPlay={() => playTrack(track, recentlyAdded)} />
              )
            )}
          </div>
        )}
      </section>
    </div>
  );
};

const MusicCard: React.FC<{ track: Track; onPlay: () => void }> = ({ track, onPlay }) => {
  const art = getArtworkUrl(track.artwork_path);
  return (
    <div
      onClick={onPlay}
      className="group bg-[#181818] hover:bg-[#242424] p-3 rounded-lg transition-colors cursor-pointer"
    >
      <div className="relative aspect-square rounded-md bg-[#2a2a2a] overflow-hidden mb-3 shadow-lg">
        {art ? (
          <img src={art} alt={track.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Music className="w-8 h-8 text-white/25" />
          </div>
        )}
        <span className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-[#1db954] text-black flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-xl">
          <Play className="w-4 h-4 fill-black ml-0.5" />
        </span>
      </div>
      <p className="text-sm font-semibold text-white truncate">{track.title}</p>
      <p className="text-xs text-[#b3b3b3] truncate mt-0.5">{track.artist_name}</p>
    </div>
  );
};

const VideoCard: React.FC<{ video: Track; onPlay: () => void }> = ({ video, onPlay }) => {
  const thumb = getArtworkUrl(video.artwork_path);
  return (
    <div
      onClick={onPlay}
      className="group bg-[#181818] hover:bg-[#242424] p-3 rounded-lg transition-colors cursor-pointer"
    >
      <div className="relative aspect-video rounded-md bg-[#111] overflow-hidden mb-3 shadow-lg flex items-center justify-center">
        {thumb ? (
          <img src={thumb} alt={video.title} className="w-full h-full object-cover" />
        ) : (
          <Film className="w-8 h-8 text-white/25" />
        )}
        <span className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-[#1db954] text-black flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-xl">
          <Play className="w-4 h-4 fill-black ml-0.5" />
        </span>
        <span className="absolute bottom-1.5 left-2 bg-black/80 text-white text-[10px] font-mono px-1.5 py-0.5 rounded">
          {formatDuration(video.duration)}
        </span>
      </div>
      <p className="text-sm font-semibold text-white truncate">{video.title}</p>
      <p className="text-xs text-[#b3b3b3] truncate mt-0.5">{video.format || 'VIDEO'}</p>
    </div>
  );
};
