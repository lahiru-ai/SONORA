import React, { useEffect, useState } from 'react';
import { Database, Disc3, Keyboard, ShieldCheck, Sliders, Trash2, Upload } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { FfmpegStatus } from '@/types/sonora';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings, refreshLibrary, refreshPlaylists, addToast } = useAppStore();
  const [ffmpegStatus, setFfmpegStatus] = useState<FfmpegStatus | null>(null);
  const [appVersion, setAppVersion] = useState<string>('1.0.0');

  const loadInfo = async () => {
    if (!window.sonoraAPI) return;
    const [ff, ver] = await Promise.all([
      window.sonoraAPI.getFfmpegStatus(),
      window.sonoraAPI.getAppVersion().catch(() => '1.0.0'),
    ]);
    setFfmpegStatus(ff);
    if (ver) setAppVersion(ver);
  };

  useEffect(() => {
    loadInfo();
  }, [settings?.ffmpegPath]);

  if (!settings) {
    return <div className="p-6 text-sm text-[#b3b3b3]">Loading settings...</div>;
  }

  const toggleSetting = (key: keyof typeof settings) => {
    updateSettings({ [key]: !settings[key] });
  };

  const handleBackup = async () => {
    if (!window.sonoraAPI) return;
    const ok = await window.sonoraAPI.backupDatabase();
    if (ok) addToast('Database backup saved', 'success');
  };

  const handleRestore = async () => {
    if (!window.sonoraAPI) return;
    try {
      const ok = await window.sonoraAPI.restoreDatabase();
      if (ok) {
        await refreshLibrary();
        await refreshPlaylists();
        addToast('Database restored successfully', 'success');
      }
    } catch (err: any) {
      addToast(err?.message || 'Failed to restore database', 'error');
    }
  };

  const clearRecentSites = async () => {
    await updateSettings({ recentSites: [], lastWebUrl: '' });
    addToast('Recent website history cleared', 'info');
  };

  const toggles = [
    {
      key: 'closeToTray' as const,
      title: 'Close to System Tray',
      desc: 'Keep SONORA running in the background when closing the window.',
    },
    {
      key: 'minimizeToTray' as const,
      title: 'Minimize to System Tray',
      desc: 'Hide the window to the system tray when minimized.',
    },
    {
      key: 'desktopNotifications' as const,
      title: 'Desktop Notifications',
      desc: 'Show a Windows notification when a new track starts playing while minimized.',
    },
    {
      key: 'resumeOnStartup' as const,
      title: 'Remember Last Played Track',
      desc: 'Restore your last played song and position when SONORA starts.',
    },
    {
      key: 'startOnBoot' as const,
      title: 'Launch SONORA on Windows Startup',
      desc: 'Automatically start SONORA when you sign in to Windows.',
    },
  ];

  return (
    <div className="p-8 pb-28 space-y-8 max-w-3xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold text-white">Settings</h1>
        <p className="text-sm text-[#b3b3b3] mt-1">
          Desktop integration, playback behavior, media tools, web privacy, and database management.
        </p>
      </div>

      {/* Desktop & Playback */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#b3b3b3]">
          Desktop & Playback
        </h2>
        <div className="bg-[#181818] border border-white/10 rounded-xl divide-y divide-white/5">
          {toggles.map((item) => {
            const active = Boolean(settings[item.key]);
            return (
              <div key={item.key} className="flex items-center justify-between gap-4 p-4">
                <div>
                  <p className="text-sm font-medium text-white">{item.title}</p>
                  <p className="text-xs text-[#b3b3b3] mt-0.5">{item.desc}</p>
                </div>
                <button
                  onClick={() => toggleSetting(item.key)}
                  className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                    active ? 'bg-[#1db954]' : 'bg-[#333333]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      active ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Media Tools */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#b3b3b3] flex items-center gap-2">
          <Sliders className="w-4 h-4" />
          Media Tools
        </h2>
        <div className="bg-[#181818] border border-white/10 rounded-xl p-4 space-y-4 text-xs">
          <div>
            <label className="block text-[#b3b3b3] mb-1">Duplicate Handling</label>
            <select
              value={settings.duplicateHandling || 'skip'}
              onChange={(e) => updateSettings({ duplicateHandling: e.target.value as any })}
              className="w-full bg-[#242424] text-white px-3 py-2 rounded border border-white/10"
            >
              <option value="skip">Skip Duplicates (SHA-256)</option>
              <option value="keep_both">Keep Both</option>
            </select>
          </div>

          <div className="pt-2 border-t border-white/5 space-y-2">
            <label className="block text-[#b3b3b3]">
              FFmpeg Path (for video metadata, thumbnails & format conversion){' '}
              <span className={ffmpegStatus?.available ? 'text-[#1db954]' : 'text-amber-300'}>
                ({ffmpegStatus?.available ? `Detected: ${ffmpegStatus.path}` : 'Not detected automatically'})
              </span>
            </label>
            <input
              value={settings.ffmpegPath || ''}
              onChange={(e) => updateSettings({ ffmpegPath: e.target.value })}
              placeholder="Leave blank for auto-detection or enter full path to ffmpeg.exe"
              className="w-full bg-[#242424] text-white px-3 py-2 rounded border border-white/10 font-mono"
            />
            <p className="text-[11px] text-[#888]">
              Used only for local metadata/thumbnails and optional video conversion. SONORA never downloads media.
            </p>
          </div>
        </div>
      </section>

      {/* Web Player */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#b3b3b3] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4" />
          Web Player & Privacy
        </h2>
        <div className="bg-[#181818] border border-white/10 rounded-xl p-4 space-y-3 text-xs">
          <p className="text-[#b3b3b3] max-w-xl">
            The Web Player uses a persistent isolated Chromium session, so cookies and sign-ins survive restarts.
            Remote pages never receive Node.js or SONORA APIs, permissions are denied, and site downloads are
            blocked.
          </p>
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/5">
            <div>
              <p className="text-sm font-medium text-white">Recent website history</p>
              <p className="text-[11px] text-[#b3b3b3] mt-0.5">
                {settings.recentSites?.length || 0} saved site{settings.recentSites?.length === 1 ? '' : 's'} shown on
                Home and the Web Player start page.
              </p>
            </div>
            <button
              onClick={clearRecentSites}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#242424] hover:bg-[#2f2f2f] text-white font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>
      </section>

      {/* Database Backup & Restore */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#b3b3b3] flex items-center gap-2">
          <Database className="w-4 h-4" />
          SQLite Database Backup & Restore
        </h2>
        <div className="bg-[#181818] border border-white/10 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-[#b3b3b3] max-w-md">
            Back up your entire SONORA music & video library, playlists, play history, lyrics, and settings to a
            portable SQLite file. An automatic backup is also kept before each database upgrade.
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={handleBackup}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#242424] hover:bg-[#2f2f2f] text-xs font-medium text-white"
            >
              <Database className="w-3.5 h-3.5" />
              Backup Database
            </button>
            <button
              onClick={handleRestore}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black text-xs font-bold"
            >
              <Upload className="w-3.5 h-3.5" />
              Restore Database
            </button>
          </div>
        </div>
      </section>

      {/* Keyboard Shortcuts */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#b3b3b3] flex items-center gap-2">
          <Keyboard className="w-4 h-4" />
          Keyboard Shortcuts
        </h2>
        <div className="bg-[#181818] border border-white/10 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="flex justify-between"><span className="text-[#b3b3b3]">Play / Pause</span><kbd className="px-2 py-0.5 bg-[#242424] rounded text-white">Space</kbd></div>
          <div className="flex justify-between"><span className="text-[#b3b3b3]">Next Track</span><kbd className="px-2 py-0.5 bg-[#242424] rounded text-white">Ctrl + Right</kbd></div>
          <div className="flex justify-between"><span className="text-[#b3b3b3]">Previous Track</span><kbd className="px-2 py-0.5 bg-[#242424] rounded text-white">Ctrl + Left</kbd></div>
          <div className="flex justify-between"><span className="text-[#b3b3b3]">Seek Forward / Back 5s</span><kbd className="px-2 py-0.5 bg-[#242424] rounded text-white">Right / Left</kbd></div>
          <div className="flex justify-between"><span className="text-[#b3b3b3]">Volume Up / Down</span><kbd className="px-2 py-0.5 bg-[#242424] rounded text-white">Up / Down</kbd></div>
          <div className="flex justify-between"><span className="text-[#b3b3b3]">Mute / Unmute</span><kbd className="px-2 py-0.5 bg-[#242424] rounded text-white">M</kbd></div>
          <div className="flex justify-between"><span className="text-[#b3b3b3]">Video Fullscreen</span><kbd className="px-2 py-0.5 bg-[#242424] rounded text-white">F</kbd></div>
          <div className="flex justify-between"><span className="text-[#b3b3b3]">Search</span><kbd className="px-2 py-0.5 bg-[#242424] rounded text-white">Ctrl + F</kbd></div>
        </div>
      </section>
      {/* About SONORA */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#b3b3b3] flex items-center gap-2">
          <Disc3 className="w-4 h-4 text-[#1db954]" />
          About SONORA
        </h2>
        <div className="bg-[#181818] border border-white/10 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div>
            <p className="text-sm font-semibold text-white">SONORA v{appVersion}</p>
            <p className="text-[#b3b3b3] mt-0.5">
              Unified Desktop Music, Video &amp; Web Player · Windows x64 · MIT License
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#1db954]/15 text-[#1db954] font-semibold">
            Version {appVersion}
          </span>
        </div>
      </section>
    </div>
  );
};
