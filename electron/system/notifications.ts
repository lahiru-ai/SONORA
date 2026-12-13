import { Notification, nativeImage } from 'electron';
import fs from 'fs';

export function showTrackNotification(
  title: string,
  artist: string,
  artworkPath: string | null,
  enabled: boolean
): void {
  if (!enabled || !Notification.isSupported()) return;

  try {
    let icon: Electron.NativeImage | undefined;
    if (artworkPath && fs.existsSync(artworkPath)) {
      const loaded = nativeImage.createFromPath(artworkPath);
      if (!loaded.isEmpty()) icon = loaded;
    }

    const notification = new Notification({
      title: title || 'Now Playing',
      body: artist || 'SONORA',
      icon,
      silent: true,
    });
    notification.show();
  } catch {
    // Ignore notification errors on unsupported platforms
  }
}
