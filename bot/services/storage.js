// Every read and write is scoped to one guild, so servers never see each other's data.
const db = require('./db');

const MAX_LOGS_PER_GUILD = 500;

const selectDoc = db.prepare('SELECT json FROM docs WHERE kind = ? AND guild_id = ?');
const upsertDoc = db.prepare(`
  INSERT INTO docs (kind, guild_id, json) VALUES (?, ?, ?)
  ON CONFLICT (kind, guild_id) DO UPDATE SET json = excluded.json
`);

function read(kind, guildId, fallback) {
  const row = selectDoc.get(kind, guildId);
  return row ? JSON.parse(row.json) : fallback;
}

function write(kind, guildId, data) {
  upsertDoc.run(kind, guildId, JSON.stringify(data));
}

const loadCases    = guildId => read('cases', guildId, { caseCounter: 0, cases: [] });
const saveCases    = (guildId, data) => write('cases', guildId, data);
const loadWarnings = guildId => read('warnings', guildId, {});
const saveWarnings = (guildId, data) => write('warnings', guildId, data);
const loadConfig   = guildId => read('config', guildId, {});
const saveConfig   = (guildId, data) => write('config', guildId, data);

const insertLog = db.prepare('INSERT INTO logs (guild_id, type, timestamp, data) VALUES (?, ?, ?, ?)');
const trimLogs = db.prepare(`
  DELETE FROM logs WHERE guild_id = ? AND id NOT IN
  (SELECT id FROM logs WHERE guild_id = ? ORDER BY id DESC LIMIT ${MAX_LOGS_PER_GUILD})
`);

function addLog(guildId, type, data, timestamp = new Date().toISOString()) {
  insertLog.run(guildId, type, timestamp, JSON.stringify(data));
  trimLogs.run(guildId, guildId);
}

function getLogs(guildId) {
  return db.prepare('SELECT id, type, timestamp, data FROM logs WHERE guild_id = ? ORDER BY id DESC')
    .all(guildId)
    .map(row => ({ id: row.id, type: row.type, timestamp: row.timestamp, data: JSON.parse(row.data) }));
}

const deleteLog = (guildId, id) =>
  db.prepare('DELETE FROM logs WHERE guild_id = ? AND id = ?').run(guildId, id).changes > 0;
const clearLogs = guildId => db.prepare('DELETE FROM logs WHERE guild_id = ?').run(guildId);

module.exports = {
  loadCases, saveCases,
  loadWarnings, saveWarnings,
  loadConfig, saveConfig,
  addLog, getLogs, deleteLog, clearLogs,
};
