# Changelog

All notable changes to SONORA are documented in this file.

## [1.0.0] - 2026-12-13

First official public release of **SONORA** — a unified desktop Music, Video, and Web Player for Windows 10/11 (x64).

### Added

- **Music Player:** Local audio playback (MP3, WAV, FLAC, AAC, M4A, OGG, OPUS), 10-band Web Audio equalizer with presets, synced/manual `.lrc` lyrics, playlists with M3U/M3U8 import/export, favourites, recently played, queue management, and Mini Player.
- **Video Library & Player:** Dedicated video library with thumbnail generation, search/sorting, playback speed (`0.5x`–`2x`), `.vtt`/`.srt` subtitles, fullscreen, resume position persistence, and an optional FFmpeg conversion fallback.
- **Isolated Web Player:** Built on Electron `WebContentsView` with a dedicated persistent session (`persist:sonora-browser`), URL normalization, back/forward/reload/stop, zoom persistence, window & HTML5 fullscreen, and recently opened websites.
- **Exclusive Audio Playback Coordination:** Centralized `AudioCoordinator` ensures only one audio source (Local Music, Local Video, or Web Player) is audible at a time, automatically pausing the previous source while preserving playback position and never auto-resuming paused media.
- **Unified Home Dashboard:** Continue listening/watching, recently played music and videos, recently opened websites, recent imports, and recently added media.
- **Settings & About:** Desktop integration (tray, notifications, startup), duplicate handling preference, FFmpeg path configuration, SQLite backup/restore, and About SONORA (`v1.0.0`).

### Security

- Remote Web Player pages run with `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, and `webSecurity: true`, with no SONORA preload or Node.js globals exposed.
- Only `http:` and `https:` URLs are permitted; `javascript:`, `file:`, and other protocols are blocked.
- Site-initiated downloads are blocked and sensitive permissions (camera, microphone, notifications, geolocation, MIDI) are denied; only HTML5 fullscreen is allowed.
- Local `sonora-media://` protocol restricts access to registered library files and the normalized artwork directory.
- Production dependency audit (`npm audit --omit=dev`) reports 0 vulnerabilities.

### Fixed

- Web Player start page (`about:blank`) no longer gets obscured by the native `WebContentsView` (`setVisible(false)` when no page is loaded).
- Single-instance lock now prevents `app.whenReady()` from running in duplicate instances.
- `MediaStop` global media shortcut now properly stops playback and resets position.
- `duplicateHandling: 'keep_both'` setting is honored during media import.
- Guarded persistent browser session listeners against duplicate registration and added main-process unhandled error logging.
- Added timeout protection (`tests/run-database-tests.cjs`) to the Electron database test runner.

### Release Notes

- **Platform:** Windows 10/11 x64
- **Artifacts:** `SONORA-1.0.0-Setup.exe` (NSIS installer), `SONORA-1.0.0-win-x64.zip` (portable archive), and `SHA256SUMS.txt`.
- **Signing:** Artifacts are currently **unsigned**; Windows SmartScreen may show an Unknown Publisher prompt.
