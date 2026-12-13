// One-time import of the old JSON files. Put them in <data dir>/import/ and restart.
const fs = require('fs');
const path = require('path');
const db = require('./db');
const storage = require('./storage');

const dataDir = process.env.TOAST_DATA_DIR || path.join(__dirname, '..', '..', 'data');

function importLegacyJson(dir = path.join(dataDir, 'import')) {
  const done = db.prepare('SELECT 1 FROM meta WHERE key = ?');
  const mark = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
  const savers = {
    config: storage.saveConfig,
    cases: storage.saveCases,
    warnings: storage.saveWarnings,
    logs: (guildId, entries) => {
      for (const e of [...entries].reverse()) storage.addLog(guildId, e.type, e.data, e.timestamp);
    },
  };

  for (const [name, save] of Object.entries(savers)) {
    const file = path.join(dir, `${name}.json`);
    const key = `imported:${name}`;
    if (!fs.existsSync(file) || done.get(key)) continue;

    try {
      const content = JSON.parse(fs.readFileSync(file, 'utf8'));
      db.exec('BEGIN');
      for (const [guildId, value] of Object.entries(content)) save(guildId, value);
      mark.run(key, new Date().toISOString());
      db.exec('COMMIT');
      console.log(`[import] Imported ${name}.json`);
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK');
      console.error(`[import] Could not import ${name}.json:`, error.message);
    }
  }
}

module.exports = { importLegacyJson };
