// Toast is only supported inside its Docker container (see README.md).
if (process.env.TOAST_DOCKER !== '1') {
  console.error('[toast] Toast only runs in Docker. Use: docker compose up -d --build');
  process.exit(1);
}

const { createBot } = require('./bot');
const { startDashboard } = require('./dashboard/server');
const { importLegacyJson } = require('./bot/services/importLegacy');

for (const name of ['DISCORD_TOKEN', 'CLIENT_ID', 'CLIENT_SECRET']) {
  if (!process.env[name]) {
    console.error(`[toast] Missing ${name}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
}

// One server's failure must not take the bot down for every other server.
process.on('unhandledRejection', err => console.error('[toast] Unhandled rejection:', err));

importLegacyJson();

const client = createBot();
client.once('clientReady', () => startDashboard(client));
client.login(process.env.DISCORD_TOKEN).catch(err => {
  console.error('[toast] Login failed:', err.message);
  process.exit(1);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await client.destroy();
    process.exit(0);
  });
}
