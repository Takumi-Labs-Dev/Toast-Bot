const fs = require('fs');
const path = require('path');

function loadEvents(client) {
  const eventsPath = path.join(__dirname, '..', 'events');
  const eventFiles = fs.readdirSync(eventsPath).filter(f => f.endsWith('.js'));

  let loaded = 0;

  for (const file of eventFiles) {
    const event = require(path.join(eventsPath, file));

    if (!event.name || !event.execute) {
      console.warn(`[loadEvents] Skipping ${file} — missing name or execute`);
      continue;
    }

    const run = async (...args) => {
      try {
        await event.execute(...args, client);
      } catch (error) {
        console.error(`[event:${event.name}]`, error);
      }
    };

    client[event.once ? 'once' : 'on'](event.name, run);
    loaded++;
  }

  console.log(`[loadEvents] Loaded ${loaded} events`);
}

module.exports = loadEvents;
