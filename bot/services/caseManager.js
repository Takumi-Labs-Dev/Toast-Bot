const { loadCases, saveCases } = require('./storage');

function createCase(guildId, type, userId, username, moderatorId, moderatorName, reason) {
  const guildData = loadCases(guildId);
  guildData.caseCounter += 1;

  const newCase = {
    caseId:        guildData.caseCounter,
    type,
    userId,
    username,
    moderatorId,
    moderatorName,
    reason,
    timestamp:     new Date().toISOString(),
  };

  guildData.cases.push(newCase);
  saveCases(guildId, guildData);

  return newCase;
}

function getCase(guildId, caseId) {
  return loadCases(guildId).cases.find(c => c.caseId === caseId) || null;
}

module.exports = { createCase, getCase };