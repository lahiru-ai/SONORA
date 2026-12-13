# SONORA 1.0.0 — Cleanup Plan

**Date:** 2026-12-13  
**Project:** `D:\sonora`

## 1. Pre-Cleanup Backup
- Full source backup created in scratch directory (`backup-pre-1.0.0`).
- Real user data in `%APPDATA%\sonora` is untouched and never modified during tests.

## 2. Files & Directories to Remove (Confirmed Obsolete)
| Path | Reason |
|------|--------|
| `release/` | Obsolete 1.0.0-era build outputs (`SONORA-1.0.0-win.zip`, `SONORA-Portable.exe`, `win-unpacked`) |
| `release-v2.0.0/` | Obsolete internal `2.0.0` build outputs (`SONORA-2.0.0-*`, `win-unpacked`) |
| `tests/electron-database-results.json` | Generated test output |
| `tests/packaged-validation-results.json` | Generated test output |
| `tests/sonora-v2-results.json` | Generated test output |
| `AUDIT_INITIAL_REPORT.md` | Temporary internal 2.0.1 audit report |
| `AUDIT_FINAL_REPORT.md` | Temporary internal 2.0.1 audit report |
| `AUDIT_TEST_RESULTS.md` | Temporary internal 2.0.1 audit report |
| `BUG_FIX_LOG.md` | Temporary internal 2.0.1 audit report (fixes summarized in `CHANGELOG.md` and `FINAL_RELEASE_REPORT.md`) |

## 3. Files & Tests to Retain
- All `electron/` main, preload, IPC, database (migrations v1–v5 preserved), media, security, and system modules
- All `src/` React components, pages, stores, services, styles, and types
- Essential assets: `build/icon.png`, `scripts/generate-icon.mjs`, `LICENSE`, `SIGNING.md`
- Essential tests:
  - `tests/audioCoordinator.test.ts` (exclusive audio coordination unit tests)
  - `tests/utils.test.ts` (URL & formatting utility tests)
  - `tests/database.test.ts`, `tests/electron-database-suite.cjs`, & `tests/phase2-electron-db-app/` (SQLite schema, migration, repository tests under Electron ABI 132)
  - `tests/run-sonora-v2.cjs`, `tests/electron-v2.cjs`, `tests/sonora-v2-app/` (full Electron E2E suite)
  - `tests/run-packaged-validation.cjs`, `tests/validate-packaged.cjs`, `tests/packaged-db-inspector.cjs` (packaged build validator)
  - `tests/fixtures-phase2/` (`test.mp3`, `test.mp4`, `test.webm`)

## 4. Optimization & Configuration Updates
- Tighten `index.html` Content-Security-Policy by removing unused `youtube.com`, `ytimg.com`, and `noembed.com` origins.
- Configure `electron-builder.yml` to output clean `1.0.0` artifacts (`SONORA-1.0.0-Setup.exe` and `SONORA-1.0.0-win-x64.zip`) into `release/` (dropping redundant `portable` target to reduce build/release bloat, or keeping primary Setup + ZIP as specified).
- Add `.gitignore` excluding `node_modules/`, `dist/`, `dist-electron/`, `release/`, `release-v2.0.0/`, `*.db`, `*.log`, `.env*`, and generated test result JSONs.
