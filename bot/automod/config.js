/**
 * Auto Moderation Config Utilities
 * Helps initialize and validate automod config structure
 */

const { loadConfig } = require('../services/storage');

/**
 * Get default automod config structure
 */
function getDefaultConfig() {
  return {
    enabled: false,
    continueAfterTrigger: false,
    bannedWords: {
      enabled: false,
      immuneRoles: [],
      whitelistChannels: [],
      words: [],
    },
    spam: {
      enabled: false,
      limit: 5,
      interval: 3000,
      immuneRoles: [],
      whitelistChannels: [],
      actions: ['delete', 'mute'],
      response: null,
    },
    links: {
      enabled: false,
      blockInvites: true,
      blockLinks: true,
      whitelistDomains: [],
      whitelistInvites: [],
      immuneRoles: [],
      whitelistChannels: [],
      actions: ['delete'],
      response: null,
    },
    caps: {
      enabled: false,
      threshold: 70,
      minLength: 5,
      immuneRoles: [],
      whitelistChannels: [],
      actions: ['delete'],
      response: null,
    },
    mentions: {
      enabled: false,
      limit: 5,
      excludeUserMentions: false,
      immuneRoles: [],
      whitelistChannels: [],
      actions: ['delete'],
      response: null,
    },
    antiRaid: {
      enabled: false,
      threshold: 5,
      detectionWindow: 10000,
      cooldown: 60000,
      actions: ['slowmode'],
      slowmodeDuration: 10,
      minAccountAge: 7,
    },
    warningEscalation: {
      enabled: false,
      rules: [
        {
          threshold: 3,
          actions: ['mute'],
          duration: '10m',
        },
        {
          threshold: 5,
          actions: ['ban'],
          duration: null,
        },
      ],
    },
  };
}

// Regex rules run on the shared bot process: one bad pattern from any server
// can freeze it for everyone, so they are off unless the host turns them on.
const regexAllowed = () => process.env.ALLOW_REGEX === 'true';

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
// Old saves turned arrays into {"0": "delete"}; accept both shapes.
const toList = v => (Array.isArray(v) ? v : isObject(v) ? Object.values(v) : null);

const bool = (v, d) => (typeof v === 'boolean' ? v : d);
const int = (v, d, min, max) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d);
const text = (v, d = null, max = 500) => (typeof v === 'string' ? v.slice(0, max) : d);
const strings = (v, d) => {
  const list = toList(v);
  return list ? list.filter(x => typeof x === 'string' && x).slice(0, 100).map(x => x.slice(0, 100)) : d;
};
const actions = (v, d, allowed = ['delete', 'warn', 'mute', 'kick', 'ban']) => {
  const list = toList(v)?.filter(a => allowed.includes(a));
  return list?.length ? [...new Set(list)] : d;
};

function bannedWord(rule) {
  if (!isObject(rule) || typeof rule.word !== 'string' || !rule.word.trim()) return null;
  const matchType = ['contains', 'exact', 'regex'].includes(rule.matchType) ? rule.matchType : 'contains';
  if (matchType === 'regex' && !regexAllowed()) return null;
  return {
    word: rule.word.slice(0, 100),
    matchType,
    caseSensitive: bool(rule.caseSensitive, false),
    actions: actions(rule.actions, ['delete']),
    response: text(rule.response),
    enabled: bool(rule.enabled, true),
  };
}

/** Build a clean config: known keys only, sane types and limits. */
function normalizeConfig(input) {
  const d = getDefaultConfig();
  const src = isObject(input) ? input : {};
  const part = key => (isObject(src[key]) ? src[key] : {});
  const scope = (s, def) => ({
    enabled: bool(s.enabled, def.enabled),
    immuneRoles: strings(s.immuneRoles, []),
    whitelistChannels: strings(s.whitelistChannels, []),
  });

  const words = part('bannedWords'), spam = part('spam'), links = part('links'), caps = part('caps');
  const mentions = part('mentions'), raid = part('antiRaid'), esc = part('warningEscalation');
  const rules = toList(esc.rules)?.filter(isObject).slice(0, 10).map(r => ({
    threshold: int(r.threshold, 3, 1, 100),
    actions: actions(r.actions, ['mute']),
    duration: text(r.duration, null, 10),
  }));

  return {
    enabled: bool(src.enabled, d.enabled),
    continueAfterTrigger: bool(src.continueAfterTrigger, d.continueAfterTrigger),
    bannedWords: {
      ...scope(words, d.bannedWords),
      response: text(words.response),
      words: (toList(words.words) || []).map(bannedWord).filter(Boolean).slice(0, 200),
    },
    spam: {
      ...scope(spam, d.spam),
      limit: int(spam.limit, d.spam.limit, 2, 50),
      interval: int(spam.interval, d.spam.interval, 1000, 60000),
      actions: actions(spam.actions, d.spam.actions),
      response: text(spam.response),
    },
    links: {
      ...scope(links, d.links),
      blockInvites: bool(links.blockInvites, d.links.blockInvites),
      blockLinks: bool(links.blockLinks, d.links.blockLinks),
      whitelistDomains: strings(links.whitelistDomains, []),
      whitelistInvites: strings(links.whitelistInvites, []),
      actions: actions(links.actions, d.links.actions),
      response: text(links.response),
    },
    caps: {
      ...scope(caps, d.caps),
      threshold: int(caps.threshold, d.caps.threshold, 1, 100),
      minLength: int(caps.minLength, d.caps.minLength, 1, 500),
      actions: actions(caps.actions, d.caps.actions),
      response: text(caps.response),
    },
    mentions: {
      ...scope(mentions, d.mentions),
      limit: int(mentions.limit, d.mentions.limit, 1, 100),
      excludeUserMentions: bool(mentions.excludeUserMentions, false),
      actions: actions(mentions.actions, d.mentions.actions),
      response: text(mentions.response),
    },
    antiRaid: {
      enabled: bool(raid.enabled, false),
      threshold: int(raid.threshold, d.antiRaid.threshold, 2, 100),
      detectionWindow: int(raid.detectionWindow, d.antiRaid.detectionWindow, 1000, 300000),
      cooldown: int(raid.cooldown, d.antiRaid.cooldown, 10000, 3600000),
      actions: actions(raid.actions, d.antiRaid.actions, ['slowmode', 'lockdown', 'restrict']),
      slowmodeDuration: int(raid.slowmodeDuration, d.antiRaid.slowmodeDuration, 1, 21600),
      minAccountAge: int(raid.minAccountAge, d.antiRaid.minAccountAge, 0, 365),
    },
    warningEscalation: {
      enabled: bool(esc.enabled, false),
      rules: rules?.length ? rules : d.warningEscalation.rules,
    },
  };
}

const getAutomodConfig = guildId => normalizeConfig(loadConfig(guildId).automod);

module.exports = { getDefaultConfig, normalizeConfig, getAutomodConfig };
