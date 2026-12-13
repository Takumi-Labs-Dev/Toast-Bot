// "Log in with Discord" plus the per-server permission check.
const crypto = require('crypto');
const { PermissionFlagsBits } = require('discord.js');

const API = 'https://discord.com/api/v10';
const MANAGE = PermissionFlagsBits.Administrator | PermissionFlagsBits.ManageGuild;

function authRoutes(app, { baseUrl, limiter }) {
  const redirectUri = `${baseUrl}/auth/callback`;

  app.get('/auth/login', limiter, (req, res) => {
    req.session.state = crypto.randomBytes(16).toString('hex');
    const query = new URLSearchParams({
      client_id: process.env.CLIENT_ID,
      response_type: 'code',
      redirect_uri: redirectUri,
      scope: 'identify guilds',
      state: req.session.state,
    });
    res.redirect(`https://discord.com/oauth2/authorize?${query}`);
  });

  app.get('/auth/callback', limiter, async (req, res) => {
    const { code, state } = req.query;
    if (typeof code !== 'string' || !state || state !== req.session.state) {
      return res.redirect('/login.html?error=1');
    }

    try {
      const token = await getJson(`${API}/oauth2/token`, {
        method: 'POST',
        body: new URLSearchParams({
          client_id: process.env.CLIENT_ID,
          client_secret: process.env.CLIENT_SECRET,
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
        }),
      });
      const headers = { Authorization: `Bearer ${token.access_token}` };
      const user = await getJson(`${API}/users/@me`, { headers });
      const guilds = await getJson(`${API}/users/@me/guilds`, { headers });

      // New session ID on login. The access token is deliberately not stored.
      req.session.regenerate(err => {
        if (err) return res.redirect('/login.html?error=1');
        req.session.user = { id: user.id, username: user.username };
        req.session.guildIds = guilds
          .filter(g => g.owner || (BigInt(g.permissions) & MANAGE) !== 0n)
          .map(g => g.id);
        res.redirect('/servers');
      });
    } catch (error) {
      console.error('[auth] Discord login failed:', error.message);
      res.redirect('/login.html?error=1');
    }
  });

  app.get('/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/login.html'));
  });
}

async function getJson(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`${new URL(url).pathname} returned ${res.status}`);
  return res.json();
}

/** Checked live against the bot, so removing someone's role locks them out at once. */
async function canManage(client, userId, guildId) {
  const guild = client.guilds.cache.get(guildId);
  if (!guild) return false;
  const member = await guild.members.fetch(userId).catch(() => null);
  return Boolean(member?.permissions.has(PermissionFlagsBits.ManageGuild));
}

module.exports = { authRoutes, canManage };
