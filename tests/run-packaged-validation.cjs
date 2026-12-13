const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const zip =
  process.env.SONORA_PACKAGED_ZIP ||
  (() => {
    const dir = path.join(root, 'release');
    const candidates = fs
      .readdirSync(dir)
      .filter((name) => name.toLowerCase().endsWith('.zip'))
      .map((name) => path.join(dir, name))
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    return candidates[0];
  })();

if (!zip || !fs.existsSync(zip)) {
  console.error('No release ZIP found. Set SONORA_PACKAGED_ZIP.');
  process.exit(2);
}

const realData = path.join(process.env.APPDATA, 'sonora');
const realDb = path.join(realData, 'sonora.db');
if (!fs.existsSync(realDb)) {
  console.error(`Real user database not found at ${realDb}`);
  process.exit(2);
}

const hashFile = (file) =>
  crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const realDbFiles = ['', '-wal', '-shm']
  .map((suffix) => `${realDb}${suffix}`)
  .filter((file) => fs.existsSync(file));
const hashRealDbSet = () =>
  realDbFiles.map((file) => `${path.basename(file)}=${hashFile(file)}`).join(',');
const realHashBefore = hashRealDbSet();

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-packaged-'));
const extractDir = path.join(temp, 'app');
const userData = path.join(temp, 'userdata');
const appData = path.join(temp, 'appdata');
fs.mkdirSync(extractDir, { recursive: true });
fs.mkdirSync(userData, { recursive: true });
fs.mkdirSync(appData, { recursive: true });

console.log(`Packaged validation temp: ${temp}`);
console.log(`Using ZIP: ${zip}`);
spawnSync(
  'powershell.exe',
  [
    '-NoProfile',
    '-Command',
    `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
  ],
  { stdio: 'inherit', timeout: 180000 }
);

function findFile(dir, name) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findFile(full, name);
      if (found) return found;
    } else if (entry.name.toLowerCase() === name.toLowerCase()) {
      return full;
    }
  }
  return null;
}

const exe = findFile(extractDir, 'SONORA.exe');
if (!exe) {
  console.error('SONORA.exe was not found in the extracted ZIP.');
  process.exit(1);
}

for (const suffix of ['', '-wal', '-shm']) {
  const source = `${realDb}${suffix}`;
  if (fs.existsSync(source)) {
    fs.copyFileSync(source, path.join(userData, `sonora.db${suffix}`));
  }
}

const fixtures = path.join(root, 'tests', 'fixtures-phase2');
const validatorResult = path.join(temp, 'packaged-results.json');
const validation = spawnSync(process.execPath, [path.join(__dirname, 'validate-packaged.cjs')], {
  cwd: root,
  env: {
    ...process.env,
    SONORA_PACKAGED_EXE: exe,
    SONORA_PACKAGED_USERDATA: userData,
    SONORA_PACKAGED_FIXTURES: fixtures,
    SONORA_PACKAGED_RESULT: validatorResult,
  },
  encoding: 'utf-8',
  timeout: 420000,
});
if (validation.stdout) process.stdout.write(validation.stdout);
if (validation.stderr) process.stderr.write(validation.stderr);

let packaged = { passed: 0, failed: 1, results: [] };
if (fs.existsSync(validatorResult)) {
  packaged = JSON.parse(fs.readFileSync(validatorResult, 'utf8'));
}

const electronExe = require('electron');
const inspection = spawnSync(
  electronExe,
  [path.join(__dirname, 'packaged-db-inspector.cjs')],
  {
    cwd: root,
    env: { ...process.env, SONORA_DB_PATH: path.join(userData, 'sonora.db') },
    encoding: 'utf-8',
    timeout: 90000,
  }
);
const inspectionLine = (inspection.stdout || '')
  .split(/\r?\n/)
  .find((line) => line.startsWith('DB_INSPECTION='));
const dbInspection = inspectionLine
  ? JSON.parse(inspectionLine.slice('DB_INSPECTION='.length))
  : null;

const realHashAfter = hashRealDbSet();
const records = [...(packaged.results || [])];
const record = (name, passed, detail = '') =>
  records.push({ name, passed: Boolean(passed), detail });

record(
  'Packaged database is migrated to schema v5',
  dbInspection?.version === 5,
  `schema version=${dbInspection?.version}`
);
record(
  'Packaged database contains no download tables',
  dbInspection && !dbInspection.hasDownloadTables,
  dbInspection ? dbInspection.tables.join(', ') : 'inspection failed'
);
record(
  'Migrated library, history, and import records are preserved',
  dbInspection &&
    dbInspection.counts.tracks >= 7 &&
    dbInspection.counts.play_history >= 5 &&
    dbInspection.counts.import_history >= 8,
  dbInspection ? JSON.stringify(dbInspection.counts) : 'inspection failed'
);
record(
  'Real user database was not modified by release validation',
  realHashBefore === realHashAfter,
  `before={${realHashBefore}} after={${realHashAfter}}`
);

const summary = {
  generatedAt: new Date().toISOString(),
  zip,
  zipBytes: fs.statSync(zip).size,
  temp,
  exe,
  userData,
  passed: records.filter((entry) => entry.passed).length,
  failed: records.filter((entry) => !entry.passed).length,
  results: records,
  dbInspection,
};
const output = path.join(__dirname, 'packaged-validation-results.json');
fs.writeFileSync(output, JSON.stringify(summary, null, 2));
console.log(`PACKAGED_VALIDATION_RESULTS=${output}`);
console.log(`Passed: ${summary.passed}, Failed: ${summary.failed}`);
for (const entry of records) {
  console.log(`${entry.passed ? 'PASS' : 'FAIL'}  ${entry.name}${entry.detail ? ` - ${entry.detail}` : ''}`);
}
process.exitCode = summary.failed > 0 ? 1 : 0;
