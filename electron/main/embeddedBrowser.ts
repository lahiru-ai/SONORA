import { BrowserWindow, WebContents, WebContentsView, dialog, ipcMain, session, shell } from 'electron';
import { IPC_CHANNELS } from '../ipc/channels';
import { getAllSettings } from '../database/repositories';
import { validateWebUrl } from '../security/urlValidation';
import { audioCoordinator, WebMediaPauseResult } from '../media/audioCoordinator';

let view: WebContentsView | null = null;
let owner: BrowserWindow | null = null;
let lastUrl = '';
let stoppingNavigation = false;
let htmlFullscreenActive = false;
let handlersRegistered = false;
let sessionConfigured = false;
let lastBounds = { x: 0, y: 0, width: 0, height: 0 };

const PAUSE_MEDIA_SCRIPT = `(() => {
  let paused = 0;
  let active = 0;
  try {
    const els = document.querySelectorAll('audio, video');
    for (const el of els) {
      if (!el.paused && !el.ended) {
        active += 1;
        el.pause();
        if (el.paused) paused += 1;
      }
    }
  } catch {}
  return { paused, active };
})()`;

export function isWebPlayerAudible(): boolean {
  const wc = view?.webContents;
  if (!wc || wc.isDestroyed()) return false;
  return wc.isCurrentlyAudible();
}

export async function pauseWebPlayerMedia(): Promise<WebMediaPauseResult> {
  const wc = view?.webContents;
  if (!wc || wc.isDestroyed()) {
    return { pausedCount: 0, stillAudible: false };
  }

  let pausedCount = 0;
  let failedFrames = 0;

  try {
    const frames = wc.mainFrame?.framesInSubtree || [wc.mainFrame];
    for (const frame of frames) {
      if (!frame) continue;
      try {
        const res = (await frame.executeJavaScript(PAUSE_MEDIA_SCRIPT, true)) as
          | { paused?: number; active?: number }
          | undefined;
        if (res && typeof res.paused === 'number') {
          pausedCount += res.paused;
        }
      } catch {
        failedFrames += 1;
      }
    }
  } catch {
    failedFrames += 1;
  }

  // Give Chromium a brief tick to update its audio-stream state after el.pause()
  await new Promise((resolve) => setTimeout(resolve, 60));
  const stillAudible = !wc.isDestroyed() && wc.isCurrentlyAudible();

  let limitation: string | undefined;
  if (stillAudible) {
    limitation =
      failedFrames > 0
        ? 'Some embedded frames could not be paused automatically.'
        : 'Website audio could not be paused via standard HTML5 media controls.';
  }

  return { pausedCount, stillAudible, limitation };
}

const safeHttp = (raw: string) => {
  const result = validateWebUrl(raw);
  if (!result.valid || !result.normalizedUrl) {
    throw new Error(result.error || 'Only HTTP and HTTPS URLs are allowed.');
  }
  return result.normalizedUrl;
};

function browserState(extra: Record<string, unknown> = {}) {
  const wc = view?.webContents;
  return {
    url: wc?.getURL() || lastUrl,
    title: wc?.getTitle() || '',
    loading: wc?.isLoading() || false,
    canGoBack: wc?.navigationHistory.canGoBack() || false,
    canGoForward: wc?.navigationHistory.canGoForward() || false,
    zoomPercent: wc ? Math.round(wc.getZoomFactor() * 100) : 100,
    zoomLevel: wc?.getZoomLevel() || 0,
    fullscreen: Boolean(owner?.isFullScreen()),
    ...extra,
  };
}

function sendState(extra: Record<string, unknown> = {}) {
  if (!owner || owner.isDestroyed()) return;
  owner.webContents.send(IPC_CHANNELS.BROWSER_STATE, browserState(extra));
}

/**
 * Chromium keeps zoom levels per origin, so a value applied while the view is
 * about:blank is lost as soon as the first real page loads. Re-apply the saved
 * preference after every main-frame navigation.
 */
function applySavedBrowserZoom(wc: WebContents) {
  try {
    const saved = Number(getAllSettings().browserZoom);
    if (!Number.isFinite(saved) || saved === 0) return;
    const target = Math.max(-3, Math.min(4, saved));
    if (Math.abs(wc.getZoomLevel() - target) > 0.001) {
      wc.setZoomLevel(target);
    }
  } catch {
    // Settings are optional during early startup.
  }
}

/**
 * The embedded Web Player is a WebContentsView with a dedicated persistent
 * session. It never receives the SONORA preload, Node.js, or app privileges.
 * This function can be called again when the main window is recreated.
 */
export function setupEmbeddedBrowser(win: BrowserWindow) {
  owner = win;

  audioCoordinator.configure({
    pauseWebMedia: pauseWebPlayerMedia,
    isWebAudible: isWebPlayerAudible,
  });

  if (!view || view.webContents.isDestroyed()) {
    const ses = session.fromPartition('persist:sonora-browser');
    view = new WebContentsView({
      webPreferences: {
        partition: 'persist:sonora-browser',
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
      },
    });
    win.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
    view.setVisible(false);

    try {
      applySavedBrowserZoom(view.webContents);
    } catch {
      // Settings are optional during early startup.
    }

    const wc = view.webContents;
    wc.setWindowOpenHandler(({ url }) => {
      void confirmExternal(url);
      return { action: 'deny' };
    });
    wc.on('will-navigate', (event, url) => {
      try {
        safeHttp(url);
      } catch {
        event.preventDefault();
        sendState({
          error:
            'This link uses an unsupported protocol. SONORA only navigates HTTP and HTTPS.',
        });
      }
    });
    wc.on('will-redirect', (event, url) => {
      try {
        safeHttp(url);
      } catch {
        event.preventDefault();
        sendState({ error: 'A redirect to an unsupported protocol was blocked.' });
      }
    });
    wc.on('did-navigate', (_event, url) => {
      lastUrl = url;
      const hasPage = Boolean(url && url !== 'about:blank');
      view?.setVisible(hasPage);
      sendState();
    });
    wc.on('did-navigate-in-page', (_event, url) => {
      lastUrl = url;
      const hasPage = Boolean(url && url !== 'about:blank');
      view?.setVisible(hasPage);
      sendState();
    });
    wc.on('page-title-updated', () => sendState());
    wc.on('did-start-loading', () => sendState());
    wc.on('did-stop-loading', () => sendState());
    wc.on('did-finish-load', () => {
      applySavedBrowserZoom(wc);
      sendState();
    });
    wc.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
      if (isMainFrame && code !== -3) {
        sendState({ error: `Could not load page: ${description}`, url });
      }
    });

    // HTML5 video/audio fullscreen: cover the whole window content area.
    wc.on('enter-html-full-screen', () => {
      htmlFullscreenActive = true;
      owner?.setFullScreen(true);
      view?.setBounds(owner?.contentView.getBounds() || lastBounds);
      sendState({ fullscreen: true });
    });
    wc.on('leave-html-full-screen', () => {
      htmlFullscreenActive = false;
      owner?.setFullScreen(false);
      view?.setBounds(lastBounds);
      sendState({ fullscreen: false });
    });
    wc.on('render-process-gone', () => {
      audioCoordinator.onWebAudioStateChanged(false);
      sendState({ error: 'The web page stopped unexpectedly. Reload to try again.' });
    });

    wc.on('audio-state-changed', (event) => {
      audioCoordinator.onWebAudioStateChanged(Boolean(event.audible));
    });

    // Playback-only browser: allow HTML5 fullscreen so video players can use
    // the screen, but deny microphone/camera/notifications/etc. and never let
    // sites download files.
    if (!sessionConfigured) {
      sessionConfigured = true;
      ses.setPermissionRequestHandler((_wc, permission, callback) =>
        callback(permission === 'fullscreen')
      );
      ses.setPermissionCheckHandler((_wc, permission) => permission === 'fullscreen');
      ses.on('will-download', (event, item) => {
        event.preventDefault();
        sendState({
          error: `Downloads are disabled in SONORA. "${item.getFilename()}" was not saved. Use your web browser for authorized downloads.`,
        });
      });
    }
  } else {
    win.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
    view.setVisible(false);
  }

  win.on('resize', () => {
    if (htmlFullscreenActive && owner && view) {
      view.setBounds(owner.contentView.getBounds());
    }
    sendState();
  });
  win.on('enter-full-screen', () => sendState({ fullscreen: true }));
  win.on('leave-full-screen', () => sendState({ fullscreen: false }));
  win.on('closed', () => {
    if (view && !view.webContents.isDestroyed()) view.webContents.close();
    view = null;
    owner = null;
    htmlFullscreenActive = false;
    audioCoordinator.onWebViewDestroyed();
  });

  if (handlersRegistered) return;
  handlersRegistered = true;

  ipcMain.handle(IPC_CHANNELS.BROWSER_NAVIGATE, async (_e, raw) => {
    const url = safeHttp(String(raw));
    lastUrl = url;
    stoppingNavigation = false;
    const wc = view?.webContents;
    if (!wc) throw new Error('Web Player is not ready.');
    view?.setVisible(true);
    try {
      await wc.loadURL(url);
    } catch (error) {
      if (stoppingNavigation) {
        stoppingNavigation = false;
        return true;
      }
      throw error;
    }
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.BROWSER_CONTROL, (_e, action) => {
    const wc = view?.webContents;
    if (!wc || wc.isDestroyed()) return false;

    if (action === 'back' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    else if (action === 'forward' && wc.navigationHistory.canGoForward())
      wc.navigationHistory.goForward();
    else if (action === 'reload') wc.reload();
    else if (action === 'stop') {
      stoppingNavigation = true;
      wc.stop();
    } else if (action === 'home') {
      lastUrl = '';
      view?.setVisible(false);
      wc.loadURL('about:blank');
    } else if (action === 'zoom-in') {
      wc.setZoomLevel(Math.min(4, wc.getZoomLevel() + 0.5));
      sendState();
    } else if (action === 'zoom-out') {
      wc.setZoomLevel(Math.max(-3, wc.getZoomLevel() - 0.5));
      sendState();
    } else if (action === 'zoom-reset') {
      wc.setZoomLevel(0);
      sendState();
    } else if (action === 'toggle-window-fullscreen') {
      if (!owner || owner.isDestroyed()) return false;
      owner.setFullScreen(!owner.isFullScreen());
      sendState();
    } else return false;

    return true;
  });

  ipcMain.on(IPC_CHANNELS.BROWSER_BOUNDS, (_e, bounds) => {
    if (!view) return;
    if (!bounds) {
      view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
      return;
    }
    const b = bounds as { x: number; y: number; width: number; height: number };
    lastBounds = {
      x: Math.max(0, Math.round(b.x)),
      y: Math.max(0, Math.round(b.y)),
      width: Math.max(0, Math.round(b.width)),
      height: Math.max(0, Math.round(b.height)),
    };
    if (!htmlFullscreenActive) view.setBounds(lastBounds);
  });

  ipcMain.handle(IPC_CHANNELS.BROWSER_GET_STATE, () => browserState());

  ipcMain.handle(IPC_CHANNELS.BROWSER_EXTERNAL, async () => {
    const wc = view?.webContents;
    const url = wc?.getURL() || lastUrl;
    if (!url || !validateWebUrl(url).valid) return false;
    await shell.openExternal(url);
    return true;
  });
}

async function confirmExternal(url: string) {
  const valid = validateWebUrl(url);
  if (!valid.valid || !valid.normalizedUrl || !owner) return;
  const result = await dialog.showMessageBox(owner, {
    type: 'question',
    buttons: ['Cancel', 'Open in default browser'],
    defaultId: 0,
    cancelId: 0,
    message: 'Open this link outside SONORA?',
    detail: valid.normalizedUrl,
  });
  if (result.response === 1) await shell.openExternal(valid.normalizedUrl);
}
