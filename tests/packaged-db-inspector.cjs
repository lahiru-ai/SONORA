const { app } = require('electron');
const Database = require('better-sqlite3');

const dbPath = process.env.SONORA_DB_PATH;
if (!dbPath) {
  console.error('SONORA_DB_PATH is required');
  app.exit(2);
}

app.whenReady().then(() => {
  let db;
  try {
    db = new Database(dbPath, { readonly: true, fileMustExist: true });
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((row) => row.name);
    const version = db
      .prepare('SELECT MAX(version) AS version FROM schema_migrations')
      .get().version;
    const count = (table) => db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;
    const inspection = {
      version,
      tables,
      counts: {
        tracks: count('tracks'),
        play_history: count('play_history'),
        import_history: count('import_history'),
        favorites: count('favorites'),
        playlists: count('playlists'),
      },
      hasDownloadTables:
        tables.includes('download_history') || tables.includes('external_downloader_tools'),
    };
    console.log(`DB_INSPECTION=${JSON.stringify(inspection)}`);
  } catch (error) {
    console.error(error.stack || String(error));
    process.exitCode = 1;
  } finally {
    if (db) db.close();
    app.exit(process.exitCode || 0);
  }
});
