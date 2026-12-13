const { app } = require('electron');
const fs = require('fs');
const path = require('path');

app.whenReady().then(async () => {
  const out = path.join(__dirname, 'electron-database-results.json');
  const runtime = {
    electron: process.versions.electron,
    node: process.versions.node,
    abi: process.versions.modules,
  };
  try {
    if (runtime.abi !== '132') throw new Error(`Expected Electron ABI 132, got ${runtime.abi}`);
    const { startVitest } = require('vitest/node');
    await startVitest('test', ['tests/database.test.ts'], {
      root: process.cwd(),
      run: true,
      pool: 'threads',
      minWorkers: 1,
      maxWorkers: 1,
      reporter: 'verbose',
    });
    fs.writeFileSync(out, JSON.stringify({ runtime, exitCode: process.exitCode || 0 }, null, 2));
    app.exit(process.exitCode || 0);
  } catch (error) {
    fs.writeFileSync(out, JSON.stringify({ runtime, error: error.stack || String(error) }, null, 2));
    console.error(error);
    app.exit(1);
  }
});
