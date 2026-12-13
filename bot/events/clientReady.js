const { InteractionContextType, ApplicationIntegrationType } = require('discord.js');

module.exports = {
  name: 'clientReady',
  once: true,

  async execute(client) {
    console.log(`[🍞 ¦ Toast] Online as ${client.user.tag}`);
    console.log(`[🍞 ¦ Toast] Serving ${client.guilds.cache.size} guild(s)`);

    // Registered globally, so every server that invites the bot gets them.
    const commands = client.commands.map(command => ({
      ...command.data.toJSON(),
      contexts: [InteractionContextType.Guild],
      integration_types: [ApplicationIntegrationType.GuildInstall],
    }));
    await client.application.commands.set(commands);
    console.log(`[🍞 ¦ Toast] Registered ${commands.length} global slash commands`);
  },
};
