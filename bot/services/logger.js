const { EmbedBuilder } = require('discord.js');
const { loadConfig, addLog } = require('./storage');

const COLORS = {
  ban:            0xED4245,
  kick:           0xED4245,
  mute:           0xE67E22,
  unmute:         0x57F287,
  warn:           0xFEE75C,
  clearwarnings:  0x57F287,
  messageDelete:  0x5865F2,
  messageUpdate:  0x5865F2,
  guildMemberAdd: 0x5865F2,
  automod:        0xEF4444,
  antiRaid:       0xDC2626,
  warningEscalation: 0xF97316,
};

const LABELS = {
  ban:            'BAN',
  kick:           'KICK',
  mute:           'MUTE',
  unmute:         'UNMUTE',
  warn:           'WARNING',
  clearwarnings:  'WARNINGS CLEARED',
  messageDelete:  'MESSAGE DELETED',
  messageUpdate:  'MESSAGE EDITED',
  guildMemberAdd: 'MEMBER JOINED',
  automod:        'AUTO MOD',
  antiRaid:       'ANTI-RAID',
  warningEscalation: 'WARNING ESCALATION',
};

const EMOJIS = {
  ban:            '🔨',
  kick:           '👢',
  mute:           '🔇',
  unmute:         '🔊',
  warn:           '⚠️',
  clearwarnings:  '🧹',
  messageDelete:  '🗑️',
  messageUpdate:  '✏️',
  guildMemberAdd: '👋',
  automod:        '🛡️',
  antiRaid:       '🚨',
  warningEscalation: '📈',
};

// ── LOG WRITER ───────────────────────────────────────────────
function writeLog(guildId, type, data) {
  try {
    // Strip leading emoji from keys for cleaner dashboard display
    const cleanData = {};
    for (const [key, value] of Object.entries(data)) {
      const cleanKey = key.replace(/^[\u{1F000}-\u{1FFFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}️\s]+/gu, '').trim();
      cleanData[cleanKey || key] = String(value);
    }
    addLog(guildId, type, cleanData);
  } catch (err) {
    console.error('[logger] Failed to write log:', err);
  }
}

// ── EMBED BUILDERS ───────────────────────────────────────────
function buildModEmbed(type, user, moderator, reason, caseId, botAvatarURL) {
  const color  = COLORS[type]  ?? 0x95A5A6;
  const label  = LABELS[type]  ?? type.toUpperCase();
  const emoji  = EMOJIS[type]  ?? '📋';

  return new EmbedBuilder()
    .setColor(color)
    .setAuthor({
      name:    `${emoji}  ${label}`,
      iconURL: botAvatarURL ?? undefined,
    })
    .setThumbnail(botAvatarURL ?? null)
    .addFields(
      {
        name:   '👤  User',
        value:  `<@${user.id}>\n\`${user.username}\`\n\`ID: ${user.id}\``,
        inline: true,
      },
      {
        name:   '🛡️  Moderator',
        value:  `<@${moderator.id}>\n\`${moderator.username}\``,
        inline: true,
      },
      {
        name:   '\u200B',
        value:  '\u200B',
        inline: true,
      },
      {
        name:   '📋  Reason',
        value:  `\`\`\`${reason}\`\`\``,
        inline: false,
      },
    )
    .setFooter({
      text:    `🍞 ¦ Toast  •  Case #${caseId}`,
      iconURL: botAvatarURL ?? undefined,
    })
    .setTimestamp();
}

function buildEventEmbed(type, data, botAvatarURL, guildId) {
  const color = COLORS[type]  ?? 0x5865F2;
  const label = LABELS[type]  ?? type.toUpperCase();
  const emoji = EMOJIS[type]  ?? '📋';

  // Write to log file if guildId provided
  if (guildId) writeLog(guildId, type, data);

  const embed = new EmbedBuilder()
    .setColor(color)
    .setAuthor({
      name:    `${emoji}  ${label}`,
      iconURL: botAvatarURL ?? undefined,
    })
    .setThumbnail(botAvatarURL ?? null)
    .setFooter({
      text:    '🍞 ¦ Toast',
      iconURL: botAvatarURL ?? undefined,
    })
    .setTimestamp();

  for (const [key, value] of Object.entries(data)) {
    embed.addFields({
      name:  key,
      value: String(value),
    });
  }

  return embed;
}

async function sendLog(client, guildId, embed) {
  try {
    const { logChannelId } = loadConfig(guildId);

    if (!logChannelId) return;

    const channel = await client.channels.fetch(logChannelId);

    // Never post one server's logs into another server.
    if (!channel || channel.guildId !== guildId) return;

    await channel.send({ embeds: [embed] });
  } catch (error) {
    console.error('[logger] Failed to send log:', error);
  }
}

module.exports = { buildModEmbed, buildEventEmbed, sendLog };