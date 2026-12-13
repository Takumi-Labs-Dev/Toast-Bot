const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.TOAST_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'toast-'));
Object.assign(process.env, { CLIENT_ID: '1', CLIENT_SECRET: 's', DASHBOARD_URL: 'http://localhost:3999' });

const { PermissionsBitField, PermissionFlagsBits } = require('discord.js');
const storage = require('../bot/services/storage');
const { createCase } = require('../bot/services/caseManager');
const { createApp } = require('../dashboard/server');
const { normalizeConfig } = require('../bot/automod/config');
const { importLegacyJson } = require('../bot/services/importLegacy');
const { createBot } = require('../bot');

const A = '111', B = '222';
const managers = { [A]: new Set(['alice']), [B]: new Set(['bob']) };

const guild = id => ({
  id, name: `Server ${id}`, memberCount: 5, iconURL: () => null,
  members: { fetch: async userId => ({
    permissions: new PermissionsBitField(managers[id].has(userId) ? PermissionFlagsBits.ManageGuild : 0n),
  }) },
});
const client = { uptime: 1000, guilds: { cache: new Map([[A, guild(A)], [B, guild(B)]]) },
  generateInvite: () => 'https://discord.com/invite-url' };

const realFetch = global.fetch;
let who = 'alice';
global.fetch = async (url, options) => {
  if (!String(url).startsWith('https://discord.com')) return realFetch(url, options);
  const body = String(url).endsWith('/token') ? { access_token: 't' }
    : String(url).endsWith('/guilds') ? [
      // Discord claims both; the live bot check must still decide.
      { id: A, owner: false, permissions: '32' }, { id: B, owner: false, permissions: who === 'bob' ? '32' : '0' },
    ]
    : { id: who, username: who };
  return Response.json(body);
};

const base = 'http://localhost:3999';
let server;
test.before(async () => { server = createApp(client).listen(3999); });
test.after(() => { server.close(); setImmediate(() => process.exit()); });

async function login(user) {
  who = user;
  const start = await realFetch(`${base}/auth/login`, { redirect: 'manual' });
  const cookie = start.headers.get('set-cookie').split(';')[0];
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const done = await realFetch(`${base}/auth/callback?code=x&state=${state}`, { headers: { cookie }, redirect: 'manual' });
  assert.equal(done.headers.get('location'), '/servers');
  return done.headers.get('set-cookie').split(';')[0];
}
const call = (cookie, url, method = 'GET', body, origin = base) => realFetch(base + url, {
  method, redirect: 'manual',
  headers: { cookie, origin, ...(body && { 'content-type': 'application/json' }) },
  body: body && JSON.stringify(body),
});

test('requires login, rejects a forged OAuth state', async () => {
  assert.equal((await call('', '/api/me')).status, 401);
  assert.equal((await call('', '/')).headers.get('location'), '/login.html');
  assert.match((await call('', '/auth/callback?code=x&state=nope')).headers.get('location'), /error=1/);
});

test('each account only reaches its own server', async () => {
  createCase(A, 'warn', 'u1', 'userA', 'm', 'mod', 'secret-a');
  createCase(B, 'warn', 'u2', 'userB', 'm', 'mod', 'secret-b');
  const alice = await login('alice');

  const me = await (await call(alice, '/api/me')).json();
  assert.deepEqual(me.servers.map(s => s.id), [A]);
  const cases = await (await call(alice, `/api/guilds/${A}/cases`)).json();
  assert.deepEqual(cases.cases.map(c => c.reason), ['secret-a']);

  for (const p of ['', '/cases', '/logs', '/stats', '/overview', '/automod', '/warnings?user=userB']) {
    assert.equal((await call(alice, `/api/guilds/${B}${p}`)).status, 403, p);
  }
  assert.equal((await call(alice, `/api/guilds/${B}/cases`, 'DELETE')).status, 403);
  assert.equal(storage.loadCases(B).cases.length, 1);
});

test('losing Manage Server locks the user out immediately', async () => {
  const bob = await login('bob');
  assert.equal((await call(bob, `/api/guilds/${B}/cases`)).status, 200);
  managers[B].delete('bob');
  assert.equal((await call(bob, `/api/guilds/${B}/cases`)).status, 403);
  managers[B].add('bob');
});

test('log deletion is scoped and cross-site writes are blocked', async () => {
  storage.addLog(B, 'messageDelete', { Content: 'b' });
  const { id } = storage.getLogs(B)[0];
  const alice = await login('alice');
  await call(alice, `/api/guilds/${A}/logs/${id}`, 'DELETE');
  assert.equal(storage.getLogs(B).length, 1);
  assert.equal((await call(alice, `/api/guilds/${A}/cases`, 'DELETE', null, 'https://evil.example')).status, 403);
});

test('saving automod keeps arrays, hidden settings and rejects regex', async () => {
  const alice = await login('alice');
  const url = `/api/guilds/${A}/automod`;
  await call(alice, `${url}/banned-words`, 'POST', { action: 'add', word: { word: 'bad', actions: ['delete'] } });
  const regex = await (await call(alice, `${url}/banned-words`, 'POST',
    { action: 'add', word: { word: '(a+)+$', matchType: 'regex' } })).json();
  assert.equal(regex.success, false);
  await call(alice, url, 'POST', { enabled: true, bannedWords: { enabled: true }, spam: { actions: ['delete', 'warn'] } });
  const saved = await (await call(alice, url)).json();
  assert.deepEqual(saved.spam.actions, ['delete', 'warn']);
  assert.equal(saved.bannedWords.words[0].word, 'bad');
  assert.equal(saved.warningEscalation.rules.length, 2);
});

test('repairs the broken array shape and imports version 1 files once', () => {
  assert.deepEqual(normalizeConfig({ spam: { actions: { 0: 'delete', 1: 'mute' } } }).spam.actions, ['delete', 'mute']);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'old-'));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ 333: { logChannelId: '9' } }));
  fs.writeFileSync(path.join(dir, 'logs.json'), JSON.stringify({ 333: [{ type: 'x', timestamp: 't', data: {} }] }));
  importLegacyJson(dir);
  importLegacyJson(dir);
  assert.equal(storage.loadConfig('333').logChannelId, '9');
  assert.equal(storage.getLogs('333').length, 1);
});

test('bot loads commands, and automod and anti-raid run end to end', async () => {
  const bot = createBot();
  assert.equal(bot.commands.size, 9);
  bot.commands.forEach(c => c.data.toJSON());

  storage.saveConfig('444', { automod: normalizeConfig({
    enabled: true,
    bannedWords: { enabled: true, words: [{ word: 'bad' }] },
    antiRaid: { enabled: true, threshold: 2 },
  }) });
  const fake = { user: { id: 'bot', username: 'Toast', displayAvatarURL: () => 'https://x/a.png' } };
  let deleted = false;
  await require('../bot/automod/handler').handleMessage({
    guild: {}, guildId: '444', channelId: 'c', content: 'a bad word', author: { id: 'u', username: 'u' },
    delete: async () => { deleted = true; },
  }, fake);
  assert.ok(deleted);

  const onJoin = require('../bot/events/guildMemberAdd');
  const member = { user: { id: 'u', username: 'u', createdTimestamp: 0 },
    guild: { id: '444', memberCount: 2, channels: { cache: new Map() } } };
  member.guild.channels.cache.filter = () => new Map();
  await onJoin.execute(member, fake);
  await onJoin.execute(member, fake);
  assert.ok(storage.getLogs('444').some(l => l.type === 'antiRaid'));
});
