const { Client, GatewayIntentBits, Collection } = require('discord.js');
const loadCommands = require('./utils/loadCommands');
const loadEvents = require('./utils/loadEvents');

function createBot() {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildModeration,
    ],
    // Configured auto-responses can never ping @everyone or roles.
    allowedMentions: { parse: ['users'] },
  });

  client.commands = new Collection();
  loadCommands(client);
  loadEvents(client);
  return client;
}

module.exports = { createBot };
