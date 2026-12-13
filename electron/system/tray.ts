import { app, BrowserWindow, Menu, nativeImage, Tray } from 'electron';
import path from 'path';
import fs from 'fs';

let tray: Tray | null = null;
let isPlayingState = false;
let currentTrackTitle = 'SONORA';

export function createTray(
  getMainWindow: () => BrowserWindow | null,
  onQuit: () => void
): Tray {
  if (tray) return tray;

  const icon = loadTrayIcon();
  tray = new Tray(icon);
  tray.setToolTip('SONORA Music Player');

  tray.on('double-click', () => {
    const win = getMainWindow();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  updateTrayMenu(getMainWindow, onQuit);
  return tray;
}

export function updateTrayPlaybackState(
  playing: boolean,
  trackLabel: string | null,
  getMainWindow: () => BrowserWindow | null,
  onQuit: () => void
): void {
  isPlayingState = playing;
  currentTrackTitle = trackLabel || 'SONORA';
  if (tray) {
    tray.setToolTip(trackLabel ? `SONORA — ${trackLabel}` : 'SONORA Music Player');
    updateTrayMenu(getMainWindow, onQuit);
  }
}

function updateTrayMenu(
  getMainWindow: () => BrowserWindow | null,
  onQuit: () => void
): void {
  if (!tray) return;

  const sendCommand = (cmd: string) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('sonora:media-command', cmd);
    }
  };

  const contextMenu = Menu.buildFromTemplate([
    { label: currentTrackTitle, enabled: false },
    { type: 'separator' },
    {
      label: isPlayingState ? 'Pause' : 'Play',
      click: () => sendCommand('toggle-play'),
    },
    {
      label: 'Previous Track',
      click: () => sendCommand('previous'),
    },
    {
      label: 'Next Track',
      click: () => sendCommand('next'),
    },
    { type: 'separator' },
    {
      label: 'Show SONORA',
      click: () => {
        const win = getMainWindow();
        if (win) {
          if (win.isMinimized()) win.restore();
          win.show();
          win.focus();
        }
      },
    },
    {
      label: 'Quit SONORA',
      click: () => onQuit(),
    },
  ]);

  tray.setContextMenu(contextMenu);
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}

function loadTrayIcon() {
  const candidates = [
    path.join(app.getAppPath(), 'build', 'icon.png'),
    path.join(process.resourcesPath || '', 'build', 'icon.png'),
    path.join(__dirname, '../../build/icon.png'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) return img.resize({ width: 16, height: 16 });
    }
  }
  // Fallback 16x16 green dot PNG
  const fallbackBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAWElEQVQ4T2NkoBAwUqifYdQAhtEwYBg1YBQD4hgM/P//P4M0AyMDQ38DA8N/BvL9j2IwMDD8J8cAivw/agCDwX9yDKDI/6MGMBj8J8cAivw/agCDwX8Apb0Q+6vW0k4AAAAASUVORK5CYII=';
  return nativeImage.createFromDataURL(`data:image/png;base64,${fallbackBase64}`);
}
