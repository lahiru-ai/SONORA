import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ClipboardPaste,
  ExternalLink,
  Globe,
  Home,
  Loader2,
  Maximize2,
  RotateCw,
  ShieldCheck,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';

type BrowserState = {
  url?: string;
  title?: string;
  loading?: boolean;
  canGoBack?: boolean;
  canGoForward?: boolean;
  error?: string;
  zoomPercent?: number;
  zoomLevel?: number;
  fullscreen?: boolean;
};

export const WebPlayerPage: React.FC = () => {
  const { addToast, settings, recordRecentSite, updateSettings } = useAppStore();
  const [address, setAddress] = useState('');
  const [state, setState] = useState<BrowserState>({});
  const slot = useRef<HTMLDivElement>(null);
  const lastRecordedUrl = useRef('');
  const lastSavedZoom = useRef<number | null>(null);
  const restoreAttempted = useRef(false);

  useEffect(() => {
    if (!window.sonoraAPI) return;
    const updateBounds = () => {
      const el = slot.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      window.sonoraAPI?.browserBounds({ x: r.left, y: r.top, width: r.width, height: r.height });
    };
    const unsubscribe = window.sonoraAPI.onBrowserState((next: BrowserState) => {
      setState(next);
      if (next.url) setAddress(next.url);
      if (next.error) addToast(next.error, 'error');
    });
    const observer = new ResizeObserver(updateBounds);
    if (slot.current) observer.observe(slot.current);
    window.addEventListener('resize', updateBounds);
    requestAnimationFrame(updateBounds);
    return () => {
      unsubscribe();
      observer.disconnect();
      window.removeEventListener('resize', updateBounds);
      window.sonoraAPI?.browserBounds(null);
    };
  }, [addToast]);

  // Restore the page when the Web Player is opened after an app restart.
  useEffect(() => {
    if (!window.sonoraAPI || !settings || restoreAttempted.current) return;
    restoreAttempted.current = true;
    window.sonoraAPI.browserGetState().then((next: BrowserState | null) => {
      if (next) {
        setState(next);
        if (next.url) setAddress(next.url);
      }
      if ((!next?.url || next.url === 'about:blank') && settings.lastWebUrl) {
        setAddress(settings.lastWebUrl);
        window.sonoraAPI?.browserNavigate(settings.lastWebUrl).catch((error: any) => {
          addToast(error?.message || 'Could not restore the last website.', 'error');
        });
      }
    });
  }, [settings, addToast]);

  // Persist zoom changes so the session keeps the user's preferred scale.
  useEffect(() => {
    if (!settings || typeof state.zoomLevel !== 'number') return;
    if (!state.url || state.url === 'about:blank') return;
    if (lastSavedZoom.current === state.zoomLevel) return;
    lastSavedZoom.current = state.zoomLevel;
    if (Number(settings.browserZoom || 0) !== state.zoomLevel) {
      void updateSettings({ browserZoom: state.zoomLevel });
    }
  }, [state.zoomLevel, settings, updateSettings]);

  useEffect(() => {
    if (!state.url || state.loading || state.url === 'about:blank') return;
    if (lastRecordedUrl.current === state.url) return;
    lastRecordedUrl.current = state.url;
    void recordRecentSite(state.url, state.title || state.url);
  }, [state.url, state.title, state.loading, recordRecentSite]);

  const normalizeAndGo = async () => {
    const raw = address.trim();
    if (!raw) return;
    let target = raw;
    if (!/^https?:\/\//i.test(target)) target = `https://${target}`;
    try {
      await window.sonoraAPI?.browserNavigate(target);
    } catch (error: any) {
      setState((s) => ({ ...s, error: error?.message || 'Invalid URL.' }));
    }
  };

  const control = (action: string) => window.sonoraAPI?.browserControl(action);

  const goHome = () => {
    setAddress('');
    control('home');
  };

  const pasteAddress = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setAddress(text.trim());
    } catch {
      addToast('Paste the URL with Ctrl+V.', 'info');
    }
  };

  const recentSites = settings?.recentSites || [];
  const hasPage = Boolean(state.url && state.url !== 'about:blank');

  return (
    <div className="h-full min-h-0 flex flex-col p-5 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Globe className="w-6 h-6 text-[#1db954]" />
            Web Player
          </h1>
          <p className="text-xs text-[#b3b3b3] mt-1 truncate">
            {state.title || 'Browse websites and play supported HTML5 audio or video'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-full bg-[#242424] border border-white/10 px-3 py-1.5 text-[11px] text-[#b3b3b3]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#1db954]" />
            Isolated session · no app/file access
          </span>
          <button
            onClick={() => window.sonoraAPI?.browserExternal()}
            disabled={!hasPage}
            className="flex items-center gap-2 rounded-lg bg-[#242424] px-3 py-2 text-sm hover:bg-white/10 disabled:opacity-40"
          >
            <ExternalLink size={16} />
            Open Externally
          </button>
        </div>
      </div>

      <div className="flex gap-2 items-center">
        <button
          title="Back"
          onClick={() => control('back')}
          disabled={!state.canGoBack}
          className="p-2 rounded bg-[#242424] text-white disabled:opacity-35"
        >
          <ArrowLeft size={16} />
        </button>
        <button
          title="Forward"
          onClick={() => control('forward')}
          disabled={!state.canGoForward}
          className="p-2 rounded bg-[#242424] text-white disabled:opacity-35"
        >
          <ArrowRight size={16} />
        </button>
        <button
          title={state.loading ? 'Stop' : 'Reload'}
          onClick={() => control(state.loading ? 'stop' : 'reload')}
          disabled={!hasPage && !state.loading}
          className="p-2 rounded bg-[#242424] text-white disabled:opacity-35"
        >
          {state.loading ? <Square size={14} /> : <RotateCw size={16} />}
        </button>
        <button title="Start Page" onClick={goHome} className="p-2 rounded bg-[#242424] text-white">
          <Home size={16} />
        </button>
        <form
          className="flex flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void normalizeAndGo();
          }}
        >
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Enter or paste a website URL (https://…)"
            className="min-w-0 flex-1 rounded-lg bg-[#242424] border border-white/10 px-3 py-2 text-sm outline-none focus:border-[#1db954]"
          />
          <button className="rounded-lg bg-[#1db954] px-4 py-2 text-sm font-semibold text-black">Go</button>
        </form>
        <button onClick={() => void pasteAddress()} className="p-2 rounded bg-[#242424] text-white" title="Paste">
          <ClipboardPaste size={16} />
        </button>
        <div className="flex items-center gap-1 rounded-lg bg-[#242424] px-1 py-1">
          <button
            title="Zoom out"
            onClick={() => control('zoom-out')}
            className="p-1.5 rounded text-[#b3b3b3] hover:text-white hover:bg-white/10"
          >
            <ZoomOut size={16} />
          </button>
          <button
            title="Reset zoom"
            onClick={() => control('zoom-reset')}
            className="min-w-[46px] px-1 text-[11px] font-semibold text-[#b3b3b3] hover:text-white"
          >
            {state.zoomPercent || 100}%
          </button>
          <button
            title="Zoom in"
            onClick={() => control('zoom-in')}
            className="p-1.5 rounded text-[#b3b3b3] hover:text-white hover:bg-white/10"
          >
            <ZoomIn size={16} />
          </button>
          <button
            title="Window fullscreen"
            onClick={() => control('toggle-window-fullscreen')}
            className="p-1.5 rounded text-[#b3b3b3] hover:text-white hover:bg-white/10"
          >
            <Maximize2 size={16} />
          </button>
        </div>
      </div>

      {state.error && (
        <div className="text-sm text-red-300 bg-red-500/10 rounded-lg px-3 py-2">
          {state.error}
          <button onClick={() => void window.sonoraAPI?.browserExternal()} className="underline ml-2">
            Open externally
          </button>
        </div>
      )}

      <div className="flex-1 min-h-[240px] rounded-lg border border-white/10 bg-[#111] relative overflow-hidden">
        {!hasPage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <Globe size={42} className="text-[#1db954] mb-3" />
            <h2 className="text-lg font-semibold text-white">A browser built for media</h2>
            <p className="text-xs text-[#b3b3b3] mt-1 max-w-md">
              Enter a URL above to open a site in an isolated Chromium session. Pages can play their own HTML5
              audio and video; downloads and privileged app APIs stay blocked.
            </p>
            {recentSites.length > 0 && (
              <div className="mt-5 w-full max-w-xl">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#b3b3b3]/70 mb-2">
                  Recently opened websites
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {recentSites.slice(0, 6).map((site) => (
                    <button
                      key={site.url}
                      onClick={() => {
                        setAddress(site.url);
                        window.sonoraAPI?.browserNavigate(site.url).catch((error: any) => {
                          addToast(error?.message || 'Could not open that website.', 'error');
                        });
                      }}
                      className="flex items-center gap-2 rounded-lg bg-[#1c1c1c] hover:bg-[#262626] border border-white/5 px-3 py-2 text-left"
                    >
                      <Globe className="w-4 h-4 text-[#1db954] shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-white truncate">{site.title}</span>
                        <span className="block text-[10px] text-[#b3b3b3] truncate">{site.url}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {state.loading && (
          <div className="absolute right-3 top-3 z-10 rounded-full bg-black/70 p-2 pointer-events-none">
            <Loader2 className="animate-spin text-[#1db954]" size={16} />
          </div>
        )}
        <div ref={slot} className="absolute inset-0" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#888]">
        <span>
          Remote pages run in an isolated Chromium context and cannot access SONORA’s filesystem, library, or app
          APIs. Site downloads are blocked.
        </span>
        {state.fullscreen && <span className="text-[#1db954]">Window fullscreen active · press Esc to leave</span>}
      </div>
    </div>
  );
};
