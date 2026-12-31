function shuffleCopy(items, rng = Math.random) {
  const list = items.slice();
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

export function createSpectatorLeague(characters = [], { rng = Math.random, maxMatches = 12 } = {}) {
  const ids = characters
    .map((character) => (typeof character === "string" ? character : character?.id))
    .filter(Boolean);
  const uniqueIds = Array.from(new Set(ids));
  const pairs = [];
  for (let i = 0; i < uniqueIds.length; i += 1) {
    for (let j = i + 1; j < uniqueIds.length; j += 1) {
      pairs.push({ p1: uniqueIds[i], p2: uniqueIds[j] });
    }
  }
  const scheduled = shuffleCopy(pairs, rng).slice(0, Math.max(1, Math.min(pairs.length, maxMatches)));
  const standings = {};
  uniqueIds.forEach((id) => {
    standings[id] = { id, wins: 0, draws: 0, losses: 0, points: 0, scoreDiff: 0, played: 0 };
  });
  return {
    matches: scheduled,
    currentIndex: 0,
    standings,
    completed: scheduled.length === 0,
    championId: null,
  };
}

export function currentLeagueMatch(league) {
  if (!league || league.completed || !Array.isArray(league.matches)) return null;
  const match = league.matches[league.currentIndex];
  if (!match) return null;
  return {
    p1: match.p1,
    p2: match.p2,
    index: league.currentIndex,
    total: league.matches.length,
  };
}

export function rankLeagueStandings(league) {
  if (!league || !league.standings) return [];
  return Object.values(league.standings)
    .filter((entry) => entry.played > 0)
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.scoreDiff !== a.scoreDiff) return b.scoreDiff - a.scoreDiff;
      return a.id.localeCompare(b.id);
    });
}

export function recordLeagueResult(league, { winnerOwner = null, playerScore = 0, computerScore = 0 } = {}) {
  const match = currentLeagueMatch(league);
  if (!match) {
    return { done: true, championId: league?.championId || null, nextMatch: null, standings: rankLeagueStandings(league) };
  }
  const p1 = league.standings[match.p1] || (league.standings[match.p1] = { id: match.p1, wins: 0, draws: 0, losses: 0, points: 0, scoreDiff: 0, played: 0 });
  const p2 = league.standings[match.p2] || (league.standings[match.p2] = { id: match.p2, wins: 0, draws: 0, losses: 0, points: 0, scoreDiff: 0, played: 0 });
  const diff = (Number(playerScore) || 0) - (Number(computerScore) || 0);
  p1.played += 1;
  p2.played += 1;
  p1.scoreDiff += diff;
  p2.scoreDiff -= diff;
  if (winnerOwner === "player") {
    p1.wins += 1;
    p1.points += 3;
    p2.losses += 1;
  } else if (winnerOwner === "computer") {
    p2.wins += 1;
    p2.points += 3;
    p1.losses += 1;
  } else {
    p1.draws += 1;
    p2.draws += 1;
    p1.points += 1;
    p2.points += 1;
  }
  league.currentIndex += 1;
  const standings = rankLeagueStandings(league);
  const nextMatch = currentLeagueMatch(league);
  if (!nextMatch) {
    league.completed = true;
    league.championId = standings[0]?.id || null;
  }
  return {
    done: Boolean(league.completed),
    championId: league.championId,
    nextMatch,
    standings,
  };
}

export function formatLeagueStandings(league, nameForId = (id) => id, limit = 3) {
  const ranked = rankLeagueStandings(league).slice(0, limit);
  if (!ranked.length) return "尚未完賽";
  return ranked
    .map((entry, idx) => `${idx + 1}.${nameForId(entry.id)} ${entry.points}分(${entry.wins}勝)`)
    .join(" / ");
}
