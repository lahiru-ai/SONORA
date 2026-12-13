import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { MIGRATIONS } from './schema';

let dbInstance: Database.Database | null = null;
let dbFilePath: string = '';

export function initDatabase(userDataDir: string): Database.Database {
  if (dbInstance) {
    return dbInstance;
  }

  fs.mkdirSync(userDataDir, { recursive: true });
  dbFilePath = path.join(userDataDir, 'sonora.db');

  dbInstance = new Database(dbFilePath);
  dbInstance.pragma('journal_mode = WAL');
  dbInstance.pragma('foreign_keys = ON');
  dbInstance.pragma('synchronous = NORMAL');

  runMigrations(dbInstance, userDataDir);
  return dbInstance;
}

export function getDatabase(): Database.Database {
  if (!dbInstance) {
    throw new Error('Database has not been initialized. Call initDatabase first.');
  }
  return dbInstance;
}

export function getDatabasePath(): string {
  return dbFilePath;
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function runMigrations(db: Database.Database, userDataDir: string): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const appliedRows = db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>;
  const appliedVersions = new Set(appliedRows.map((r) => r.version));
  const pending = MIGRATIONS.filter((migration) => !appliedVersions.has(migration.version));

  // Never touch an existing database without first keeping a restorable copy of
  // the exact pre-migration state. New/empty databases do not need a backup.
  if (appliedVersions.size > 0 && pending.length > 0) {
    backupBeforeMigration(db, userDataDir, pending[0].version);
  }

  for (const migration of pending) {
    const tx = db.transaction(() => {
      db.exec(migration.up);
      db.prepare('INSERT INTO schema_migrations (version, name) VALUES (?, ?)').run(
        migration.version,
        migration.name
      );
    });
    tx();
  }
}

function backupBeforeMigration(db: Database.Database, userDataDir: string, nextVersion: number): void {
  const backupDir = path.join(userDataDir, 'backups');
  fs.mkdirSync(backupDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const destination = path.join(backupDir, `sonora-before-v${nextVersion}-${stamp}.db`);

  // VACUUM INTO is transactional and produces a consistent SQLite snapshot
  // without requiring a second connection or async work inside startup.
  db.prepare('VACUUM INTO ?').run(destination);

  // Keep the most recent 10 pre-migration snapshots.
  try {
    const backups = fs
      .readdirSync(backupDir)
      .filter((name) => name.startsWith('sonora-before-v') && name.endsWith('.db'))
      .sort();
    for (const old of backups.slice(0, Math.max(0, backups.length - 10))) {
      fs.unlinkSync(path.join(backupDir, old));
    }
  } catch {
    // Retention cleanup is best-effort; the new backup already exists.
  }
}

export async function backupDatabase(destinationPath: string): Promise<void> {
  const db = getDatabase();
  fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
  await db.backup(destinationPath);
}

export function restoreDatabase(sourcePath: string, userDataDir: string): Database.Database {
  if (!fs.existsSync(sourcePath)) {
    throw new Error('Backup file does not exist.');
  }

  // Validate backup file is a valid SQLite database with tracks table
  const testDb = new Database(sourcePath, { readonly: true });
  try {
    const tableCheck = testDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tracks'")
      .get();
    if (!tableCheck) {
      throw new Error('Selected file is not a valid SONORA database backup.');
    }
  } finally {
    testDb.close();
  }

  closeDatabase();
  const targetPath = path.join(userDataDir, 'sonora.db');
  const walPath = `${targetPath}-wal`;
  const shmPath = `${targetPath}-shm`;
  if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
  if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath);

  fs.copyFileSync(sourcePath, targetPath);
  return initDatabase(userDataDir);
}
