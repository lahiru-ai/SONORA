# SONORA 1.0.0 — Desktop Music, Video & Web Player

**SONORA** is a unified desktop **Music, Video, and Web Player** for Windows 10/11 (x64). Play your local music library, watch local videos, and browse media websites in one modern desktop application — with no programming tools or extra runtime setup required.

---

## Features

- **Local Music Playback**: Play MP3, WAV, FLAC, AAC, M4A, OGG, and OPUS files with gap-free controls, seek, volume/mute, shuffle, repeat (off/all/one), and an editable playback queue.
- **Music Library & Playlists**: Browse by songs, albums, artists, and genres; create, edit, reorder, and import/export M3U/M3U8 playlists.
- **Video Library & Playback**: Import and watch MP4, WebM, MKV, and MOV videos with automatic thumbnails, playback speed (`0.5x`–`2x`), subtitles (`.vtt`/`.srt`), fullscreen, resume-from-last-position, and an optional FFmpeg conversion fallback.
- **Built-in Web Player**: Browse websites and play HTML5 audio/video in an isolated Chromium session with back/forward/reload/stop, zoom, fullscreen, persistent cookies, and recently opened sites.
- **Exclusive Audio Playback Coordination**: Automatically pauses local music or video when Web Player media starts playing, and pauses Web Player media when local music or video starts — only one audio source plays at a time.
- **Local Media Import**: Import individual files, multiple files, or entire folders with drag-and-drop, SHA-256 duplicate detection, metadata/artwork extraction, and missing-file verification.
- **Favourites & Recently Played**: Like songs or videos and jump back into recently played media or continue-watching/listening from the Home dashboard.
- **Lyrics & Equalizer**: Synced `.lrc` and manual lyrics with click-to-seek and full-screen mode, plus a 10-band Web Audio equalizer with built-in and custom presets.
- **Modern Desktop Interface**: Dark Spotify-inspired UI with Mini Player, system tray integration, global media keys, and desktop notifications.

---

## Installation (Windows 10 / 11 x64)

### Recommended: Windows Installer

1. Open the [SONORA GitHub repository](https://github.com/lahiru-ai/SONORA).
2. Click **Releases** on the right side of the page.
3. Download **`SONORA-1.0.0-Setup.exe`**.
4. Double-click `SONORA-1.0.0-Setup.exe`.
5. Follow the installation wizard (you can choose the install folder and Desktop/Start Menu shortcuts).
6. Launch **SONORA** from the Start Menu or Desktop shortcut.

No Node.js, npm, Python, or developer tools are needed.

### Alternative: Portable ZIP

1. Download **`SONORA-1.0.0-win-x64.zip`** from the [Releases](https://github.com/lahiru-ai/SONORA/releases) page.
2. Right-click the ZIP file, choose **Extract All...**, and extract it to a normal folder (do not run directly from inside the ZIP).
3. Open the extracted folder and run **`SONORA.exe`**.

### Verify Download Integrity (Optional)

Compare the SHA-256 hash of your downloaded file against `SHA256SUMS.txt` from the release:

```powershell
Get-FileHash .\SONORA-1.0.0-Setup.exe -Algorithm SHA256
Get-FileHash .\SONORA-1.0.0-win-x64.zip -Algorithm SHA256
```

---

## System Requirements

- **OS:** Windows 10 or Windows 11 (64-bit x64)
- **RAM:** 4 GB minimum (8 GB recommended for large libraries and video playback)
- **Disk Space:** ~325 MB for the installed application, plus space for your local media and artwork cache
- **Optional:** [FFmpeg](https://ffmpeg.org/) (`ffmpeg.exe` / `ffprobe.exe`) for video thumbnails, extended video metadata, and converting unsupported video formats to MP4
- **Network:** Required only for the built-in Web Player; all local music and video features work completely offline

---

## Technology Stack

- **Desktop Shell:** Electron 34.5.8
- **Frontend:** React 19, TypeScript 5.7, Tailwind CSS 4, Zustand 5, Lucide Icons, Vite 7
- **Database:** SQLite via `better-sqlite3` (versioned schema migrations with automatic pre-migration backups)
- **Audio & Metadata:** Web Audio API, `music-metadata`, optional FFmpeg/ffprobe

---

## Installation Troubleshooting

- **Windows SmartScreen ("Windows protected your PC" / "Unknown publisher"):**  
  SONORA 1.0.0 executables are currently **unsigned** (no commercial Authenticode certificate). If you downloaded the file from the official GitHub Releases page and verified its SHA-256 checksum, click **More info** → **Run anyway**.
- **Smart App Control:**  
  On Windows 11 systems with Smart App Control in strict enforcement mode, unsigned executables may be blocked by Windows. SONORA does not bypass or disable Windows security protections.
- **Uninstalling:**  
  Uninstall via **Settings → Apps → Installed apps → SONORA**. Your local library database and settings in `%APPDATA%\sonora` are preserved during upgrades and uninstallation.

---

## Known Limitations

- **No media downloading:** SONORA is a playback-first application; site-initiated downloads in the Web Player are blocked.
- **Web Player codec & DRM support:** Playback in the Web Player depends on Chromium's supported codecs and each website's player. DRM-protected services or sites that block embedding may require opening in your default browser (use **Open Externally**).
- **Non-HTML5 web audio:** Websites using Web Audio API synthesis without `<audio>`/`<video>` elements cannot be paused automatically by the audio coordinator; SONORA notifies you if a site's audio cannot be paused via standard HTML5 controls.
- **Local video codecs:** Some MKV/MOV codecs are not natively supported by Chromium; use the built-in **Convert to Compatible MP4 (FFmpeg)** button when FFmpeg is configured.
- **No auto-updater:** Check the GitHub Releases page for future updates and run the new installer over your existing installation.

---

## Changelog & License

- See [CHANGELOG.md](CHANGELOG.md) for the full release notes.
- Licensed under the [MIT License](LICENSE).

## Support & Issue Reporting

If you encounter a bug or have a feature request, please open an issue on the [GitHub Issues](https://github.com/lahiru-ai/SONORA/issues) page with your Windows version and steps to reproduce.
