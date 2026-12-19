import pack from "./data/clubs.json";

export const CLUBS = pack.clubs;
export const CLUB_BY_ID = Object.fromEntries(CLUBS.map((club) => [club.id, club]));
export const TOTAL_CLUBS = CLUBS.length;
export const SAVE_SCHEMA = 5;

const clone = (value) => structuredClone(value);
// Copy-on-write clone of a world. Immutable history collections are shared
// with the previous state and replaced only when they change. This keeps each
// match step cheap while keeping the same data as a full deep copy.
function cloneLiveMatch(match) {
  if (!match) return match ?? null;
  return {
    ...match,
    homeStats: { ...match.homeStats },
    awayStats: { ...match.awayStats },
    events: Array.isArray(match.events) ? match.events.slice() : match.events,
    penaltyScore: match.penaltyScore ? { ...match.penaltyScore } : match.penaltyScore
  };
}
// Worlds returned by cloneWorldForWrite own their matchHistory array after the
// first append. Later appends in the same simulation push in place instead of
// copying the whole history for every match.
const ownedMatchHistories = new WeakSet();
// The tournament schedule (leagueRounds, pots, entrants) never changes during
// a cup, so it is shared between states. Only mutable tournament fields are
// copied, and round fixtures are copied one at a time when they change.
function cloneTournamentForWrite(tournament) {
  if (!tournament) return tournament;
  const { roundMatches, eliminated, ...rest } = tournament;
  return {
    ...rest,
    roundMatches: Array.isArray(roundMatches) ? roundMatches.slice() : [],
    eliminated: { ...(eliminated ?? {}) }
  };
}
function cloneWorldForWrite(world) {
  const teams = {};
  for (const [id, team] of Object.entries(world.teams)) {
    teams[id] = {
      ...team,
      stats: { ...team.stats },
      rankHistory: team.rankHistory
    };
  }
  return {
    ...world,
    teams,
    currentTournament: cloneTournamentForWrite(world.currentTournament),
    liveMatch: cloneLiveMatch(world.liveMatch),
    completedLiveMatch: cloneLiveMatch(world.completedLiveMatch)
  };
}
const emptyMatchStats = () => ({
  possessionTicks: 0, shots: 0, shotsOnTarget: 0, xg: 0,
  passes: 0, accuratePasses: 0, tackles: 0, corners: 0,
  fouls: 0, yellowCards: 0, redCards: 0
});
const emptyTeamStats = () => ({
  tournaments: 0, titles: 0, finals: 0, matches: 0,
  wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0
});

export function hashSeed(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
export function makeRandom(seed) {
  let state = (Number(seed) >>> 0) || 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

// The raw form rolls remain independent for both clubs, but their combined
// influence must not turn a moderate Elo gap into an extreme mismatch.
// Keep the relative form swing within 200 Elo for gaps up to 250, then widen
// smoothly to 300 Elo by a 600-point base gap.
export function getMatchFormSwingLimit(homeElo, awayElo) {
  const magnitude = Math.abs(Number(homeElo) - Number(awayElo));
  const transition = clamp((magnitude - 250) / 350, 0, 1);
  const eased = transition * transition * (3 - 2 * transition);
  return Math.round(200 + 100 * eased);
}

export function getMatchFormDifference(homeElo, awayElo, homeFormElo, awayFormElo) {
  const limit = getMatchFormSwingLimit(homeElo, awayElo);
  return clamp(Number(homeFormElo) - Number(awayFormElo), -limit, limit);
}

// Compress ordinary club-strength gaps so a 150–400 Elo favourite is still
// favoured but not virtually guaranteed to win. The curve converges towards
// the real Elo gap for extreme mismatches, preserving huge blowouts.
const effectiveMatchDifference = (difference) => {
  const magnitude = Math.abs(difference);
  // Keep ordinary and medium-sized favourites credible without letting a
  // modest Elo lead snowball into an implausibly one-sided chance supply.
  // Match-day form remains independent and unchanged, so underdogs retain
  // (and gain) upset routes rather than having their variance suppressed.
  const moderateScale = magnitude * (0.50 + 0.18 * (1 - Math.exp(-magnitude / 500)));
  // Restore the previous curve smoothly for truly elite-vs-minnow mismatches.
  // The transition is flat at both ends to avoid a rating-threshold cliff.
  const originalScale = magnitude * (0.66 + 0.30 * (1 - Math.exp(-magnitude / 650)));
  const transition = clamp((magnitude - 600) / 500, 0, 1);
  const blend = transition * transition * (3 - 2 * transition);
  const scaled = moderateScale + (originalScale - moderateScale) * blend;
  return Math.sign(difference) * scaled;
};

export function rankTeams(world) {
  return Object.entries(world.teams)
    .map(([id, state]) => ({ club: CLUB_BY_ID[id], state, rank: 0 }))
    .filter((row) => row.club)
    .sort((a, b) => b.state.elo - a.state.elo || a.club.name.localeCompare(b.club.name))
    .map((row, index) => ({ ...row, rank: index + 1 }));
}
export function getClubRank(world, clubId) {
  return rankTeams(world).find((row) => row.club.id === clubId) ?? null;
}
function addRankSnapshots(world, ids, label) {
  const rows = rankTeams(world);
  const rowById = new Map(rows.map((row) => [row.club.id, row]));
  const date = new Date().toISOString();
  const tournamentNo = world.currentTournament?.number ?? null;
  for (const id of ids) {
    const team = world.teams[id];
    const row = rowById.get(id);
    if (!team || !row) continue;
    team.bestRank = Math.min(team.bestRank || row.rank, row.rank);
    const history = team.rankHistory ?? [];
    const next = [...history, {
      label,
      tournamentNo,
      rank: row.rank,
      elo: team.elo,
      date
    }];
    team.rankHistory = next.length > 2500 ? next.slice(-2500) : next;
  }
  // Keep best-ever ranks accurate for every club, not only the two just involved.
  for (const row of rows) {
    world.teams[row.club.id].bestRank = Math.min(world.teams[row.club.id].bestRank || row.rank, row.rank);
  }
}
export function createWorld(number = 1) {
  const teams = {};
  for (const club of CLUBS) {
    teams[club.id] = {
      elo: club.baseElo,
      baseElo: club.baseElo,
      baseRating: club.baseRating,
      peakElo: club.baseElo,
      startRank: 0,
      bestRank: 0,
      stats: emptyTeamStats(),
      rankHistory: []
    };
  }
  const world = {
    id: "world-" + number + "-" + Date.now(),
    number,
    createdAt: new Date().toISOString(),
    seed: hashSeed("madness-world-" + number),
    teams,
    currentTournament: null,
    completedTournaments: [],
    matchHistory: [],
    liveMatch: null,
    completedLiveMatch: null,
    settings: { dynamicElo: true, cupFormat: "knockout" },
    teamTournamentHistory: {},
    tournamentAttempt: 0
  };
  for (const row of rankTeams(world)) {
    const team = world.teams[row.club.id];
    team.startRank = row.rank;
    team.bestRank = row.rank;
    team.rankHistory.push({
      label: "Starting world ranking",
      tournamentNo: 0,
      rank: row.rank,
      elo: team.elo,
      date: world.createdAt
    });
  }
  return world;
}

function shuffled(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function stageName(count) {
  const names = {
    512: "Round of 512", 256: "Round of 256", 128: "Round of 128",
    64: "Round of 64", 32: "Round of 32", 16: "Round of 16",
    8: "Quarter-finals", 4: "Semi-finals", 2: "Final"
  };
  return names[count] || ("Round of " + count);
}
export function createRoundDraw(entrants, eloById, seed) {
  const random = makeRandom(seed);
  const count = entrants.length;
  let byes = [];
  let pairings = [];
  let roundName;
  let targetNextRound;

  if (count > 2 && (count & (count - 1)) !== 0) {
    // The preliminary round is determined ONLY by current ranking.
    // Highest-ranked clubs receive the mathematically necessary byes;
    // every remaining club is shuffled before pairings are made.
    targetNextRound = 2 ** Math.floor(Math.log2(count));
    const byeCount = 2 * targetNextRound - count;
    const ranked = [...entrants].sort((a, b) =>
      (Number(eloById[b]) - Number(eloById[a])) ||
      String(CLUB_BY_ID[a]?.name ?? a).localeCompare(String(CLUB_BY_ID[b]?.name ?? b))
    );
    byes = ranked.slice(0, byeCount);
    const preliminaryDraw = shuffled(ranked.slice(byeCount), random);
    for (let i = 0; i < preliminaryDraw.length; i += 2) {
      pairings.push([preliminaryDraw[i], preliminaryDraw[i + 1]]);
    }
    roundName = "Preliminary Round";
  } else {
    // All later rounds are open draws: no Elo seeding, country protection,
    // bracket protection, or alphabetical ordering.
    const draw = shuffled(entrants, random);
    for (let i = 0; i < draw.length; i += 2) {
      pairings.push([draw[i], draw[i + 1]]);
    }
    roundName = stageName(count);
    targetNextRound = count / 2;
  }

  return { byes, pairings, roundName, targetNextRound };
}
export function createSmallLeaguePreliminaryDraw(entrants, eloById, seed) {
  const random = makeRandom(seed);
  const ranked = [...entrants].sort((a, b) =>
    (Number(eloById[b]) - Number(eloById[a])) ||
    String(CLUB_BY_ID[a]?.name ?? a).localeCompare(String(CLUB_BY_ID[b]?.name ?? b))
  );
  // The preliminary pool is the lowest-ranked global Elo segment.
  // The one odd-team bye goes to its strongest club; all other pairings
  // are completely random. The seed only makes the draw replayable.
  const byeCount = ranked.length % 2;
  const byes = ranked.slice(0, byeCount);
  const draw = shuffled(ranked.slice(byeCount), random);
  const pairings = [];
  for (let i = 0; i < draw.length; i += 2) pairings.push([draw[i], draw[i + 1]]);
  return {byes, pairings, roundName:"Preliminary Round", targetNextRound:byes.length+pairings.length};
}

export function createOpenCutDraw(entrants, targetCount, seed, roundName = "Qualifying Round 2") {
  const random = makeRandom(seed);
  const shuffledEntrants = shuffled(entrants, random);
  const byeCount = Math.max(0, 2 * targetCount - entrants.length);
  const byes = shuffledEntrants.slice(0, byeCount);
  const pairingPool = shuffledEntrants.slice(byeCount);
  const pairings = [];
  for (let i = 0; i < pairingPool.length; i += 2) pairings.push([pairingPool[i], pairingPool[i + 1]]);
  return {byes, pairings, roundName, targetNextRound:targetCount};
}

export const LEAGUE_POT_COUNT = 12;
export const LEAGUE_MATCHDAYS = 12;
export const LEAGUE_ADVANCING_TEAMS = 512;
export const LEAGUE_PHASE_TEAMS = 936;

export function normalizeCupFormat(format) {
  return format === "league" ? "league" : "knockout";
}

/** Split every club into 12 Elo pots. Pot 1 is strongest; the last pot is weakest. */
export function createLeaguePots(teamIds, eloById, potCount = LEAGUE_POT_COUNT) {
  const ranked = [...teamIds].sort((a, b) =>
    (Number(eloById[b] ?? 0) - Number(eloById[a] ?? 0)) ||
    String(CLUB_BY_ID[a]?.name ?? a).localeCompare(String(CLUB_BY_ID[b]?.name ?? b))
  );
  const base = Math.floor(ranked.length / potCount);
  const extra = ranked.length % potCount;
  const pots = [];
  const potById = {};
  let cursor = 0;
  for (let index = 0; index < potCount; index += 1) {
    const size = base + (index < extra ? 1 : 0);
    const pot = ranked.slice(cursor, cursor + size);
    cursor += size;
    pots.push(pot);
    for (const id of pot) potById[id] = index + 1;
  }
  return { potById, pots };
}

function potPairingRounds(potCount, random) {
  let arrangement = Array.from({ length: potCount }, (_, index) => index);
  const rounds = [];
  for (let round = 0; round < potCount - 1; round += 1) {
    const pairs = [];
    for (let i = 0; i < potCount / 2; i += 1) {
      pairs.push([arrangement[i], arrangement[potCount - 1 - i]]);
    }
    rounds.push(pairs);
    arrangement = [arrangement[0], arrangement[potCount - 1], ...arrangement.slice(1, potCount - 1)];
  }
  return shuffled(rounds, random);
}

// Pair two pots reciprocally. A fixture between pot A and pot B is both the
// A club's pot-B opponent and the B club's pot-A opponent.
function matchPotPair(potA, potB, opponents, random) {
  const a = shuffled(potA, random);
  const b = shuffled(potB, random);
  const small = a.length <= b.length ? a : b;
  const large = a.length <= b.length ? b : a;
  for (let i = 0; i < small.length; i += 1) {
    if (opponents.get(large[i])?.has(small[i])) {
      let swapped = false;
      for (let j = i + 1; j < large.length; j += 1) {
        if (!opponents.get(large[j])?.has(small[i]) && !opponents.get(large[i])?.has(small[j])) {
          [large[i], large[j]] = [large[j], large[i]];
          swapped = true;
          break;
        }
      }
      if (!swapped) return { pairs: null, leftovers: [] };
    }
  }
  const pairs = [];
  for (let i = 0; i < small.length; i += 1) pairs.push([large[i], small[i]]);
  return { pairs, leftovers: large.slice(small.length) };
}

function orientSixHomeSixAway(rounds, random) {
  const adjacency = new Map();
  rounds.forEach((pairs, roundIndex) => {
    pairs.forEach(([a, b], pairIndex) => {
      const id = roundIndex + ":" + pairIndex;
      for (const [from, to] of [[a, b], [b, a]]) {
        if (!adjacency.has(from)) adjacency.set(from, []);
        adjacency.get(from).push({ id, to });
      }
    });
  });
  for (const list of adjacency.values()) {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  }
  const used = new Set();
  const orientation = new Map();
  for (const start of shuffled([...adjacency.keys()], random)) {
    if (!(adjacency.get(start) ?? []).some(edge => !used.has(edge.id))) continue;
    const stack = [start];
    while (stack.length) {
      const vertex = stack.at(-1);
      const list = adjacency.get(vertex) ?? [];
      let edge = null;
      while (list.length) {
        const candidate = list.pop();
        if (!used.has(candidate.id)) { edge = candidate; break; }
      }
      if (edge) {
        used.add(edge.id);
        orientation.set(edge.id, [vertex, edge.to]);
        stack.push(edge.to);
      } else {
        stack.pop();
      }
    }
  }
  return rounds.map((pairs, roundIndex) => pairs.map(([a, b], pairIndex) => {
    const oriented = orientation.get(roundIndex + ":" + pairIndex);
    return oriented ? [oriented[0], oriented[1]] : [a, b];
  }));
}

/**
 * Build the 12-matchday league phase. Each club plays one opponent from every
 * pot where pot sizes allow it, with 6 home and 6 away matches and no repeated
 * opponents. The 982-club field does not divide equally by 12, so the two
 * smaller pots leave a small number of unavoidable leftover pairings.
 */
export function buildLeaguePhaseSchedule(teamIds, eloById, seed,
  potCount = LEAGUE_POT_COUNT, matchdays = LEAGUE_MATCHDAYS) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const random = makeRandom(hashSeed(String(seed) + ":league-schedule:" + attempt));
    const { potById, pots } = createLeaguePots(teamIds, eloById, potCount);
    const opponents = new Map(teamIds.map(id => [id, new Set()]));
    let failed = false;
    const addPairs = (pairs, roundPairs) => {
      for (const [a, b] of pairs) {
        if (!a || !b || a === b || opponents.get(a)?.has(b)) { failed = true; return; }
        opponents.get(a).add(b);
        opponents.get(b).add(a);
        roundPairs.push([a, b]);
      }
    };
    const rounds = [];
    for (const potPairs of potPairingRounds(potCount, random)) {
      const roundPairs = [];
      const leftovers = [];
      for (const [pi, pj] of potPairs) {
        const result = matchPotPair(pots[pi], pots[pj], opponents, random);
        if (!result.pairs) { failed = true; break; }
        addPairs(result.pairs, roundPairs);
        leftovers.push(...result.leftovers);
      }
      if (failed) break;
      if (leftovers.length % 2 !== 0) { failed = true; break; }
      const leftoverPool = shuffled(leftovers, random);
      const leftoverPairs = [];
      for (let i = 0; i < leftoverPool.length; i += 2) leftoverPairs.push([leftoverPool[i], leftoverPool[i + 1]]);
      addPairs(leftoverPairs, roundPairs);
      if (failed) break;
      rounds.push(roundPairs);
    }
    if (failed) continue;

    const internalPairs = [];
    const oddLeftovers = [];
    for (const pot of pots) {
      const clubs = shuffled(pot, random);
      for (let i = 0; i + 1 < clubs.length; i += 2) internalPairs.push([clubs[i], clubs[i + 1]]);
      if (clubs.length % 2 === 1) oddLeftovers.push(clubs.at(-1));
    }
    if (oddLeftovers.length % 2 !== 0) continue;
    const oddPool = shuffled(oddLeftovers, random);
    for (let i = 0; i < oddPool.length; i += 2) internalPairs.push([oddPool[i], oddPool[i + 1]]);
    addPairs(internalPairs, []);
    if (failed) continue;
    rounds.push(internalPairs);

    const shuffledRounds = shuffled(rounds, random);
    if (shuffledRounds.length !== matchdays) continue;
    if (shuffledRounds.some(round => round.length !== teamIds.length / 2)) continue;
    const oriented = orientSixHomeSixAway(shuffledRounds, random);

    const homeCount = new Map();
    const awayCount = new Map();
    const played = new Map();
    const scheduleOpponents = new Map();
    let valid = true;
    for (const round of oriented) {
      const seenInRound = new Set();
      for (const [homeId, awayId] of round) {
        if (seenInRound.has(homeId) || seenInRound.has(awayId)) { valid = false; break; }
        seenInRound.add(homeId);
        seenInRound.add(awayId);
        homeCount.set(homeId, (homeCount.get(homeId) ?? 0) + 1);
        awayCount.set(awayId, (awayCount.get(awayId) ?? 0) + 1);
        played.set(homeId, (played.get(homeId) ?? 0) + 1);
        played.set(awayId, (played.get(awayId) ?? 0) + 1);
        if (!scheduleOpponents.has(homeId)) scheduleOpponents.set(homeId, new Set());
        if (!scheduleOpponents.has(awayId)) scheduleOpponents.set(awayId, new Set());
        if (scheduleOpponents.get(homeId).has(awayId)) { valid = false; break; }
        scheduleOpponents.get(homeId).add(awayId);
        scheduleOpponents.get(awayId).add(homeId);
      }
      if (!valid || seenInRound.size !== teamIds.length) { valid = false; break; }
    }
    if (!valid) continue;
    if (!teamIds.every(id =>
      played.get(id) === matchdays &&
      homeCount.get(id) === matchdays / 2 &&
      awayCount.get(id) === matchdays / 2
    )) continue;
    return { rounds: oriented, potById };
  }
  throw new Error("Could not build a valid league phase schedule.");
}

function scheduleLeagueMatchday(world, tournament, matchday) {
  const pairings = tournament.leagueRounds[matchday - 1];
  const roundName = "League Phase · Matchday " + matchday;
  tournament.phase = "league";
  tournament.leagueMatchday = matchday;
  scheduleRound(world, tournament, tournament.leagueEntrants ?? tournament.entrants, roundName, {
    byes: [],
    pairings,
    roundName,
    targetNextRound: LEAGUE_ADVANCING_TEAMS
  });
}

/** Calculated league table with points, goal difference, goals and H2H tiebreaks. */
export function computeLeagueStandings(tournament, records = []) {
  if (!tournament) return [];
  const rows = new Map();
  for (const id of tournament.leagueEntrants ?? tournament.entrants ?? []) {
    rows.set(id, {
      clubId: id,
      pot: tournament.pots?.[id] ?? null,
      played: 0, won: 0, drawn: 0, lost: 0,
      goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0
    });
  }
  const leagueRecords = [];
  const tournamentNo = Number(tournament.number);
  for (const record of records) {
    if (Number(record.tournamentNo) === tournamentNo &&
      (record.stage === "league" || String(record.roundName ?? "").startsWith("League Phase"))) {
      leagueRecords.push(record);
    }
  }
  for (const record of leagueRecords) {
    const home = rows.get(record.homeId);
    const away = rows.get(record.awayId);
    if (!home || !away) continue;
    const homeGoals = Number(record.homeScore) || 0;
    const awayGoals = Number(record.awayScore) || 0;
    home.played += 1;
    away.played += 1;
    home.goalsFor += homeGoals;
    home.goalsAgainst += awayGoals;
    away.goalsFor += awayGoals;
    away.goalsAgainst += homeGoals;
    if (homeGoals > awayGoals) {
      home.won += 1; away.lost += 1; home.points += 3;
    } else if (awayGoals > homeGoals) {
      away.won += 1; home.lost += 1; away.points += 3;
    } else {
      home.drawn += 1; away.drawn += 1; home.points += 1; away.points += 1;
    }
  }
  for (const row of rows.values()) row.goalDifference = row.goalsFor - row.goalsAgainst;
  const nameOf = id => String(CLUB_BY_ID[id]?.name ?? id);
  const primary = [...rows.values()].sort((a, b) =>
    (b.points - a.points) ||
    (b.goalDifference - a.goalDifference) ||
    (b.goalsFor - a.goalsFor) ||
    (a.goalsAgainst - b.goalsAgainst) ||
    nameOf(a.clubId).localeCompare(nameOf(b.clubId))
  );
  const headToHead = (group) => {
    const ids = new Set(group.map(row => row.clubId));
    const table = new Map(group.map(row => [row.clubId, { points: 0, goalsFor: 0, goalsAgainst: 0 }]));
    for (const record of leagueRecords) {
      if (!ids.has(record.homeId) || !ids.has(record.awayId)) continue;
      const homeGoals = Number(record.homeScore) || 0;
      const awayGoals = Number(record.awayScore) || 0;
      const home = table.get(record.homeId);
      const away = table.get(record.awayId);
      home.goalsFor += homeGoals; home.goalsAgainst += awayGoals;
      away.goalsFor += awayGoals; away.goalsAgainst += homeGoals;
      if (homeGoals > awayGoals) home.points += 3;
      else if (awayGoals > homeGoals) away.points += 3;
      else { home.points += 1; away.points += 1; }
    }
    return table;
  };
  const sorted = [];
  let index = 0;
  while (index < primary.length) {
    let end = index + 1;
    while (end < primary.length &&
      primary[end].points === primary[index].points &&
      primary[end].goalDifference === primary[index].goalDifference &&
      primary[end].goalsFor === primary[index].goalsFor &&
      primary[end].goalsAgainst === primary[index].goalsAgainst) end += 1;
    const group = primary.slice(index, end);
    if (group.length > 1) {
      const h2h = headToHead(group);
      group.sort((a, b) => {
        const ah = h2h.get(a.clubId), bh = h2h.get(b.clubId);
        return (bh.points - ah.points) ||
          ((bh.goalsFor - bh.goalsAgainst) - (ah.goalsFor - ah.goalsAgainst)) ||
          (bh.goalsFor - ah.goalsFor) ||
          (b.won - a.won) ||
          nameOf(a.clubId).localeCompare(nameOf(b.clubId));
      });
    }
    sorted.push(...group);
    index = end;
  }
  return sorted.map((row, position) => ({
    ...row,
    position: position + 1,
    qualified: position < LEAGUE_ADVANCING_TEAMS
  }));
}

/**
 * Single-season league phase records from every completed league-format cup.
 * Each row is one club in one season. "best" orders by highest goal
 * difference, then most goals scored, then fewest goals conceded. "worst"
 * reverses those three keys to lowest goal difference, fewest goals scored
 * and most goals conceded.
 */
export function getLeaguePhaseTeamRecords(completedTournaments = [], order = "best") {
  const worst = order === "worst";
  const rows = [];
  for (const tournament of completedTournaments ?? []) {
    if (tournament?.format !== "league" || !Array.isArray(tournament.leagueStandings)) continue;
    for (const row of tournament.leagueStandings) {
      const goalsFor = Number(row.goalsFor) || 0;
      const goalsAgainst = Number(row.goalsAgainst) || 0;
      rows.push({
        key: (tournament.worldId ?? tournament.worldNo ?? "w") + "-" +
          (tournament.id ?? tournament.number) + "-" + row.clubId,
        clubId: row.clubId,
        worldNo: tournament.worldNo ?? null,
        tournamentNo: tournament.number ?? null,
        completedAt: tournament.completedAt ?? null,
        cupChampion: tournament.championId === row.clubId,
        position: row.position ?? null,
        pot: row.pot ?? null,
        played: Number(row.played) || 0,
        won: Number(row.won) || 0,
        drawn: Number(row.drawn) || 0,
        lost: Number(row.lost) || 0,
        goalsFor,
        goalsAgainst,
        goalDifference: Number.isFinite(Number(row.goalDifference))
          ? Number(row.goalDifference) : goalsFor - goalsAgainst,
        points: Number(row.points) || 0
      });
    }
  }
  const nameOf = id => String(CLUB_BY_ID[id]?.name ?? id);
  return rows.sort((a, b) => {
    if (a.points !== b.points) {
      return worst ? a.points - b.points : b.points - a.points;
    }
    if (a.goalDifference !== b.goalDifference) {
      return worst ? a.goalDifference - b.goalDifference : b.goalDifference - a.goalDifference;
    }
    if (a.goalsFor !== b.goalsFor) {
      return worst ? a.goalsFor - b.goalsFor : b.goalsFor - a.goalsFor;
    }
    if (a.goalsAgainst !== b.goalsAgainst) {
      return worst ? b.goalsAgainst - a.goalsAgainst : a.goalsAgainst - b.goalsAgainst;
    }
    return nameOf(a.clubId).localeCompare(nameOf(b.clubId)) ||
      (Number(b.worldNo) - Number(a.worldNo)) ||
      (Number(b.tournamentNo) - Number(a.tournamentNo));
  });
}

/** Single-season league phase history for one club, newest first.
 *  Includes the active cup as soon as its league phase table exists (after Matchday 12). */
export function getClubLeaguePhaseSeasons(clubId, activeWorld = null, completedTournaments = []) {
  const seasons = [];
  const add = (tournament, worldNo, worldId, live) => {
    if (!clubId || tournament?.format !== "league" || !Array.isArray(tournament.leagueStandings)) return;
    const row = tournament.leagueStandings.find(item => item.clubId === clubId);
    if (!row) return;
    const goalsFor = Number(row.goalsFor) || 0;
    const goalsAgainst = Number(row.goalsAgainst) || 0;
    const position = row.position ?? null;
    seasons.push({
      key: (worldId ?? worldNo ?? "w") + "-" + (tournament.id ?? tournament.number) + "-" + clubId,
      worldNo: worldNo ?? null,
      worldId: worldId ?? null,
      tournamentNo: tournament.number ?? null,
      completedAt: tournament.completedAt ?? null,
      live: Boolean(live),
      cupChampion: tournament.championId === clubId,
      position,
      pot: row.pot ?? null,
      played: Number(row.played) || 0,
      won: Number(row.won) || 0,
      drawn: Number(row.drawn) || 0,
      lost: Number(row.lost) || 0,
      goalsFor,
      goalsAgainst,
      goalDifference: Number.isFinite(Number(row.goalDifference))
        ? Number(row.goalDifference) : goalsFor - goalsAgainst,
      points: Number(row.points) || 0,
      qualified: position !== null && position <= LEAGUE_ADVANCING_TEAMS
    });
  };
  for (const tournament of completedTournaments ?? []) {
    add(tournament, tournament.worldNo, tournament.worldId, false);
  }
  const current = activeWorld?.currentTournament;
  if (current && current.format === "league" && Array.isArray(current.leagueStandings) && !current.championId) {
    add(current, activeWorld.number ?? null, activeWorld.id ?? null, true);
  }
  return seasons.sort((a, b) =>
    (Number(b.worldNo) - Number(a.worldNo)) || (Number(b.tournamentNo) - Number(a.tournamentNo))
  );
}

function scheduleRound(world, tournament, entrants, roundNameOverride = null, drawOverride = null) {
  const seed = hashSeed(
    world.id + ":" + tournament.number + ":" + (tournament.attempt ?? 0) + ":" +
    (tournament.roundNo + 1) + ":" + world.matchHistory.length + ":" + entrants.join("|")
  );
  const draw = drawOverride ?? createRoundDraw(
    entrants,
    Object.fromEntries(Object.entries(world.teams).map(([id, team]) => [id, team.elo])),
    seed
  );

  tournament.roundNo += 1;
  tournament.currentEntrants = [...entrants];
  tournament.byes = draw.byes;
  tournament.roundName = roundNameOverride ?? draw.roundName;
  tournament.targetNextRound = draw.targetNextRound;
  const stage = tournament.phase === "league" ? "league" : "knockout";
  tournament.roundMatches = draw.pairings.map(([homeId, awayId], index) => ({
    id: tournament.id + "-R" + tournament.roundNo + "-M" + (index + 1),
    homeId,
    awayId,
    stage,
    status: "scheduled"
  }));
}
function captureTournamentBaseline(world) {
  return Object.fromEntries(Object.entries(world.teams).map(([id, team]) => [id, {
    elo:team.elo, peakElo:team.peakElo, stats:clone(team.stats),
    bestRank:team.bestRank, rankHistoryLength:team.rankHistory.length
  }]));
}

export function startTournament(inputWorld, formatOverride = null) {
  const world = cloneWorldForWrite(inputWorld);
  if (world.liveMatch || (world.currentTournament && !world.currentTournament.championId)) return world;
  const number = world.completedTournaments.length + 1;
  const allEntrants = CLUBS.map((club) => club.id);
  const format = normalizeCupFormat(formatOverride ?? world.settings?.cupFormat);
  const eloById = Object.fromEntries(Object.entries(world.teams).map(([id, team]) => [id, team.elo]));
  const attempt = Number(world.tournamentAttempt ?? 0);
  if (format === "league") {
    // Cut the field to 936 clubs for the league phase. The lowest-ranked
    // clubs play a single-leg qualifying round; each tie removes one club.
    const rankedEntrants = [...allEntrants].sort((a, b) =>
      (world.teams[b].elo - world.teams[a].elo) ||
      String(CLUB_BY_ID[a]?.name ?? a).localeCompare(String(CLUB_BY_ID[b]?.name ?? b))
    );
    const leagueTarget = Math.min(LEAGUE_PHASE_TEAMS, rankedEntrants.length);
    const excess = Math.max(0, rankedEntrants.length - leagueTarget);
    const qualifyingCount = Math.min(rankedEntrants.length - 1, excess * 2);
    const qualifyingEntrants = qualifyingCount > 0 ? rankedEntrants.slice(-qualifyingCount) : [];
    const directEntrants = rankedEntrants.slice(0, rankedEntrants.length - qualifyingCount);
    const tournament = {
      id: world.id + "-cup-" + number + "-attempt-" + attempt,
      number, attempt, format:"league",
      phase: qualifyingCount > 0 ? "qualifying" : "league",
      entrants: allEntrants,
      currentEntrants: qualifyingCount > 0 ? qualifyingEntrants : directEntrants,
      preliminaryTeamCount: 0, directEntryCount: directEntrants.length, directEntrants,
      qualifyingTeamCount: qualifyingCount, leagueTargetTeamCount: leagueTarget,
      leagueEntrants: qualifyingCount > 0 ? null : directEntrants,
      roundNo: 0, roundName: "Preparing draw", roundMatches: [], byes: [],
      leagueRounds: [], leagueMatchday: 0, leagueRoundCount: 0,
      pots: {}, leagueStandings: null,
      championId: null, startedAt: new Date().toISOString(), eliminated: {},
      beforeTournament: captureTournamentBaseline(world)
    };
    world.currentTournament = tournament;
    if (qualifyingCount > 0) {
      const seed = hashSeed(world.id + ":cup:" + number + ":attempt:" + attempt + ":league-qualifying:" + world.matchHistory.length);
      const draw = createOpenCutDraw(qualifyingEntrants, qualifyingCount / 2, seed, "Qualifying Round");
      scheduleRound(world, tournament, qualifyingEntrants, "Qualifying Round", draw);
      return world;
    }
    const seed = hashSeed(world.id + ":cup:" + number + ":attempt:" + attempt + ":league:" + world.matchHistory.length);
    const schedule = buildLeaguePhaseSchedule(directEntrants, eloById, seed);
    tournament.leagueEntrants = directEntrants;
    tournament.leagueRounds = schedule.rounds;
    tournament.leagueRoundCount = schedule.rounds.length;
    tournament.pots = schedule.potById;
    scheduleLeagueMatchday(world, tournament, 1);
    return world;
  }
  // The 555 lowest-rated clubs enter the preliminary round. Entry is based on
  // the live global Elo ladder, not association membership or league tier.
  // The highest-rated club within this bottom group receives the mathematical bye.
  const rankedEntrants = [...allEntrants].sort((a, b) =>
    (world.teams[b].elo - world.teams[a].elo) ||
    String(CLUB_BY_ID[a]?.name ?? a).localeCompare(String(CLUB_BY_ID[b]?.name ?? b))
  );
  const preliminaryEntrantCount = Math.min(555, Math.max(0, rankedEntrants.length - 1));
  const preliminaryEntrants = rankedEntrants.slice(-preliminaryEntrantCount);
  const directEntrants = rankedEntrants.slice(0, rankedEntrants.length - preliminaryEntrantCount);
  const tournament = {
    id:world.id + "-cup-" + number + "-attempt-" + attempt,
    number, attempt, format:"knockout", phase:"preliminary",
    entrants:allEntrants, currentEntrants:preliminaryEntrants,
    preliminaryTeamCount:preliminaryEntrants.length, directEntryCount:directEntrants.length,
    directEntrants, roundNo:0, roundName:"Preparing draw", roundMatches:[], byes:[],
    championId:null, startedAt:new Date().toISOString(), eliminated:{},
    beforeTournament:captureTournamentBaseline(world)
  };
  world.currentTournament = tournament;
  const seed = hashSeed(world.id + ":cup:" + number + ":attempt:" + attempt + ":preliminary:" + world.matchHistory.length);
  const draw = createSmallLeaguePreliminaryDraw(preliminaryEntrants, eloById, seed);
  scheduleRound(world, tournament, preliminaryEntrants, "Preliminary Round", draw);
  return world;
}

export function nextScheduledFixture(world) {
  return world.currentTournament?.roundMatches.find((fixture) => fixture.status === "scheduled") ?? null;
}
function sampleMatchForm(seed) {
  const random = makeRandom(hashSeed(String(seed) + ":match-form"));
  const sample = () => {
    let total = 0;
    for (let i = 0; i < 6; i += 1) total += random();
    // Normal match-day form has an SD of about 117 Elo per side.
    let swing = Math.round((total - 3) * 165);
    // Rare exceptional/disastrous performances create a genuine long tail:
    // a great day can make a favourite look unstoppable, while a bad one can
    // turn a routine win into a major upset or an unusually heavy defeat.
    const tail = random();
    if (tail < 0.015) swing += 300;
    else if (tail < 0.03) swing -= 300;
    return swing;
  };
  return { home: sample(), away: sample() };
}

function startMatchMutable(world, fixtureId) {
  if (world.liveMatch || !world.currentTournament) return world;
  const matches = world.currentTournament.roundMatches;
  let fixtureIndex = matches.findIndex((item) => item.id === fixtureId);
  if (fixtureIndex < 0) fixtureIndex = matches.findIndex((item) => item.status === "scheduled");
  const fixture = fixtureIndex >= 0 ? matches[fixtureIndex] : null;
  if (!fixture || fixture.status !== "scheduled") return world;
  world.completedLiveMatch = null;
  matches[fixtureIndex] = { ...fixture, status: "live" };
  const tournament = world.currentTournament;
  const seed = hashSeed(fixture.id + ":" + world.seed + ":" + world.matchHistory.length);
  const matchForm = sampleMatchForm(seed);
  world.liveMatch = {
    fixtureId: fixture.id,
    homeId: fixture.homeId,
    awayId: fixture.awayId,
    homeFormElo: matchForm.home,
    awayFormElo: matchForm.away,
    tournamentNo: tournament.number,
    roundName: tournament.roundName,
    minute: 0,
    phase: "first-half",
    homeScore: 0,
    awayScore: 0,
    homeStats: emptyMatchStats(),
    awayStats: emptyMatchStats(),
    events: [{
      minute: 0, kind: "kickoff",
      text: "Kick-off! " + CLUB_BY_ID[fixture.homeId].name + " face " + CLUB_BY_ID[fixture.awayId].name + ".",
      homeScore: 0, awayScore: 0
    }],
    rngState: seed || 1,
    penaltyScore: null
  };
  return world;
}
export function startMatch(inputWorld, fixtureId) {
  return startMatchMutable(cloneWorldForWrite(inputWorld), fixtureId);
}

function randomNext(match) {
  let value = match.rngState | 0;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  match.rngState = value >>> 0;
  return (match.rngState >>> 0) / 4294967296;
}
function emit(match, kind, text) {
  match.events.push({
    minute: match.minute,
    kind,
    text,
    homeScore: match.homeScore,
    awayScore: match.awayScore
  });
}
function simulatePenalties(match) {
  let home = 0;
  let away = 0;
  let homeTaken = 0;
  let awayTaken = 0;
  for (let kick = 0; kick < 10; kick += 1) {
    const isHome = kick % 2 === 0;
    const scored = randomNext(match) < 0.74;
    if (isHome) {
      homeTaken += 1;
      if (scored) home += 1;
    } else {
      awayTaken += 1;
      if (scored) away += 1;
    }
    emit(match, "penalty", (isHome ? "Home" : "Away") + " penalty " + (scored ? "scored." : "missed or saved."));
    if (home > away + (5 - awayTaken) && homeTaken >= 3) break;
    if (away > home + (5 - homeTaken) && awayTaken >= 3) break;
  }
  let sudden = 0;
  while (home === away && sudden < 12) {
    sudden += 1;
    const homeScores = randomNext(match) < 0.72;
    const awayScores = randomNext(match) < 0.72;
    if (homeScores) home += 1;
    if (awayScores) away += 1;
    emit(match, "penalty", "Sudden death: home " + (homeScores ? "score" : "miss") + ", away " + (awayScores ? "score" : "miss") + ".");
  }
  if (home === away) {
    if (randomNext(match) < 0.5) home += 1;
    else away += 1;
  }
  match.penaltyScore = { home, away };
  emit(match, "penalty", "Shoot-out " + home + "–" + away + ". " + (home > away ? "Home" : "Away") + " progress.");
}
export function calculateEloChange(homeElo, awayElo, homeOutcome, kFactor = 40) {
  const expectedHome = 1 / (1 + (10 ** ((awayElo - homeElo) / 400)));
  const deltaHome = Math.round(kFactor * (homeOutcome - expectedHome));
  return { expectedHome, deltaHome, deltaAway: -deltaHome };
}


function poissonDistribution(mean, maxGoals = 60) {
  const probabilities = Array(maxGoals + 1).fill(0);
  probabilities[0] = Math.exp(-mean);
  for (let goals = 1; goals <= maxGoals; goals += 1) {
    probabilities[goals] = probabilities[goals - 1] * mean / goals;
  }
  const total = probabilities.reduce((sum, value) => sum + value, 0) || 1;
  return probabilities.map((value) => value / total);
}

// The forecast uses the same non-linear possession, shot-volume and xG curves
// as the minute-by-minute engine, so displayed winner odds describe the actual
// scoring model rather than a generic Elo-only win estimate.
function predictOutcomeAtDifference(eloDifference) {
  const homePossession = clamp(
    1 / (1 + 10 ** (-eloDifference / 700)),
    0.08,
    0.92
  );
  const homeVolume = 2 ** clamp(eloDifference / 700, -2, 2);
  const awayVolume = 2 ** clamp(-eloDifference / 700, -2, 2);
  const homeQuality = 2 ** clamp(eloDifference / 850, -1.5, 1.5);
  const awayQuality = 2 ** clamp(-eloDifference / 850, -1.5, 1.5);
  const homeShotChance = clamp(0.19 * homeVolume, 0.025, 0.58);
  const awayShotChance = clamp(0.19 * awayVolume, 0.025, 0.58);
  const homeShotXg = clamp(0.125 * homeQuality, 0.008, 0.48);
  const awayShotXg = clamp(0.125 * awayQuality, 0.008, 0.48);
  const homeExpectedGoals = 90 * homePossession * homeShotChance * homeShotXg;
  const awayExpectedGoals = 90 * (1 - homePossession) * awayShotChance * awayShotXg;
  const homeScores = poissonDistribution(homeExpectedGoals);
  const awayScores = poissonDistribution(awayExpectedGoals);
  let homeWin = 0;
  let awayWin = 0;
  let draw = 0;
  let homeBelow = 0;
  let awayBelow = 0;
  for (let goals = 0; goals < homeScores.length; goals += 1) {
    homeWin += homeScores[goals] * awayBelow;
    awayWin += awayScores[goals] * homeBelow;
    draw += homeScores[goals] * awayScores[goals];
    homeBelow += homeScores[goals];
    awayBelow += awayScores[goals];
  }
  return { homeExpectedGoals, awayExpectedGoals, homeWinProbability: homeWin + draw / 2,
    awayWinProbability: awayWin + draw / 2, drawProbability: draw };
}

// Forecasts average over match-day performance variation. It allows favourites
// to remain favourites over the long run while admitting that either team can
// have an unusually good or bad day, including occasional high-margin defeats.
export function predictMatchOutcome(homeElo, awayElo) {
  const baseDifference = effectiveMatchDifference(homeElo - awayElo) + HOME_ADVANTAGE_ELO;
  const commonFormSamples = [
    { offset: -330, weight: 0.0625 },
    { offset: -165, weight: 0.25 },
    { offset: 0, weight: 0.375 },
    { offset: 165, weight: 0.25 },
    { offset: 330, weight: 0.0625 }
  ];
  // Two independent teams each have a 3% rare-form tail: +/-300 Elo.
  // Convolve those tails with the common form distribution so forecast odds
  // include the same long-tail results that the match simulator can produce.
  const samples = [
    ...commonFormSamples.map((sample) => ({ offset: sample.offset, weight: sample.weight * 0.9409 })),
    { offset: -300, weight: 0.0291 },
    { offset: 300, weight: 0.0291 },
    { offset: -600, weight: 0.000225 },
    { offset: 0, weight: 0.00045 },
    { offset: 600, weight: 0.000225 }
  ];
  const formDifference = (offset) =>
    getMatchFormDifference(homeElo, awayElo, offset, 0);
  const predictions = samples.map((sample) => ({
    ...predictOutcomeAtDifference(baseDifference + formDifference(sample.offset)),
    weight: sample.weight
  }));
  const weighted = (key) => predictions.reduce((sum, result) => sum + result[key] * result.weight, 0);
  return {
    homeExpectedGoals: Math.round(weighted("homeExpectedGoals") * 100) / 100,
    awayExpectedGoals: Math.round(weighted("awayExpectedGoals") * 100) / 100,
    drawProbability: weighted("drawProbability"),
    homeWinProbability: weighted("homeWinProbability"),
    awayWinProbability: weighted("awayWinProbability")
  };
}

export function getTournamentRoundHistory(world, tournamentNo = world.currentTournament?.number) {
  const records = (world.matchHistory ?? [])
    .filter((record) =>
      Number(record.tournamentNo) === Number(tournamentNo) && record.roundName
    )
    .sort((a, b) =>
      String(a.playedAt ?? "").localeCompare(String(b.playedAt ?? "")) ||
      String(a.id).localeCompare(String(b.id))
    );
  const grouped = new Map();
  for (const record of records) {
    if (!grouped.has(record.roundName)) grouped.set(record.roundName, []);
    grouped.get(record.roundName).push({
      ...record,
      status: "played",
      recordId: record.id
    });
  }
  return [...grouped.entries()].map(([roundName, fixtures]) => ({
    roundName,
    fixtures
  }));
}


const UEFA_ASSOCIATION_BASE_COEFFICIENTS = {
  "England":109.019,"Italy":93.446,"Spain":87.743,"Germany":86.259,"France":73.439,
  "Portugal":70.150,"Belgium":65.250,"Netherlands":57.395,"Türkiye":54.675,"Greece":47.612,
  "Czechia":47.125,"Poland":46.125,"Denmark":42.306,"Norway":41.612,"Cyprus":35.443,
  "Switzerland":32.200,"Austria":30.050,"Hungary":29.562,"Croatia":27.906,"Scotland":27.250,
  "Sweden":27.000,"Romania":26.125,"Ukraine":24.837,"Azerbaijan":24.187,"Israel":24.125,
  "Slovenia":23.843,"Slovakia":22.375,"Bulgaria":22.062,"Serbia":19.250,"Russia":17.332,
  "Iceland":17.020,"Republic of Ireland":16.343,"Armenia":15.812,"Latvia":14.625,
  "Bosnia and Herzegovina":14.468,"Kosovo":14.031,"Finland":13.875,"Kazakhstan":13.375,
  "Moldova":10.250,"Albania":10.000,"Faroe Islands":9.875,"North Macedonia":8.967,
  "Belarus":8.708,"Lithuania":8.625,"Andorra":8.498,"Gibraltar":7.874,"Malta":7.625,
  "Georgia":7.250,"Estonia":7.041,"Northern Ireland":6.625,"Luxembourg":6.250,
  "Montenegro":5.833,"Wales":4.499,"Liechtenstein":11.000,"San Marino":2.998
};
const UEFA_CLUB_STAGE_BONUS = new Map([
  ["round of 16",1.5],["quarter-finals",1.5],["semi-finals",1.5],["final",1.5]
]);
const truncateCoefficient = (value) => Math.floor((value + 1e-9) * 1000) / 1000;

/**
 * UEFA-style association coefficient table for the Madness competition.
 * Every club in this simulator field enters each tournament, so the season
 * denominator is the number of clubs from that association in CLUBS.
 * This is deliberately shown as a simulator overlay, not an official UEFA result.
 */
export function getAssociationCoefficientRankings(records = [], clubs = CLUBS) {
  const associationSizes = new Map(
    Object.keys(UEFA_ASSOCIATION_BASE_COEFFICIENTS).map(association => [association, 0])
  );
  const clubById = new Map(clubs.map(club => [club.id, club]));
  for (const club of clubs) {
    associationSizes.set(club.association, (associationSizes.get(club.association) ?? 0) + 1);
  }
  const seasons = new Map();
  for (const record of records) {
    if (!record?.homeId || !record?.awayId) continue;
    const worldKey = record.worldId ?? record.worldNo ?? "world";
    const cupKey = record.tournamentNo ?? record.id ?? "cup";
    const key = String(worldKey) + ":" + String(cupKey);
    if (!seasons.has(key)) {
      seasons.set(key, {
        key,
        worldNo: Number(record.worldNo) || 0,
        tournamentNo: Number(record.tournamentNo) || 0,
        latestDate: record.playedAt ?? "",
        completed: false,
        records: []
      });
    }
    const season = seasons.get(key);
    if (String(record.playedAt ?? "") > String(season.latestDate ?? "")) season.latestDate = record.playedAt;
    if (String(record.roundName ?? "").toLowerCase() === "final") season.completed = true;
    season.records.push(record);
  }
  // A Madness season only counts once its cup final has been played.
  const orderedSeasons = [...seasons.values()].filter(season => season.completed).sort((a,b) =>
    (a.worldNo - b.worldNo) ||
    (a.tournamentNo - b.tournamentNo) ||
    String(a.latestDate).localeCompare(String(b.latestDate))
  );
  const selectedSeasons = orderedSeasons.slice(-5);
  const madnessOnly = orderedSeasons.length >= 5;
  const byAssociation = new Map([...associationSizes.keys()].map(association => [association, []]));

  const seasonRows = selectedSeasons.map((season) => {
    const points = new Map([...associationSizes.keys()].map(association => [association, 0]));
    for (const record of season.records) {
      const home = clubById.get(record.homeId);
      const away = clubById.get(record.awayId);
      if (!home || !away) continue;
      const qualifying = /preliminary|qualifying|play[ -]?off/i.test(record.roundName ?? "");
      // UEFA Annex D.7 adapts points for single-leg ties: 3/2/1
      // for win/draw/loss, halved for qualifying and play-off matches.
      const winPoints = qualifying ? 1.5 : 3;
      const drawPoints = qualifying ? 1 : 2;
      const lossPoints = qualifying ? 0.5 : 1;
      let homePoints = drawPoints;
      let awayPoints = drawPoints;
      if (record.homeScore > record.awayScore) {
        homePoints = winPoints; awayPoints = lossPoints;
      } else if (record.awayScore > record.homeScore) {
        homePoints = lossPoints; awayPoints = winPoints;
      }
      points.set(home.association, (points.get(home.association) ?? 0) + homePoints);
      points.set(away.association, (points.get(away.association) ?? 0) + awayPoints);
      const bonus = UEFA_CLUB_STAGE_BONUS.get(String(record.roundName ?? "").toLowerCase()) ?? 0;
      if (bonus) {
        points.set(home.association, (points.get(home.association) ?? 0) + bonus);
        points.set(away.association, (points.get(away.association) ?? 0) + bonus);
      }
    }
    const coefficients = {};
    for (const [association, count] of associationSizes.entries()) {
      coefficients[association] = count ? truncateCoefficient((points.get(association) ?? 0) / count) : 0;
      byAssociation.get(association).push(coefficients[association]);
    }
    return {
      key: season.key,
      worldNo: season.worldNo,
      tournamentNo: season.tournamentNo,
      latestDate: season.latestDate,
      coefficients
    };
  });

  const rows = [...associationSizes.entries()].map(([association, clubCount]) => {
    const uefaStartingBaseline = UEFA_ASSOCIATION_BASE_COEFFICIENTS[association] ?? 0;
    const baseCoefficient = madnessOnly ? 0 : uefaStartingBaseline;
    const seasonCoefficients = byAssociation.get(association) ?? [];
    const madnessCoefficient = truncateCoefficient(seasonCoefficients.reduce((sum,value) => sum + value, 0));
    return {
      association,
      clubCount,
      baseCoefficient,
      uefaStartingBaseline,
      madnessCoefficient,
      currentSeasonCoefficient: seasonCoefficients.at(-1) ?? 0,
      seasonCount: selectedSeasons.length,
      completedCupCount: orderedSeasons.length,
      coefficientMode: madnessOnly ? "madness-only" : "uefa-transition",
      latestSeasonLabel: selectedSeasons.length
        ? "World " + selectedSeasons.at(-1).worldNo + " · Cup " + selectedSeasons.at(-1).tournamentNo
        : "No completed simulator cup",
      projectedCoefficient: truncateCoefficient(baseCoefficient + madnessCoefficient)
    };
  }).sort((a,b) =>
    (b.projectedCoefficient - a.projectedCoefficient) ||
    (b.baseCoefficient - a.baseCoefficient) ||
    a.association.localeCompare(b.association)
  );
  return rows.map((row,index) => {
    const rank = index + 1;
    const starRating = rank <= 5 ? 5 : rank <= 10 ? 4 : rank <= 20 ? 3 : rank <= 35 ? 2 : 1;
    return { ...row, rank, starRating, stars: "★".repeat(starRating) };
  });
}

export function getAllTimeClubRecords(records = [], completedTournaments = [], clubs = CLUBS) {
  const stats = Object.fromEntries(clubs.map(club => [club.id, {
    clubId: club.id, matches: 0, wins: 0, losses: 0, goalsFor: 0, goalsAgainst: 0,
    cleanSheets: 0, titles: 0
  }]));
  for (const record of records) {
    const home = stats[record.homeId];
    const away = stats[record.awayId];
    if (!home || !away) continue;
    home.matches += 1; away.matches += 1;
    home.goalsFor += Number(record.homeScore) || 0;
    home.goalsAgainst += Number(record.awayScore) || 0;
    away.goalsFor += Number(record.awayScore) || 0;
    away.goalsAgainst += Number(record.homeScore) || 0;
    if ((Number(record.awayScore) || 0) === 0) home.cleanSheets += 1;
    if ((Number(record.homeScore) || 0) === 0) away.cleanSheets += 1;
    if (record.winnerId === record.homeId) { home.wins += 1; away.losses += 1; }
    else if (record.winnerId === record.awayId) { away.wins += 1; home.losses += 1; }
  }
  for (const tournament of completedTournaments) {
    if (stats[tournament.championId]) stats[tournament.championId].titles += 1;
  }
  const values = Object.values(stats).map(item => ({
    ...item,
    goalDifference: item.goalsFor - item.goalsAgainst,
    winRate: item.matches ? item.wins / item.matches * 100 : 0
  }));
  const top = (key, minimumMatches = 0) => values
    .filter(item => item.matches >= minimumMatches && item[key] > 0)
    .sort((a,b) => (b[key] - a[key]) || (b.wins - a.wins) || a.clubId.localeCompare(b.clubId))
    .slice(0,10);
  return {
    stats: values,
    mostTitles: top("titles"),
    mostWins: top("wins"),
    mostGoals: top("goalsFor"),
    mostMatches: top("matches"),
    mostCleanSheets: top("cleanSheets"),
    bestWinRate: values.filter(item => item.matches >= 10)
      .sort((a,b) => (b.winRate - a.winRate) || (b.wins - a.wins)).slice(0,10)
  };
}

/** Filter underdog wins by the winner's pre-match probability. */
export function filterUpsetsByWinChance(upsets = [], includeMinor = false) {
  return upsets.filter(record => {
    const chance = Number(record?.winnerWinProbability ?? (100 - Number(record?.upsetProbability)));
    return Number.isFinite(chance) && (includeMinor ? chance < 50 : chance <= 33.3);
  });
}

export function getUpsetLeaderboard(records = []) {
  const upsets = [];
  for (const record of records) {
    const severity = Number.isFinite(record?.upsetProbability)
      ? Number(record.upsetProbability)
      : Number.isFinite(record?.winnerWinProbability)
        ? 100 - Number(record.winnerWinProbability)
        : null;
    if (severity === null || severity <= 50) continue;
    upsets.push(severity === record.upsetProbability ? record : { ...record, upsetProbability: severity });
  }
  return upsets.sort((a, b) =>
    (b.upsetProbability - a.upsetProbability) ||
    (Math.abs(b.homeScore - b.awayScore) - Math.abs(a.homeScore - a.awayScore)) ||
    String(b.playedAt ?? "").localeCompare(String(a.playedAt ?? ""))
  );
}

function finishMatch(world, match) {
  const homeTeam = world.teams[match.homeId];
  const awayTeam = world.teams[match.awayId];
  const homeBefore = homeTeam.elo;
  const awayBefore = awayTeam.elo;
  const fixtureIndex = world.currentTournament?.roundMatches.findIndex((item) => item.id === match.fixtureId) ?? -1;
  const fixture = fixtureIndex >= 0 ? world.currentTournament.roundMatches[fixtureIndex] : null;
  const isDraw = match.homeScore === match.awayScore && !match.penaltyScore;
  const homeWon = match.homeScore > match.awayScore
    || (match.homeScore === match.awayScore && (match.penaltyScore?.home ?? 0) > (match.penaltyScore?.away ?? 0));
  const homeOutcome = homeWon ? 1 : isDraw ? 0.5 : 0;
  const ratingChange = calculateEloChange(homeBefore + HOME_ADVANTAGE_ELO, awayBefore, homeOutcome, 40);
  const dynamicEloEnabled = world.settings?.dynamicElo !== false;
  const deltaHome = dynamicEloEnabled ? ratingChange.deltaHome : 0;
  const deltaAway = dynamicEloEnabled ? ratingChange.deltaAway : 0;
  homeTeam.elo = Math.max(700, homeBefore + deltaHome);
  awayTeam.elo = Math.max(700, awayBefore + deltaAway);
  homeTeam.peakElo = Math.max(homeTeam.peakElo, homeTeam.elo);
  awayTeam.peakElo = Math.max(awayTeam.peakElo, awayTeam.elo);

  homeTeam.stats.matches += 1;
  awayTeam.stats.matches += 1;
  homeTeam.stats.draws ??= 0;
  awayTeam.stats.draws ??= 0;
  if (isDraw) {
    homeTeam.stats.draws += 1;
    awayTeam.stats.draws += 1;
  } else if (homeWon) {
    homeTeam.stats.wins += 1;
    awayTeam.stats.losses += 1;
  } else {
    awayTeam.stats.wins += 1;
    homeTeam.stats.losses += 1;
  }
  homeTeam.stats.goalsFor += match.homeScore;
  homeTeam.stats.goalsAgainst += match.awayScore;
  awayTeam.stats.goalsFor += match.awayScore;
  awayTeam.stats.goalsAgainst += match.homeScore;

  const winnerId = isDraw ? null : homeWon ? match.homeId : match.awayId;
  const stage = fixture?.stage ?? (String(match.roundName ?? "").startsWith("League Phase") ? "league" : "knockout");
  const forecast = predictMatchOutcome(homeBefore, awayBefore);
  const winnerExpected = isDraw
    ? 0
    : homeWon ? forecast.homeWinProbability : forecast.awayWinProbability;
  const record = {
    id: match.fixtureId,
    fixtureId: match.fixtureId,
    worldNo: world.number,
    worldId: world.id,
    tournamentNo: match.tournamentNo,
    roundName: match.roundName,
    stage,
    homeId: match.homeId,
    awayId: match.awayId,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    winnerId,
    winnerBy: isDraw ? "draw" : match.penaltyScore ? "penalties" : "score",
    penaltyScore: match.penaltyScore,
    eloBefore: { home: homeBefore, away: awayBefore },
    eloAfter: { home: homeTeam.elo, away: awayTeam.elo },
    eloDeltaHome: deltaHome,
    eloDeltaAway: deltaAway,
    dynamicEloEnabled,
    upsetProbability: isDraw ? 0 : Math.round((1 - winnerExpected) * 1000) / 10,
    winnerWinProbability: isDraw ? 0 : Math.round(winnerExpected * 1000) / 10,
    preMatchExpectedGoals: {home:forecast.homeExpectedGoals,away:forecast.awayExpectedGoals},
    homeStats: { ...match.homeStats },
    awayStats: { ...match.awayStats },
    events: Array.isArray(match.events) ? match.events.slice() : match.events,
    playedAt: new Date().toISOString()
  };
  if (ownedMatchHistories.has(world)) {
    world.matchHistory.push(record);
  } else {
    world.matchHistory = [...(world.matchHistory ?? []), record];
    ownedMatchHistories.add(world);
  }
  if (fixture) {
    world.currentTournament.roundMatches[fixtureIndex] = {
      ...fixture,
      status: "played",
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      winnerId,
      winnerBy: record.winnerBy,
      penaltyScore: match.penaltyScore ? { ...match.penaltyScore } : match.penaltyScore,
      recordId: record.id
    };
  }
  world.completedLiveMatch = {
    ...clone(match),
    phase: "full-time",
    isComplete: true,
    recordId: record.id,
    winnerId,
    winnerBy: record.winnerBy
  };
  world.liveMatch = null;
  return record;
}

function completeLeagueQualifying(world, tournament) {
  const winners = [];
  const losers = [];
  for (const fixture of tournament.roundMatches) {
    winners.push(fixture.winnerId);
    losers.push(fixture.homeId === fixture.winnerId ? fixture.awayId : fixture.homeId);
  }
  const leagueEntrants = [...winners, ...(tournament.directEntrants ?? [])];
  for (const id of losers) {
    tournament.eliminated[id] = {
      roundName: "Qualifying Round",
      remainingTeams: leagueEntrants.length,
      eliminatedAt: new Date().toISOString()
    };
  }
  tournament.leagueEntrants = leagueEntrants;
  tournament.currentEntrants = leagueEntrants;
  tournament.directEntrants = [];
  const eloById = Object.fromEntries(Object.entries(world.teams).map(([id, team]) => [id, team.elo]));
  const seed = hashSeed(world.id + ":cup:" + tournament.number + ":attempt:" + (tournament.attempt ?? 0) + ":league-schedule:" + world.matchHistory.length);
  const schedule = buildLeaguePhaseSchedule(leagueEntrants, eloById, seed);
  tournament.leagueRounds = schedule.rounds;
  tournament.leagueRoundCount = schedule.rounds.length;
  tournament.pots = schedule.potById;
  tournament.leagueMatchday = 0;
  tournament.phase = "league";
  scheduleLeagueMatchday(world, tournament, 1);
}

function completeLeagueMatchday(world, tournament) {
  if (tournament.leagueMatchday < tournament.leagueRoundCount) {
    scheduleLeagueMatchday(world, tournament, tournament.leagueMatchday + 1);
    return;
  }
  const standings = computeLeagueStandings(tournament, world.matchHistory);
  tournament.leagueStandings = standings;
  const advancing = standings.slice(0, LEAGUE_ADVANCING_TEAMS).map(row => row.clubId);
  for (const row of standings.slice(LEAGUE_ADVANCING_TEAMS)) {
    tournament.eliminated[row.clubId] = {
      roundName: "League Phase",
      remainingTeams: LEAGUE_ADVANCING_TEAMS,
      eliminatedAt: new Date().toISOString()
    };
  }
  tournament.phase = "main";
  scheduleRound(world, tournament, advancing);
}

function completeRound(world) {
  const tournament = world.currentTournament;
  if (!tournament) return;
  if (!tournament.roundMatches.every((fixture) => fixture.status === "played")) return;
  // Store a complete global ranking snapshot once per finished round, not
  // hundreds of noisy half-round snapshots for teams that did not play.
  addRankSnapshots(world, tournament.entrants, "After " + tournament.roundName);
  if (tournament.phase === "league") {
    completeLeagueMatchday(world, tournament);
    return;
  }
  if (tournament.format === "league" && tournament.phase === "qualifying") {
    completeLeagueQualifying(world, tournament);
    return;
  }
  const winners = [...tournament.byes];
  const losers = [];

  for (const fixture of tournament.roundMatches) {
    if (fixture.status !== "played") return;
    winners.push(fixture.winnerId);
    losers.push(fixture.homeId === fixture.winnerId ? fixture.awayId : fixture.homeId);
  }

  const remaining = winners.length + (tournament.phase === "preliminary" ? (tournament.directEntrants?.length ?? 0) : 0);
  for (const id of losers) {
    tournament.eliminated[id] = {
      roundName: tournament.roundName,
      remainingTeams: remaining,
      eliminatedAt: new Date().toISOString()
    };
  }

  if (winners.length === 1) {
    const championId = winners[0];
    const finalFixture = tournament.roundMatches[0];
    const runnerUpId = finalFixture.homeId === championId ? finalFixture.awayId : finalFixture.homeId;
    tournament.championId = championId;
    tournament.completedAt = new Date().toISOString();

    const placements = {};
    const leagueStandings = tournament.format === "league"
      ? clone(tournament.leagueStandings ?? computeLeagueStandings(tournament, world.matchHistory))
      : null;
    const leagueRowById = new Map((leagueStandings ?? []).map(row => [row.clubId, row]));
    const nextTeamHistory = { ...world.teamTournamentHistory };
    // entrants is the immutable full tournament field. It is never replaced
    // by the current round's survivors, so every club receives a final record.
    for (const id of tournament.entrants) {
      const eliminated = tournament.eliminated[id];
      const placement = id === championId
        ? { place: 1, result: "Champion", roundName: "Winner" }
        : id === runnerUpId
          ? { place: 2, result: "Runner-up", roundName: "Final" }
          : {
              place: (eliminated?.remainingTeams ?? 2) + 1,
              result: "Eliminated",
              roundName: eliminated?.roundName ?? "Unknown"
            };
      placements[id] = placement;

      const team = world.teams[id];
      if (!team) continue;
      team.stats.tournaments += 1;
      if (id === championId) team.stats.titles += 1;
      if (id === championId || id === runnerUpId) team.stats.finals += 1;
      const leagueRow = leagueRowById.get(id) ?? null;
      nextTeamHistory[id] = [{
        tournamentNo: tournament.number,
        worldNo: world.number,
        place: placement.place,
        result: placement.result,
        roundName: placement.roundName,
        championId,
        completedAt: tournament.completedAt,
        ...(leagueRow ? {
          leaguePhase: {
            position: leagueRow.position,
            pot: leagueRow.pot,
            played: leagueRow.played,
            won: leagueRow.won,
            drawn: leagueRow.drawn,
            lost: leagueRow.lost,
            goalsFor: leagueRow.goalsFor,
            goalsAgainst: leagueRow.goalsAgainst,
            goalDifference: leagueRow.goalDifference,
            points: leagueRow.points
          }
        } : {})
      }, ...(world.teamTournamentHistory[id] ?? [])];
    }
    world.teamTournamentHistory = nextTeamHistory;

    world.completedTournaments = [{
      id: tournament.id,
      number: tournament.number,
      format: tournament.format ?? "knockout",
      championId,
      runnerUpId,
      startedAt: tournament.startedAt,
      completedAt: tournament.completedAt,
      matchCount: world.matchHistory.filter((m) => m.tournamentNo === tournament.number).length,
      teamCount: tournament.entrants.length,
      qualifyingTeamCount: tournament.qualifyingTeamCount ?? 0,
      leagueEntrants: tournament.format === "league" ? clone(tournament.leagueEntrants ?? []) : null,
      leagueStandings,
      pots: tournament.format === "league" ? clone(tournament.pots ?? {}) : null,
      placements
    }, ...(world.completedTournaments ?? [])];
    return;
  }

  if (tournament.phase === "preliminary") {
    const qualifyingEntrants = [...winners, ...(tournament.directEntrants ?? [])];
    tournament.directEntrants = [];
    tournament.phase = "qualifying";
    const seed = hashSeed(world.id + ":cup:" + tournament.number + ":attempt:" + (tournament.attempt ?? 0) + ":qualifying");
    const openDraw = createOpenCutDraw(qualifyingEntrants, 512, seed, "Qualifying Round 2");
    scheduleRound(world, tournament, qualifyingEntrants, "Qualifying Round 2", openDraw);
    return;
  }

  tournament.phase = "main";
  scheduleRound(world, tournament, winners);
}
const HOME_ADVANTAGE_ELO = 15;

// When a lower-rated team builds a three-goal lead, the stronger side tends
// to take more risks and push higher. This is deliberately a scoreline-only
// correction: it does not prevent an underdog from winning a close match, and
// it does not weaken a favourite that is already dominating.
export function getComebackPressure(homeElo, awayElo, homeScore, awayScore, minute = 0) {
  const baseGap = homeElo - awayElo;
  const underdogLeading = (baseGap > 0 && awayScore > homeScore)
    || (baseGap < 0 && homeScore > awayScore);
  if (!underdogLeading) return 0;
  const margin = Math.abs(homeScore - awayScore);
  const gapScale = clamp(Math.abs(baseGap) / 600, 0.25, 1.25);

  // One-goal leads trigger from 80'; two-goal leads trigger from 75'.
  // Both receive a fresh late-extra-time push from 115' through full-time,
  // with pressure paused from 91' to 114'. Two-goal leads apply more pressure.
  if (margin === 1 || margin === 2) {
    const startMinute = margin === 2 ? 75 : 80;
    const lateRegulation = minute >= startMinute && minute <= 90;
    const lateExtraTime = minute >= 115 && minute <= 120;
    if (!lateRegulation && !lateExtraTime) return 0;
    const intensity = margin === 2 ? 190 : 95;
    return Math.round(intensity * gapScale);
  }

  // Keep the existing immediate comeback response for a three-goal underdog
  // lead (and stronger) unchanged.
  const steps = Math.min(4, Math.max(0, margin - 2));
  return Math.min(300, Math.round(steps * 95 * gapScale));
}

function stepMatchMutable(world) {
  const match = world.liveMatch;
  if (!match) return { world, finished: false, record: null };

  const home = world.teams[match.homeId];
  const away = world.teams[match.awayId];
  if (match.minute === 0) emit(match, "commentary", "Both sides settle into their shape.");
  match.minute += 1;

  // A small 15-Elo home edge models crowd, familiarity and travel effects.
  // Ordinary Elo gaps are softened for cup variance; huge gaps remain dominant.
  const rawBaseDifference = home.elo - away.elo;
  const comebackPressure = getComebackPressure(
    home.elo, away.elo, match.homeScore, match.awayScore, match.minute
  );
  const comebackDirection = match.homeScore < match.awayScore ? 1 : -1;
  const boundedFormDifference = getMatchFormDifference(
    home.elo, away.elo, match.homeFormElo, match.awayFormElo
  );
  const eloDifference = effectiveMatchDifference(rawBaseDifference) +
    boundedFormDifference + HOME_ADVANTAGE_ELO +
    comebackDirection * comebackPressure;
  // A 600–1,000 Elo gap must create a very visible on-pitch mismatch.
  // The old model capped every advantage at 0.45 and possession at 70%,
  // making PSG/Real Madrid play like only modest favourites against minnows.
  const homePossessionShare = clamp(
    1 / (1 + 10 ** (-eloDifference / 700)),
    0.08,
    0.92
  );
  const homeHasBall = randomNext(match) < homePossessionShare;
  const attackingId = homeHasBall ? match.homeId : match.awayId;
  const defendingId = homeHasBall ? match.awayId : match.homeId;
  const attackingTeam = world.teams[attackingId];
  const defendingTeam = world.teams[defendingId];
  const attackingClub = CLUB_BY_ID[attackingId];
  const attackStats = homeHasBall ? match.homeStats : match.awayStats;
  const defenceStats = homeHasBall ? match.awayStats : match.homeStats;
  const attackEdge = homeHasBall ? eloDifference : -eloDifference;
  const qualityEdge = Math.tanh(attackEdge / 600);
  const shotVolumeMultiplier = 2 ** clamp(attackEdge / 700, -2, 2);
  const shotQualityMultiplier = 2 ** clamp(attackEdge / 850, -1.5, 1.5);

  attackStats.possessionTicks += 1;
  const passes = 4 + Math.floor(randomNext(match) * 7);
  attackStats.passes += passes;
  attackStats.accuratePasses += Math.round(passes * clamp(0.75 + qualityEdge * 0.075 + randomNext(match) * 0.12, 0.62, 0.97));
  if (randomNext(match) < 0.13) defenceStats.tackles += 1;
  if (randomNext(match) < 0.075) defenceStats.fouls += 1;
  if (randomNext(match) < 0.055) attackStats.corners += 1;

  if (randomNext(match) < 0.026) {
    defenceStats.yellowCards += 1;
    emit(match, "card", "A yellow card is shown after a late challenge.");
  }
  if (randomNext(match) < 0.00045) {
    defenceStats.redCards += 1;
    emit(match, "card", "Red card! The defending side will finish with ten.");
  }

  // Better teams gain more possessions, create more attempts, and generate
  // higher-quality shots. Extreme gaps can produce genuinely huge scorelines.
  // Results remain random, but a 600-Elo mismatch should not behave like a coin flip.
  const shotChance = clamp(0.19 * shotVolumeMultiplier, 0.025, 0.58);
  if (randomNext(match) < shotChance) {
    attackStats.shots += 1;
    const xg = clamp(0.125 * shotQualityMultiplier * (0.85 + randomNext(match) * 0.30), 0.008, 0.48);
    attackStats.xg += xg;
    const onTargetChance = clamp(0.31 + qualityEdge * 0.11, 0.15, 0.50);
    const onTarget = randomNext(match) < onTargetChance;
    if (onTarget) attackStats.shotsOnTarget += 1;

    // A goal must be a shot on target. Convert the per-shot xG into a
    // conditional finishing probability so overall expected goals stay close
    // to xG rather than becoming artificially lower after this correction.
    const finishingMultiplier = 0.90 + randomNext(match) * 0.20;
    const goalChance = onTarget
      ? clamp((xg * finishingMultiplier) / onTargetChance, 0.006, 0.98)
      : 0;

    if (onTarget && randomNext(match) < goalChance) {
      if (homeHasBall) match.homeScore += 1;
      else match.awayScore += 1;
      emit(match, "goal", "GOAL! " + attackingClub.name + " score. " + match.homeScore + "–" + match.awayScore + ".");
    } else if (onTarget) {
      emit(match, "chance", attackingClub.name + " test the goalkeeper, who holds firm.");
    } else {
      emit(match, "chance", attackingClub.name + " fire narrowly wide.");
    }
  } else if (randomNext(match) < 0.065) {
    const lines = [
      attackingClub.name + " work the ball patiently through midfield.",
      attackingClub.name + " look to stretch the defence down the flank.",
      attackingClub.name + " are pressing high and forcing the issue.",
      attackingClub.name + " recycle possession and try to find a passing lane."
    ];
    emit(match, "commentary", lines[Math.floor(randomNext(match) * lines.length)]);
  }

  if (match.minute === 45) {
    emit(match, "halftime", "Half-time: " + match.homeScore + "–" + match.awayScore + ".");
    match.phase = "half-time";
  } else if (match.minute === 46) {
    emit(match, "commentary", "The second half is under way.");
    match.phase = "second-half";
  }

  // League phase matches end at 90 minutes, including draws. Knockout ties
  // level after 90 minutes still go to extra time and penalties.
  if (match.minute === 90) {
    const leagueFixture = world.currentTournament?.roundMatches?.find(item => item.id === match.fixtureId);
    const isLeagueMatch = leagueFixture?.stage === "league" ||
      (world.currentTournament?.phase === "league" && String(match.roundName ?? "").startsWith("League Phase"));
    if (match.homeScore !== match.awayScore || isLeagueMatch) {
      emit(match, "fulltime", "Full-time: " + match.homeScore + "–" + match.awayScore + ".");
      const record = finishMatch(world, match);
      completeRound(world);
      return { world, finished: true, record };
    }
    emit(match, "commentary", "The tie is level. We are going to extra time.");
    match.phase = "extra-time";
  }
  if (match.minute === 105) {
    emit(match, "commentary", "Half-time in extra time.");
    match.phase = "extra-time-second-half";
  }
  if (match.minute === 106) emit(match, "commentary", "The final period of extra time begins.");

  if (match.minute >= 120) {
    if (match.homeScore === match.awayScore) simulatePenalties(match);
    emit(match, "fulltime", "The match is over: " + match.homeScore + "–" + match.awayScore +
      (match.penaltyScore ? " (penalties " + match.penaltyScore.home + "–" + match.penaltyScore.away + ")." : "."));
    const record = finishMatch(world, match);
    completeRound(world);
    return { world, finished: true, record };
  }

  return { world, finished: false, record: null };
}
export function stepMatch(inputWorld) {
  return stepMatchMutable(cloneWorldForWrite(inputWorld));
}

export function simulateFixture(inputWorld, fixtureId) {
  let world = cloneWorldForWrite(inputWorld);
  if (!world.currentTournament || world.liveMatch) return {world, record:null};
  startMatchMutable(world, fixtureId);
  if (!world.liveMatch) return {world, record:null};
  let record = null;
  let guard = 0;
  while (world.liveMatch && guard < 130) {
    const result = stepMatchMutable(world);
    world = result.world;
    if (result.record) record = result.record;
    guard += 1;
  }
  return {world, record};
}

export function simulateRest(inputWorld) {
  let world = cloneWorldForWrite(inputWorld);
  const records = [];
  let guard = 0;
  while (world.liveMatch && guard < 130) {
    const result = stepMatchMutable(world);
    world = result.world;
    if (result.record) records.push(result.record);
    guard += 1;
  }
  return { world, records };
}

export function simulateRound(inputWorld) {
  let world = cloneWorldForWrite(inputWorld);
  const tournament = world.currentTournament;
  if (!tournament || tournament.championId || world.liveMatch) {
    return { world, records: [], simulated: 0 };
  }
  const startingRoundNo = tournament.roundNo;
  const startingRoundName = tournament.roundName;
  const records = [];
  let simulated = 0;
  let guard = 0;

  while (
    world.currentTournament &&
    world.currentTournament.roundNo === startingRoundNo &&
    !world.currentTournament.championId &&
    !world.liveMatch &&
    guard < 1000
  ) {
    const fixture = nextScheduledFixture(world);
    if (!fixture) break;
    startMatchMutable(world, fixture.id);
    let minuteGuard = 0;
    while (world.liveMatch && minuteGuard < 130) {
      const result = stepMatchMutable(world);
      world = result.world;
      if (result.record) records.push(result.record);
      minuteGuard += 1;
    }
    simulated += 1;
    guard += 1;
  }

  // A whole-round simulation produces many results at once. Do not leave
  // the final fixture as a seemingly random live-match report; the complete
  // batch remains available in the match archive and history records.
  if (simulated > 0) world.completedLiveMatch = null;

  return {
    world,
    records,
    simulated,
    roundName: startingRoundName,
    completed: Boolean(world.currentTournament?.championId) ||
      world.currentTournament?.roundNo !== startingRoundNo
  };
}

export function getHistoryHighlights(world) {
  const records = world.matchHistory ?? [];
  const margin = record => Math.abs((Number(record.homeScore) || 0) - (Number(record.awayScore) || 0));
  const totalGoals = record => (Number(record.homeScore) || 0) + (Number(record.awayScore) || 0);
  const totalStat = (record, key) => (Number(record.homeStats?.[key]) || 0) + (Number(record.awayStats?.[key]) || 0);
  const better = (record, best, compare) => best === null || compare(record, best) > 0;
  const winCompare = (a, b) => (margin(a) - margin(b)) || (totalGoals(a) - totalGoals(b));
  const teamGoalsCompare = (a, b) =>
    (Math.max(Number(a.homeScore) || 0, Number(a.awayScore) || 0) - Math.max(Number(b.homeScore) || 0, Number(b.awayScore) || 0)) ||
    (totalGoals(a) - totalGoals(b));
  const upsetOf = record => Number(record.upsetProbability ?? (100 - (record.winnerWinProbability ?? 100)));
  const penaltiesOf = record => Number(record.penaltyScore?.home ?? 0) + Number(record.penaltyScore?.away ?? 0);
  let biggestWin = null, biggestHomeWin = null, biggestAwayWin = null, biggestUpset = null;
  let mostGoals = null, mostTeamGoals = null, mostShots = null, highestXg = null;
  let mostCards = null, mostCorners = null, mostPenalties = null;
  for (const record of records) {
    if (better(record, biggestWin, winCompare)) biggestWin = record;
    if (record.homeScore > record.awayScore && better(record, biggestHomeWin, winCompare)) biggestHomeWin = record;
    if (record.awayScore > record.homeScore && better(record, biggestAwayWin, winCompare)) biggestAwayWin = record;
    if (better(record, biggestUpset, (a, b) => upsetOf(a) - upsetOf(b))) biggestUpset = record;
    if (better(record, mostGoals, (a, b) => totalGoals(a) - totalGoals(b))) mostGoals = record;
    if (better(record, mostTeamGoals, teamGoalsCompare)) mostTeamGoals = record;
    if (better(record, mostShots, (a, b) => totalStat(a, "shots") - totalStat(b, "shots"))) mostShots = record;
    if (better(record, highestXg, (a, b) => totalStat(a, "xg") - totalStat(b, "xg"))) highestXg = record;
    if (better(record, mostCards, (a, b) =>
      (totalStat(a, "yellowCards") + totalStat(a, "redCards")) -
      (totalStat(b, "yellowCards") + totalStat(b, "redCards")))) mostCards = record;
    if (better(record, mostCorners, (a, b) => totalStat(a, "corners") - totalStat(b, "corners"))) mostCorners = record;
    if (record.penaltyScore && better(record, mostPenalties, (a, b) => penaltiesOf(a) - penaltiesOf(b))) mostPenalties = record;
  }
  return {biggestWin,biggestHomeWin,biggestAwayWin,biggestUpset,mostGoals,mostTeamGoals,mostShots,highestXg,mostCards,mostCorners,mostPenalties};
}

function reconstructTournamentBaseline(world, tournament) {
  const allRecords = world.matchHistory ?? [];
  const tournamentRecords = [];
  const previousPeak = new Map();
  for (const record of allRecords) {
    if (record.tournamentNo === tournament.number) {
      tournamentRecords.push(record);
      continue;
    }
    const homeElo = record.eloAfter?.home;
    const awayElo = record.eloAfter?.away;
    if (Number.isFinite(homeElo) && homeElo > (previousPeak.get(record.homeId) ?? -Infinity)) previousPeak.set(record.homeId, homeElo);
    if (Number.isFinite(awayElo) && awayElo > (previousPeak.get(record.awayId) ?? -Infinity)) previousPeak.set(record.awayId, awayElo);
  }
  tournamentRecords.sort((a, b) => new Date(a.playedAt) - new Date(b.playedAt));
  const firstElo = new Map();
  const subtract = new Map();
  for (const record of tournamentRecords) {
    for (const side of ["home", "away"]) {
      const id = side === "home" ? record.homeId : record.awayId;
      if (!firstElo.has(id)) {
        firstElo.set(id, side === "home" ? record.eloBefore?.home : record.eloBefore?.away);
      }
      let delta = subtract.get(id);
      if (!delta) subtract.set(id, delta = { matches: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 });
      delta.matches += 1;
      const won = record.winnerId === id;
      const drew = record.winnerId == null || record.winnerBy === "draw";
      if (won) delta.wins += 1;
      else if (drew) delta.draws += 1;
      else delta.losses += 1;
      delta.goalsFor += side === "home" ? record.homeScore : record.awayScore;
      delta.goalsAgainst += side === "home" ? record.awayScore : record.homeScore;
    }
  }
  const completed = tournament.championId
    ? (world.completedTournaments ?? []).find(item => item.id === tournament.id)
    : null;
  const baseline = {};
  for (const [id, team] of Object.entries(world.teams)) {
    const delta = subtract.get(id) ?? { matches: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 };
    const originalElo = firstElo.get(id);
    const stats = { ...team.stats };
    stats.matches = Math.max(0, (stats.matches || 0) - delta.matches);
    stats.wins = Math.max(0, (stats.wins || 0) - delta.wins);
    stats.draws = Math.max(0, (stats.draws || 0) - delta.draws);
    stats.losses = Math.max(0, (stats.losses || 0) - delta.losses);
    stats.goalsFor = Math.max(0, (stats.goalsFor || 0) - delta.goalsFor);
    stats.goalsAgainst = Math.max(0, (stats.goalsAgainst || 0) - delta.goalsAgainst);
    const rankHistory = (team.rankHistory ?? []).filter(snapshot =>
      !(snapshot.tournamentNo === tournament.number && String(snapshot.label).startsWith("After "))
    );
    if (tournament.championId) {
      stats.tournaments = Math.max(0, stats.tournaments - 1);
      if (tournament.championId === id) stats.titles = Math.max(0, stats.titles - 1);
      if (completed && (completed.championId === id || completed.runnerUpId === id)) stats.finals = Math.max(0, stats.finals - 1);
    }
    const restoredElo = Number.isFinite(originalElo) ? originalElo : team.baseElo;
    const peak = previousPeak.has(id) ? previousPeak.get(id) : -Infinity;
    baseline[id] = {
      elo: restoredElo,
      peakElo: Math.max(team.baseElo, restoredElo, peak),
      stats,
      bestRank: Math.min(team.startRank || TOTAL_CLUBS, ...rankHistory.map(snapshot => snapshot.rank)),
      rankHistory
    };
  }
  return baseline;
}

export function resetTournament(inputWorld) {
  const world=cloneWorldForWrite(inputWorld);
  const tournament=world.currentTournament;
  if (!tournament) return world;
  const baseline=tournament.beforeTournament ?? reconstructTournamentBaseline(world,tournament);
  for (const [id,saved] of Object.entries(baseline)) {
    const team=world.teams[id];
    if (!team) continue;
    team.elo=saved.elo;
    team.peakElo=saved.peakElo;
    team.stats=clone(saved.stats);
    team.bestRank=saved.bestRank;
    if (Array.isArray(saved.rankHistory)) team.rankHistory=clone(saved.rankHistory);
    else team.rankHistory=team.rankHistory.slice(0,saved.rankHistoryLength ?? team.rankHistory.length);
  }
  world.matchHistory=(world.matchHistory??[]).filter(record=>record.tournamentNo!==tournament.number);
  world.completedTournaments=(world.completedTournaments??[]).filter(item=>item.id!==tournament.id);
  const nextHistory = {};
  for (const [id,entries] of Object.entries(world.teamTournamentHistory??{})) {
    nextHistory[id]=entries.filter(entry=>
      !(entry.worldNo===world.number && entry.tournamentNo===tournament.number)
    );
  }
  world.teamTournamentHistory=nextHistory;
  world.liveMatch=null;
  world.completedLiveMatch=null;
  world.currentTournament=null;
  world.tournamentAttempt=Math.max(world.tournamentAttempt??0,tournament.attempt??0)+1;
  return world;
}

export function createNewWorldFrom(currentWorld) {
  const archives = [...(currentWorld.archives ?? []), currentWorld];
  return { active: createWorld(currentWorld.number + 1), archives };
}
export function serializeSave(world, archives = []) {
  return { schemaVersion: SAVE_SCHEMA, active: world, archives };
}

const LEGACY_CLUB_ID_MIGRATIONS = Object.freeze({
  "switzerland-fc-vaduz": "liechtenstein-fc-vaduz",
  "azerbaijan-fk-standard-sumgayit": "azerbaijan-sumqayit-fk"
});

function migrateLegacyClubIds(value) {
  if (typeof value === "string") return LEGACY_CLUB_ID_MIGRATIONS[value] ?? value;
  if (Array.isArray(value)) return value.map(migrateLegacyClubIds);
  if (!value || typeof value !== "object") return value;
  const migrated = {};
  for (const [key, item] of Object.entries(value)) {
    const nextKey = LEGACY_CLUB_ID_MIGRATIONS[key] ?? key;
    migrated[nextKey] = migrateLegacyClubIds(item);
  }
  return migrated;
}

function addNewClubEntries(world) {
  if (!world || !world.teams) return world;
  world.teamTournamentHistory ??= {};
  for (const club of CLUBS) {
    if (!world.teams[club.id]) {
      world.teams[club.id] = {
        elo: club.baseElo,
        baseElo: club.baseElo,
        baseRating: club.baseRating,
        peakElo: club.baseElo,
        startRank: 0,
        bestRank: 0,
        stats: emptyTeamStats(),
        rankHistory: []
      };
    }
    world.teamTournamentHistory[club.id] ??= [];
  }
  const createdAt = world.createdAt ?? new Date().toISOString();
  for (const row of rankTeams(world)) {
    const team = world.teams[row.club.id];
    if (!team.startRank) {
      team.startRank = row.rank;
      team.bestRank = row.rank;
      team.rankHistory = [
        ...(team.rankHistory ?? []),
        {
          label: "Added to club field",
          tournamentNo: 0,
          rank: row.rank,
          elo: team.elo,
          date: createdAt
        }
      ];
    }
  }
  return world;
}

function normalizeCompletedTournaments(world) {
  for (const item of world.completedTournaments ?? []) {
    item.format = normalizeCupFormat(item.format);
    if (item.format === "league") {
      if (!Array.isArray(item.leagueStandings)) item.leagueStandings = null;
      if (!Array.isArray(item.leagueEntrants)) item.leagueEntrants = null;
      if (!item.pots || typeof item.pots !== "object") item.pots = {};
    }
  }
}

function stampWorldRecords(world) {
  for (const record of world.matchHistory ?? []) {
    if (record.worldNo === undefined) record.worldNo = world.number;
    if (record.worldId === undefined) record.worldId = world.id;
  }
}

export function hydrateSave(value) {
  if (!value || ![1, 2, 3, 4, SAVE_SCHEMA].includes(value.schemaVersion) || !value.active?.teams) return null;
  const active = migrateLegacyClubIds(value.active);
  const archives = migrateLegacyClubIds(value.archives ?? []);
  stampWorldRecords(active);
  for (const archived of archives) stampWorldRecords(archived);
  if (!Number.isFinite(active.tournamentAttempt)) active.tournamentAttempt = 0;
  if (!active.settings || typeof active.settings !== "object") active.settings = {};
  if (typeof active.settings.dynamicElo !== "boolean") active.settings.dynamicElo = true;
  active.settings.cupFormat = normalizeCupFormat(active.settings.cupFormat);
  if (!("completedLiveMatch" in active)) active.completedLiveMatch = null;
  if (!active.completedTournaments) active.completedTournaments = [];
  if (!active.matchHistory) active.matchHistory = [];
  if (!active.teamTournamentHistory) active.teamTournamentHistory = {};
  if (!active.archives) active.archives = [];
  normalizeCompletedTournaments(active);
  addNewClubEntries(active);
  for (const [id, team] of Object.entries(active.teams)) {
    if (!team.stats) team.stats = emptyTeamStats();
    if (!Number.isFinite(team.stats.draws)) team.stats.draws = 0;
    if (!Array.isArray(team.rankHistory)) team.rankHistory = [];
    if (!team.baseElo) team.baseElo = CLUB_BY_ID[id]?.baseElo ?? team.elo ?? 1000;
    if (!team.baseRating) team.baseRating = CLUB_BY_ID[id]?.baseRating ?? 50;
    if (!team.peakElo) team.peakElo = team.elo ?? team.baseElo;
    if (!team.bestRank) team.bestRank = team.startRank || 0;
  }
  const ids = Object.keys(active.teams);
  if (active.currentTournament) {
    // Keep the entrant field immutable for a tournament already in progress.
    // New clubs enter the next tournament, not halfway through an existing draw.
    if (!Array.isArray(active.currentTournament.entrants)) active.currentTournament.entrants = ids;
    if (!Array.isArray(active.currentTournament.currentEntrants)) {
      active.currentTournament.currentEntrants = [
        ...(active.currentTournament.byes ?? []),
        ...(active.currentTournament.roundMatches ?? []).flatMap((fixture) => [fixture.homeId, fixture.awayId])
      ];
    }
    if (!active.currentTournament.eliminated) active.currentTournament.eliminated = {};
    active.currentTournament.format = normalizeCupFormat(active.currentTournament.format ??
      (active.currentTournament.phase === "league" ? "league" : "knockout"));
    if (active.currentTournament.format === "league") {
      active.currentTournament.leagueRounds ??= [];
      active.currentTournament.pots ??= {};
      active.currentTournament.leagueRoundCount ??= active.currentTournament.leagueRounds.length;
      active.currentTournament.leagueMatchday ??= Math.min(active.currentTournament.roundNo ?? 0, active.currentTournament.leagueRoundCount);
    }
  }
  for (const archived of archives) {
    if (!archived.teamTournamentHistory) archived.teamTournamentHistory = {};
    if (!archived.completedTournaments) archived.completedTournaments = [];
    normalizeCompletedTournaments(archived);
    addNewClubEntries(archived);
    for (const team of Object.values(archived.teams ?? {})) {
      if (!Array.isArray(team.rankHistory)) team.rankHistory = [];
    }
  }
  return { active, archives };
}


const TOURNAMENT_RUN_PROGRESS = Object.freeze({
  "Preliminary Round": 0,
  "Qualifying Round": 1,
  "Qualifying Round 2": 1,
  "Round of 512": 2,
  "Round of 256": 3,
  "Round of 128": 4,
  "Round of 64": 5,
  "Round of 32": 6,
  "Round of 16": 7,
  "Quarter-finals": 8,
  "Semi-finals": 9,
  "Final": 10,
  "Winner": 11
});
const LEAGUE_RUN_PROGRESS = 1;

function tournamentRunProgress(run) {
  if (run?.result === "Champion" || Number(run?.place) === 1) return 11;
  if (run?.result === "Runner-up" || Number(run?.place) === 2) return 10;
  if (run?.roundName === "League Phase") return LEAGUE_RUN_PROGRESS;
  return TOURNAMENT_RUN_PROGRESS[run?.roundName] ?? -1;
}

/** Return a club's furthest completed Madness cup run across its saved history. */
export function getBestTournamentRun(history = []) {
  return [...history].filter(Boolean).sort((a, b) =>
    (tournamentRunProgress(b) - tournamentRunProgress(a)) ||
    ((Number(a.place) || Number.MAX_SAFE_INTEGER) - (Number(b.place) || Number.MAX_SAFE_INTEGER)) ||
    String(b.completedAt ?? "").localeCompare(String(a.completedAt ?? ""))
  )[0] ?? null;
}

/**
 * Build an in-universe news feed from actual Madness simulator events.
 * No external football headlines or unrelated real-world fixtures are used.
 */
export function getMadnessNews(records = [], completedTournaments = [], activeTournament = null) {
  const stories = [];
  for (const record of records) {
    const home = CLUB_BY_ID[record.homeId];
    const away = CLUB_BY_ID[record.awayId];
    const winner = record.winnerId ? CLUB_BY_ID[record.winnerId] : null;
    if (!home || !away) continue;
    if (!winner) {
      stories.push({
        id: "match-" + (record.worldId ?? record.worldNo ?? "world") + "-" + record.id,
        date: record.playedAt,
        category: "results",
        label: "Match report",
        headline: home.name + " and " + away.name + " share the points",
        summary: home.name + " " + record.homeScore + "–" + record.awayScore + " " + away.name +
          " · " + (record.roundName ?? "League phase") +
          " · World " + (record.worldNo ?? "—") + " · Cup " + (record.tournamentNo ?? "—"),
        recordId: record.id
      });
      continue;
    }
    const loser = record.winnerId === record.homeId ? away : home;
    const margin = Math.abs(Number(record.homeScore) - Number(record.awayScore));
    const totalGoals = Number(record.homeScore) + Number(record.awayScore);
    const upsetProbability = Number(record.upsetProbability ?? (100 - (record.winnerWinProbability ?? 100)));
    let category = "results";
    let headline = winner.name + " progress in " + (record.roundName ?? "the tournament");
    let summary = home.name + " " + record.homeScore + "–" + record.awayScore + " " + away.name;
    if (record.winnerBy === "penalties") {
      summary += " (penalties " + record.penaltyScore?.home + "–" + record.penaltyScore?.away + ")";
    }
    summary += " · " + (record.roundName ?? "Knockout round") +
      " · World " + (record.worldNo ?? "—") + " · Cup " + (record.tournamentNo ?? "—");

    if (upsetProbability >= 70) {
      category = "upsets";
      headline = "Giant-killing: " + winner.name + " stun " + loser.name;
    } else if (margin >= 6 || totalGoals >= 9) {
      category = "big-wins";
      headline = "Statement victory: " + winner.name + " run riot";
    } else if (record.winnerBy === "penalties") {
      category = "results";
      headline = "Penalty drama: " + winner.name + " survive against " + loser.name;
    }
    stories.push({
      id: "match-" + (record.worldId ?? record.worldNo ?? "world") + "-" + record.id,
      date: record.playedAt,
      category,
      label: category === "upsets" ? "Giant-killing" : category === "big-wins" ? "Big result" : "Match report",
      headline,
      summary,
      recordId: record.id,
      winnerId: record.winnerId
    });
  }

  for (const tournament of completedTournaments) {
    const champion = CLUB_BY_ID[tournament.championId];
    const runnerUp = CLUB_BY_ID[tournament.runnerUpId];
    if (!champion) continue;
    const finalRecord = records.find(record =>
      record.roundName === "Final" &&
      Number(record.tournamentNo) === Number(tournament.number) &&
      String(record.worldId ?? record.worldNo ?? "") === String(tournament.worldId ?? tournament.worldNo ?? "")
    );
    const resultText = finalRecord
      ? " The final finished " + finalRecord.homeScore + "–" + finalRecord.awayScore +
        (finalRecord.penaltyScore ? " (penalties " + finalRecord.penaltyScore.home + "–" + finalRecord.penaltyScore.away + ")" : "") + "."
      : "";
    stories.push({
      id: "champions-" + (tournament.worldId ?? tournament.worldNo ?? "world") + "-" + tournament.id,
      date: tournament.completedAt,
      category: "tournaments",
      label: "Champions",
      headline: champion.name + " crowned Madness champions",
      summary: "World " + (tournament.worldNo ?? "—") + " · Cup " + tournament.number +
        (runnerUp ? " · Runners-up: " + runnerUp.name + "." : ".") + resultText,
      winnerId: tournament.championId
    });
  }

  if (activeTournament && !activeTournament.championId) {
    const fixtures = activeTournament.roundMatches ?? [];
    const played = fixtures.filter(fixture => fixture.status === "played").length;
    stories.push({
      id: "draw-" + (activeTournament.worldId ?? activeTournament.worldNo ?? "world") + "-" + activeTournament.id,
      date: activeTournament.startedAt,
      category: "tournaments",
      label: "Tournament desk",
      headline: "World " + (activeTournament.worldNo ?? "—") + " Cup " + activeTournament.number + " is underway",
      summary: activeTournament.roundName + " · " + fixtures.length + " fixtures in the current round · " +
        played + " completed so far"
    });
  }

  return stories.sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? ""))).slice(0, 100);
}
