/**
 * Runs the Electron SQLite database test suite with a hard timeout and
 * entry-point verification so a missing or hanging Electron process cannot
 * block the test suite indefinitely.
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const electronExe = require('electron');
const appDir = path.join(__dirname, 'phase2-electron-db-app');
const entryPoint = path.join(__dirname, 'electron-database-suite.cjs');

if (!fs.existsSync(entryPoint)) {
  console.error(`Missing Electron database test entry point: ${entryPoint}`);
  process.exit(1);
}

const result = spawnSync(electronExe, [appDir], {
  cwd: root,
  timeout: 60000,
  windowsHide: true,
  stdio: 'inherit',
});

if (result.error) {
  console.error('Electron database test runner error:', result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
