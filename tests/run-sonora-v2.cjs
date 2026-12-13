/**
 * Runs the two-phase SONORA 2.0 Electron end-to-end suite with a shared,
 * disposable userData directory. Phase 1 exercises the app; phase 2 verifies
 * that library, playback position, recent-site and cookie state survive a
 * full application restart.
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const electronExe = require('electron');
const appDir = path.join(__dirname, 'sonora-v2-app');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-v2-e2e-'));
const userData = path.join(temp, 'userdata');
const phase1Path = path.join(temp, 'phase1.json');
const phase2Path = path.join(temp, 'phase2.json');
const combinedPath = path.join(__dirname, 'sonora-v2-results.json');

function runPhase(phase, resultPath) {
  const result = spawnSync(electronExe, [appDir], {
    cwd: root,
    timeout: 120000,
    windowsHide: true,
    encoding: 'utf-8',
    env: {
      ...process.env,
      SONORA_V2_PHASE: phase,
      SONORA_V2_USERDATA: userData,
      SONORA_V2_TEMP: temp,
      SONORA_V2_PHASE_RESULT: resultPath,
    },
  });

  const output = [result.stdout || '', result.stderr || ''].join('\n').trim();
  if (output) console.log(output);

  if (!fs.existsSync(resultPath)) {
    throw new Error(
      `Phase ${phase} did not write ${resultPath} (exit ${result.status}): ${result.error?.message || ''}`
    );
  }
  return JSON.parse(fs.readFileSync(resultPath, 'utf8'));
}

try {
  const phase1 = runPhase('app', phase1Path);
  const phase2 = runPhase('restart', phase2Path);
  const results = [...(phase1.results || []), ...(phase2.results || [])];
  const payload = {
    runtime: phase1.runtime,
    generatedAt: new Date().toISOString(),
    temp,
    passed: results.filter((entry) => entry.passed).length,
    failed: results.filter((entry) => !entry.passed).length,
    results,
    phase1Errors: phase1.errors || [],
    phase2Errors: phase2.errors || [],
  };
  fs.writeFileSync(combinedPath, JSON.stringify(payload, null, 2));
  console.log(`\nSONORA_V2_RESULTS=${combinedPath}`);
  console.log(`Passed: ${payload.passed}, Failed: ${payload.failed}`);
  for (const entry of results) {
    console.log(`${entry.passed ? 'PASS' : 'FAIL'}  ${entry.name}${entry.detail ? ` — ${entry.detail}` : ''}`);
  }
  process.exitCode = payload.failed > 0 ? 1 : 0;
} catch (error) {
  fs.writeFileSync(
    combinedPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        temp,
        passed: 0,
        failed: 1,
        results: [{ name: 'Harness', passed: false, detail: error.stack || String(error) }],
      },
      null,
      2
    )
  );
  console.error(error);
  process.exitCode = 1;
}
