import { BrowserWindow, globalShortcut } from 'electron';

export function registerMediaShortcuts(getMainWindow: () => BrowserWindow | null): void {
  const send = (cmd: string) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('sonora:media-command', cmd);
    }
  };

  try {
    globalShortcut.register('MediaPlayPause', () => send('toggle-play'));
    globalShortcut.register('MediaNextTrack', () => send('next'));
    globalShortcut.register('MediaPreviousTrack', () => send('previous'));
    globalShortcut.register('MediaStop', () => send('stop'));
  } catch {
    // Some environments may restrict global media key registration
  }
}

export function unregisterAllShortcuts(): void {
  globalShortcut.unregisterAll();
}
