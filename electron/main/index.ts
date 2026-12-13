import { app, BrowserWindow, protocol } from 'electron';
import path from 'path';
import fs from 'fs';
import { Readable } from 'stream';
import { initDatabase, closeDatabase, getDatabase } from '../database/db';
import { getAllSettings } from '../database/repositories';
import {
  getArtworkDir,
  getMimeTypeForMedia,
  getMimeTypeForImage,
  initArtworkDir,
  isSupportedMediaFile,
} from '../filesystem/paths';
import { registerIpcHandlers } from '../ipc/handlers';
import { createTray, destroyTray } from '../system/tray';
import { registerMediaShortcuts, unregisterAllShortcuts } from '../system/shortcuts';
import { setupEmbeddedBrowser } from './embeddedBrowser';

// Must be called before app.whenReady()
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'sonora-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;
let isQuitting = false;
let isMiniPlayer = false;
let savedBounds: Electron.Rectangle | null = null;

const isDevServer = process.env.SONORA_DEV === '1';

process.on('uncaughtException', (err) => {
  console.error('[SONORA Main] Uncaught exception:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[SONORA Main] Unhandled rejection:', reason);
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    const userDataDir = app.getPath('userData');
    initDatabase(userDataDir);
    initArtworkDir(userDataDir);
    registerMediaProtocol();

    registerIpcHandlers({
      getMainWindow: () => mainWindow,
      onQuit: quitApp,
      toggleMiniPlayer,
    });

    mainWindow = createMainWindow();
    setupEmbeddedBrowser(mainWindow);
    createTray(() => mainWindow, quitApp);
    registerMediaShortcuts(() => mainWindow);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
        setupEmbeddedBrowser(mainWindow);
      } else {
        mainWindow?.show();
      }
    });
  });
}

function registerMediaProtocol(): void {
  protocol.handle('sonora-media', (request) => {
    try {
      const url = new URL(request.url);
      const targetPath = url.searchParams.get('path');
      if (!targetPath) {
        return new Response('Missing path parameter', { status: 400 });
      }

      const resolved = path.resolve(targetPath);
      const artworkDir = path.resolve(getArtworkDir());
      const artworkPrefix = (artworkDir.endsWith(path.sep) ? artworkDir : artworkDir + path.sep).toLowerCase();
      const resolvedLower = resolved.toLowerCase();
      const isArtwork =
        resolvedLower === artworkDir.toLowerCase() || resolvedLower.startsWith(artworkPrefix);

      if (!isArtwork) {
        if (!isSupportedMediaFile(resolved)) {
          return new Response('Forbidden file type', { status: 403 });
        }
        // Verify file is registered in SONORA's tracks table
        const db = getDatabase();
        const row = db.prepare('SELECT id FROM tracks WHERE file_path = ? LIMIT 1').get(resolved);
        if (!row) {
          return new Response('Media not registered in library', { status: 403 });
        }
      }

      if (!fs.existsSync(resolved)) {
        return new Response('File not found', { status: 404 });
      }

      const stat = fs.statSync(resolved);
      const fileSize = stat.size;
      const contentType = isArtwork ? getMimeTypeForImage(resolved) : getMimeTypeForMedia(resolved);
      const rangeHeader = request.headers.get('range');

      if (rangeHeader && !isArtwork) {
        const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
        if (match) {
          const start = parseInt(match[1], 10);
          const end = match[2] ? Math.min(parseInt(match[2], 10), fileSize - 1) : fileSize - 1;

          if (start >= fileSize || start > end) {
            return new Response('Requested range not satisfiable', {
              status: 416,
              headers: { 'Content-Range': `bytes */${fileSize}` },
            });
          }

          const chunkSize = end - start + 1;
          const stream = fs.createReadStream(resolved, { start, end });
          const webStream = Readable.toWeb(stream) as ReadableStream;

          return new Response(webStream, {
            status: 206,
            headers: {
              'Content-Type': contentType,
              'Content-Range': `bytes ${start}-${end}/${fileSize}`,
              'Accept-Ranges': 'bytes',
              'Content-Length': String(chunkSize),
              'Access-Control-Allow-Origin': '*',
            },
          });
        }
      }

      const stream = fs.createReadStream(resolved);
      const webStream = Readable.toWeb(stream) as ReadableStream;
      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(fileSize),
          'Accept-Ranges': 'bytes',
          'Access-Control-Allow-Origin': '*',
        },
      });
    } catch (err) {
      return new Response('Failed to read media', { status: 500 });
    }
  });
}

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    backgroundColor: '#121212',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  (win as any).on('minimize', (event: Electron.Event) => {
    try {
      const settings = getAllSettings();
      if (settings.minimizeToTray && !isMiniPlayer) {
        event.preventDefault();
        win.hide();
      }
    } catch {
      // ignore
    }
  });

  win.on('close', (event: Electron.Event) => {
    if (!isQuitting) {
      try {
        const settings = getAllSettings();
        if (settings.closeToTray) {
          event.preventDefault();
          win.hide();
          return;
        }
      } catch {
        // ignore
      }
    }
  });

  win.on('maximize', () => {
    if (!win.isDestroyed()) {
      win.webContents.send('sonora:system:window-state', {
        isMaximized: true,
        isFullScreen: win.isFullScreen(),
      });
    }
  });

  win.on('unmaximize', () => {
    if (!win.isDestroyed()) {
      win.webContents.send('sonora:system:window-state', {
        isMaximized: false,
        isFullScreen: win.isFullScreen(),
      });
    }
  });

  win.on('enter-full-screen', () => {
    if (!win.isDestroyed()) {
      win.webContents.send('sonora:system:window-state', {
        isMaximized: win.isMaximized(),
        isFullScreen: true,
      });
    }
  });

  win.on('leave-full-screen', () => {
    if (!win.isDestroyed()) {
      win.webContents.send('sonora:system:window-state', {
        isMaximized: win.isMaximized(),
        isFullScreen: false,
      });
    }
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  if (isDevServer) {
    win.loadURL('http://localhost:5173');
  } else {
    win.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  return win;
}

function toggleMiniPlayer(enable: boolean): boolean {
  if (!mainWindow) return false;
  if (enable === isMiniPlayer) return isMiniPlayer;

  if (enable) {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    savedBounds = mainWindow.getBounds();
    isMiniPlayer = true;
    mainWindow.setMinimumSize(360, 128);
    mainWindow.setResizable(false);
    mainWindow.setSize(390, 148, true);
    mainWindow.setAlwaysOnTop(true, 'floating');
  } else {
    isMiniPlayer = false;
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setResizable(true);
    mainWindow.setMinimumSize(960, 640);
    if (savedBounds) {
      mainWindow.setBounds(savedBounds, true);
    } else {
      mainWindow.setSize(1320, 840, true);
    }
  }
  return isMiniPlayer;
}

function quitApp(): void {
  isQuitting = true;
  app.quit();
}

app.on('before-quit', () => {
  isQuitting = true;
  unregisterAllShortcuts();
  destroyTray();
  closeDatabase();
});

app.on('window-all-closed', () => {
  // closeToTray hides the window instead of closing it, so reaching this event
  // means the user actually closed SONORA and the process should exit.
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
