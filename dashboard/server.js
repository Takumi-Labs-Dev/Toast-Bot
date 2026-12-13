const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const rateLimit = require('express-rate-limit');
const { PermissionFlagsBits, OAuth2Scopes } = require('discord.js');

const db = require('../bot/services/db');
const storage = require('../bot/services/storage');
const { getAutomodConfig, normalizeConfig } = require('../bot/automod/config');
const { authRoutes, canManage } = require('./lib/auth');
const SqliteStore = require('./lib/sessionStore');

const PUBLIC = path.join(__dirname, 'public');

function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('session_secret', ?)")
    .run(crypto.randomBytes(32).toString('hex'));
  return db.prepare("SELECT value FROM meta WHERE key = 'session_secret'").get().value;
}

function inviteUrl(client) {
  const P = PermissionFlagsBits;
  return client.generateInvite({
    scopes: [OAuth2Scopes.Bot, OAuth2Scopes.ApplicationsCommands],
    permissions: [
      P.ViewChannel, P.SendMessages, P.EmbedLinks, P.ReadMessageHistory, P.ManageMessages,
      P.KickMembers, P.BanMembers, P.ModerateMembers, P.ManageChannels, P.ManageRoles,
    ],
  });
}

const sortedCases = guildId =>
  storage.loadCases(guildId).cases.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

function createApp(client) {
  const baseUrl = (process.env.DASHBOARD_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const { origin, protocol } = new URL(baseUrl);
  const https = protocol === 'https:';

  const app = express();
  if (https) app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.set({ 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' });
    next();
  });
  app.use(express.json({ limit: '100kb' }));
  app.use(session({
    store: new SqliteStore(),
    secret: sessionSecret(),
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 8, httpOnly: true, secure: https, sameSite: 'lax' },
  }));
  app.use(express.static(PUBLIC, { index: false }));

  authRoutes(app, { baseUrl, limiter: rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }) });

  // ── PAGE ROUTES ─────────────────────────────────────────────────
  const pages = { '/': 'index', '/servers': 'servers', '/cases': 'cases', '/warnings': 'warnings',
                  '/logs': 'logs', '/stats': 'stats', '/automod': 'automod' };
  for (const [route, page] of Object.entries(pages)) {
    app.get(route, (req, res) => {
      if (!req.session.user) return res.redirect('/login.html');
      res.sendFile(path.join(PUBLIC, `${page}.html`));
    });
  }

  // ── API ─────────────────────────────────────────────────────────
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!req.session.user) return res.status(401).json({ error: 'Not logged in' });
    // Blocks other websites from making changes with a visitor's cookie.
    if (req.method !== 'GET' && req.get('origin') !== origin) {
      return res.status(403).json({ error: `Open the dashboard at ${baseUrl}` });
    }
    next();
  });

  app.get('/api/me', async (req, res) => {
    const servers = [];
    for (const id of req.session.guildIds) {
      if (!(await canManage(client, req.session.user.id, id))) continue;
      const guild = client.guilds.cache.get(id);
      servers.push({ id, name: guild.name, icon: guild.iconURL(), memberCount: guild.memberCount });
    }
    res.json({ user: req.session.user, servers, inviteUrl: inviteUrl(client) });
  });

  // Everything below is limited to one server the visitor can manage.
  const api = express.Router({ mergeParams: true });
  app.use('/api/guilds/:guildId', async (req, res, next) => {
    const { guildId } = req.params;
    const allowed = req.session.guildIds.includes(guildId)
      && await canManage(client, req.session.user.id, guildId);
    if (!allowed) return res.status(403).json({ error: 'You cannot manage that server' });
    req.guildId = guildId;
    next();
  }, api);

  api.get('/', (req, res) => {
    const guild = client.guilds.cache.get(req.guildId);
    res.json({
      id: guild.id,
      name: guild.name,
      icon: guild.iconURL(),
      memberCount: guild.memberCount,
      uptime: client.uptime,
    });
  });

  api.get('/overview', (req, res) => {
    const allCases = sortedCases(req.guildId);
    const counts = { ban: 0, kick: 0, mute: 0, warn: 0, unmute: 0, clearwarnings: 0 };
    const byDate = {};
    for (const c of allCases) {
      if (counts[c.type] !== undefined) counts[c.type]++;
      const date = c.timestamp.slice(0, 10);
      byDate[date] = (byDate[date] || 0) + 1;
    }
    const timeline = Object.entries(byDate)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, count]) => ({ date, count }));
    res.json({ counts, recent: allCases.slice(0, 10), timeline });
  });

  api.get('/cases', (req, res) => {
    let cases = sortedCases(req.guildId);
    const type = String(req.query.type || '').toLowerCase();
    const search = String(req.query.search || '').toLowerCase();
    if (type) cases = cases.filter(c => c.type === type);
    if (search) cases = cases.filter(c =>
      c.username.toLowerCase().includes(search) || c.moderatorName.toLowerCase().includes(search));
    res.json({ cases, total: cases.length });
  });

  api.get('/warnings', (req, res) => {
    const search = String(req.query.user || '').toLowerCase().trim();
    if (!search) return res.json({ found: false });

    const warnings = storage.loadWarnings(req.guildId);
    const matches = new Map();
    for (const c of storage.loadCases(req.guildId).cases) {
      if (warnings[c.userId] && (c.userId === search || c.username.toLowerCase().includes(search))) {
        matches.set(c.userId, c.username);
      }
    }
    if (!matches.size) return res.json({ found: false });

    const results = [...matches.keys()]
      .flatMap(id => warnings[id].warnings || [])
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    res.json({ found: true, username: [...matches.values()].join(', '), total: results.length, warnings: results });
  });

  api.get('/logs', (req, res) => {
    let logs = storage.getLogs(req.guildId);
    const type = String(req.query.type || '');
    if (type) logs = logs.filter(l => l.type.toLowerCase() === type.toLowerCase());
    res.json({ logs, total: logs.length });
  });

  api.get('/stats', (req, res) => {
    const allCases = sortedCases(req.guildId);

    const typeCounts = { ban: 0, kick: 0, mute: 0, warn: 0, unmute: 0, clearwarnings: 0 };
    for (const c of allCases) {
      if (typeCounts[c.type] !== undefined) typeCounts[c.type]++;
    }

    const now      = new Date();
    const day30ago = new Date(now - 30 * 24 * 60 * 60 * 1000);
    const byDate   = {};

    for (let d = new Date(day30ago); d <= now; d.setDate(d.getDate() + 1)) {
      byDate[d.toISOString().slice(0, 10)] = 0;
    }

    for (const c of allCases) {
      const date = c.timestamp.slice(0, 10);
      if (byDate[date] !== undefined) byDate[date]++;
    }

    const timeline = Object.entries(byDate).map(([date, count]) => ({ date, count }));

    const warnCounts = {};
    for (const c of allCases) {
      if (c.type === 'warn') {
        warnCounts[c.username] = (warnCounts[c.username] || 0) + 1;
      }
    }

    const mostWarned = Object.entries(warnCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([username, count]) => ({ username, count }));

    const modCounts = {};
    for (const c of allCases) {
      modCounts[c.moderatorName] = (modCounts[c.moderatorName] || 0) + 1;
    }

    const topMods = Object.entries(modCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));

    const now2     = new Date();
    const weekAgo  = new Date(now2 - 7  * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now2 - 30 * 24 * 60 * 60 * 1000);

    const thisWeek  = allCases.filter(c => new Date(c.timestamp) >= weekAgo).length;
    const thisMonth = allCases.filter(c => new Date(c.timestamp) >= monthAgo).length;
    const allTime   = allCases.length;

    res.json({
      typeCounts,
      timeline,
      mostWarned,
      topMods,
      summary: { thisWeek, thisMonth, allTime }
    });
  });

  // ── AUTOMOD ─────────────────────────────────────────────────────
  function saveAutomod(guildId, change) {
    const config = storage.loadConfig(guildId);
    config.automod = normalizeConfig(change(getAutomodConfig(guildId)));
    storage.saveConfig(guildId, config);
    return config.automod;
  }

  api.get('/automod', (req, res) => res.json(getAutomodConfig(req.guildId)));

  api.post('/automod', (req, res) => {
    const updates = req.body || {};
    // Merge one level deep: each section keeps the settings the page does not show.
    const config = saveAutomod(req.guildId, current => {
      const next = { ...current };
      for (const key of Object.keys(current)) {
        if (!(key in updates)) continue;
        const section = current[key];
        next[key] = section && typeof section === 'object' ? { ...section, ...updates[key] } : updates[key];
      }
      return next;
    });
    res.json({ success: true, config });
  });

  api.post('/automod/banned-words', (req, res) => {
    const { action, word } = req.body || {};
    if (action === 'add' && word?.matchType === 'regex' && process.env.ALLOW_REGEX !== 'true') {
      return res.json({ success: false, error: 'Regex rules are turned off on this bot' });
    }
    const config = saveAutomod(req.guildId, current => {
      const list = current.bannedWords.words;
      if (action === 'add' && word) list.push(word);
      if (action === 'remove') current.bannedWords.words = list.filter(w => w.word !== word);
      return current;
    });
    res.json({ success: true, words: config.bannedWords.words });
  });

  // ── DELETE ──────────────────────────────────────────────────────
  api.delete('/cases', (req, res) => {
    const data = storage.loadCases(req.guildId);
    data.cases = [];
    storage.saveCases(req.guildId, data);
    res.json({ success: true });
  });

  api.delete('/cases/:caseId', (req, res) => {
    const data = storage.loadCases(req.guildId);
    const before = data.cases.length;
    data.cases = data.cases.filter(c => String(c.caseId) !== req.params.caseId);
    if (data.cases.length === before) return res.json({ success: false, error: 'Case not found' });
    storage.saveCases(req.guildId, data);
    res.json({ success: true });
  });

  api.delete('/logs', (req, res) => {
    storage.clearLogs(req.guildId);
    res.json({ success: true });
  });

  api.delete('/logs/:id', (req, res) => {
    const success = storage.deleteLog(req.guildId, Number(req.params.id) || 0);
    res.json(success ? { success } : { success, error: 'Log not found' });
  });

  return app;
}

function startDashboard(client) {
  const port = Number(process.env.PORT) || 3000;
  return createApp(client).listen(port, process.env.TOAST_DOCKER === '1' ? '0.0.0.0' : '127.0.0.1', () => {
    console.log(`🍞 ¦ Toast Dashboard listening on port ${port}`);
  });
}

module.exports = { createApp, startDashboard };
