import { describe, expect, it } from "vitest";
import {
  CLUBS,
  CLUB_BY_ID,
  TOTAL_CLUBS,
  calculateEloChange,
  createRoundDraw,
  createWorld,
  rankTeams,
  serializeSave,
  hydrateSave
} from "./engine.js";

describe("club field and ranking", () => {
  it("loads the complete 976-club field", () => {
    expect(TOTAL_CLUBS).toBe(976);
    expect(new Set(CLUBS.map((club) => club.id)).size).toBe(TOTAL_CLUBS);
  });

  it("assigns a unique, fully numbered world ranking", () => {
    const world = createWorld(1);
    const ranking = rankTeams(world);
    expect(ranking).toHaveLength(TOTAL_CLUBS);
    expect(ranking[0].rank).toBe(1);
    expect(ranking.at(-1).rank).toBe(TOTAL_CLUBS);
    expect(ranking.every((row, index) => row.rank === index + 1)).toBe(true);
  });
});

describe("starting Elo calibration", () => {
  it("keeps elite, strong second-tier and microstate club strength separated", () => {
    expect(CLUB_BY_ID["spain-real-madrid"].baseElo).toBe(1998);
    expect(CLUB_BY_ID["germany-bayern-munich"].baseElo).toBe(2027);
    expect(CLUB_BY_ID["denmark-br-ndby-if"].baseElo).toBe(1575);
    expect(CLUB_BY_ID["gibraltar-lincoln-red-imps-fc"].baseElo).toBe(1349);
    expect(CLUB_BY_ID["san-marino-ss-virtus"].baseElo).toBe(1131);
    expect(CLUB_BY_ID["san-marino-sp-tre-fiori"].baseElo).toBe(964);
  });

  it("allows strong Championship clubs to sit in the same band as Belgium and Türkiye top-flight clubs", () => {
    const championship = CLUBS.find((club) => club.associationId === "england" && club.competition === "Championship");
    const belgianTopFlight = CLUBS.find((club) => club.associationId === "belgium" && club.tier === 1);
    const turkishTopFlight = CLUBS.find((club) => club.associationId === "turkiye" && club.tier === 1);
    expect(championship.leagueAverageElo).toBe(1613);
    expect(belgianTopFlight.leagueAverageElo).toBe(1614);
    expect(turkishTopFlight.leagueAverageElo).toBe(1606);
  });
});

describe("open tournament draws", () => {
  const ids = CLUBS.map((club) => club.id);
  const ratings = Object.fromEntries(CLUBS.map((club) => [club.id, club.baseElo]));
  const expectedByeIds = [...CLUBS]
    .sort((a, b) => (b.baseElo - a.baseElo) || a.name.localeCompare(b.name))
    .slice(0, 48)
    .map((club) => club.id);

  it("puts only the 48 highest-ranked clubs through to the main bracket", () => {
    const draw = createRoundDraw(ids, ratings, 20261204);
    expect(draw.roundName).toBe("Preliminary Round");
    expect(draw.targetNextRound).toBe(512);
    expect(draw.byes).toHaveLength(48);
    expect(draw.pairings).toHaveLength(464);
    expect(draw.byes).toEqual(expectedByeIds);
  });

  it("randomly pairs every non-bye club exactly once", () => {
    const draw = createRoundDraw(ids, ratings, 20261204);
    const paired = draw.pairings.flat();
    const preliminaryTeams = ids.filter((id) => !draw.byes.includes(id));
    expect(paired).toHaveLength(928);
    expect(new Set(paired).size).toBe(928);
    expect([...paired].sort()).toEqual([...preliminaryTeams].sort());
  });

  it("does not seed pairings or protect clubs within the preliminary pool", () => {
    const first = createRoundDraw(ids, ratings, 20261204);
    const second = createRoundDraw(ids, ratings, 20261205);
    expect(first.pairings).not.toEqual(second.pairings);
    expect(createRoundDraw(ids, ratings, 20261204).pairings).toEqual(first.pairings);
  });

  it("uses a fully open random draw in later rounds", () => {
    const survivors = CLUBS
      .slice()
      .sort((a, b) => b.baseElo - a.baseElo)
      .slice(0, 512)
      .map((club) => club.id);
    const draw = createRoundDraw(survivors, ratings, 45001);
    expect(draw.roundName).toBe("Round of 512");
    expect(draw.byes).toEqual([]);
    expect(draw.pairings).toHaveLength(256);
    expect(draw.pairings.flat()).toHaveLength(512);
    expect(new Set(draw.pairings.flat()).size).toBe(512);
    expect(createRoundDraw(survivors, ratings, 45002).pairings).not.toEqual(draw.pairings);
  });
});

describe("Elo upset weighting", () => {
  it("rewards a smaller club more for beating an elite club than a small club", () => {
    const brondbyOverMadrid = calculateEloChange(1575, 1998, 1);
    const brondbyOverLincoln = calculateEloChange(1575, 1349, 1);
    expect(brondbyOverMadrid.deltaHome).toBeGreaterThan(brondbyOverLincoln.deltaHome);
    expect(brondbyOverMadrid.deltaAway).toBeLessThan(brondbyOverLincoln.deltaAway);
  });

  it("takes more Elo from a favourite for losing to a major underdog", () => {
    const madridLosesToBrondby = calculateEloChange(1998, 1575, 0);
    const madridLosesToBayern = calculateEloChange(1998, 2027, 0);
    expect(madridLosesToBrondby.deltaHome).toBeLessThan(madridLosesToBayern.deltaHome);
  });
});

describe("persistent saves", () => {
  it("round-trips a versioned world save", () => {
    const world = createWorld(5);
    const restored = hydrateSave(serializeSave(world, []));
    expect(restored).not.toBeNull();
    expect(restored.active.number).toBe(5);
    expect(Object.keys(restored.active.teams)).toHaveLength(TOTAL_CLUBS);
  });
});
