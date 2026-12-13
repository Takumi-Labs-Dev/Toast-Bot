const session = require('express-session');
const db = require('../../bot/services/db');

class SqliteStore extends session.Store {
  constructor() {
    super();
    const prune = () => db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
    prune();
    setInterval(prune, 3600000).unref();
  }

  get(sid, done) {
    const row = db.prepare('SELECT json FROM sessions WHERE sid = ? AND expires > ?').get(sid, Date.now());
    done(null, row ? JSON.parse(row.json) : null);
  }

  set(sid, data, done) {
    const expires = new Date(data.cookie.expires || Date.now() + 28800000).getTime();
    db.prepare('INSERT OR REPLACE INTO sessions (sid, json, expires) VALUES (?, ?, ?)')
      .run(sid, JSON.stringify(data), expires);
    done?.();
  }

  destroy(sid, done) {
    db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
    done?.();
  }
}

module.exports = SqliteStore;
