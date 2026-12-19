import { describe, expect, it } from "vitest";
import {
  CLUBS,
  CLUB_BY_ID,
  TOTAL_CLUBS,
  calculateEloChange,
  createRoundDraw,
  createWorld,
  getUpsetLeaderboard,
  filterUpsetsByWinChance,
  getHistoryHighlights,
  getAssociationCoefficientRankings,
  getAllTimeClubRecords,
  getBestTournamentRun,
  getMadnessNews,
  startMatch,
  stepMatch,
  getTournamentRoundHistory,
  predictMatchOutcome,
  getComebackPressure,
  getMatchFormSwingLimit,
  getMatchFormDifference,
  startTournament,
  simulateRound,
  simulateFixture,
  resetTournament,
  createOpenCutDraw,
  rankTeams,
  serializeSave,
  hydrateSave,
  buildLeaguePhaseSchedule,
  computeLeagueStandings,
  createLeaguePots,
  getLeaguePhaseTeamRecords,
  getClubLeaguePhaseSeasons,
  normalizeCupFormat,
  LEAGUE_POT_COUNT,
  LEAGUE_MATCHDAYS,
  LEAGUE_ADVANCING_TEAMS,
  LEAGUE_PHASE_TEAMS
} from "./engine.js";

describe("club field and ranking", () => {
  it("loads the complete 982-club field", () => {
    expect(TOTAL_CLUBS).toBe(982);
    expect(new Set(CLUBS.map((club) => club.id)).size).toBe(TOTAL_CLUBS);
  });


  it("uses individually published ClubElo ratings for Scotland and Czechia rather than division averages", () => {
    expect(CLUB_BY_ID["scotland-rangers"].baseElo).toBe(1638);
    expect(CLUB_BY_ID["scotland-hibernian"].baseElo).toBe(1473);
    expect(CLUB_BY_ID["scotland-rangers"].baseElo).toBeGreaterThan(CLUB_BY_ID["scotland-hibernian"].baseElo);
    expect(CLUB_BY_ID["czechia-ac-sparta-praha"].baseElo).toBe(1635);
    expect(CLUB_BY_ID["czechia-ac-sparta-praha"].ratingConfidence).toBe("individual");
    expect(CLUB_BY_ID["italy-torino-fc"].baseElo).toBe(1680);
    expect(CLUB_BY_ID["greece-ae-kifisia"].baseElo).toBe(1401);
    expect(CLUB_BY_ID["portugal-fc-arouca"].baseElo).toBe(1585);
  });


  it("uses published individual ClubElo ratings for Red Star and previously estimated clubs", () => {
    expect(CLUB_BY_ID["serbia-red-star-belgrade"].baseElo).toBe(1672);
    expect(CLUB_BY_ID["serbia-red-star-belgrade"].ratingConfidence).toBe("individual");
    expect(CLUB_BY_ID["spain-girona-fc"].baseElo).toBe(1718);
    expect(CLUB_BY_ID["france-stade-rennais-fc"].baseElo).toBe(1751);
    expect(CLUB_BY_ID["germany-sc-freiburg"].baseElo).toBe(1803);
    expect(CLUB_BY_ID["russia-zenit-st-petersburg"].baseElo).toBe(1818);
    expect(CLUB_BY_ID["norway-fk-bod-glimt"].baseElo).toBe(1786);
    expect(CLUB_BY_ID["portugal-fc-vizela"].baseElo).toBe(1453);
    expect(CLUBS.filter((club) => club.ratingConfidence === "individual").length).toBeGreaterThanOrEqual(560);
    const redStarRank = rankTeams(createWorld(99)).find((row) => row.club.id === "serbia-red-star-belgrade").rank;
    expect(redStarRank).toBeLessThan(200);
  });


  it("verifies additional top-flight ratings against the dated country tables", () => {
    expect(CLUB_BY_ID["turkiye-goztepe-as"].baseElo).toBe(1628);
    expect(CLUB_BY_ID["turkiye-istanbul-basaksehir-fk"].baseElo).toBe(1654);
    expect(CLUB_BY_ID["austria-wsg-tirol"].baseElo).toBe(1449);
    expect(CLUB_BY_ID["switzerland-grasshopper-club-zurich"].baseElo).toBe(1445);
    expect(CLUB_BY_ID["switzerland-fc-zurich"].baseElo).toBe(1492);
    expect(CLUBS.filter((club) => club.ratingConfidence === "individual").length).toBeGreaterThanOrEqual(570);
  });


  it("refreshes full country tables where ClubElo lists the clubs", () => {
    expect(CLUB_BY_ID["cyprus-ac-omonia"].baseElo).toBe(1624);
    expect(CLUB_BY_ID["bulgaria-pfc-ludogorets-razgrad"].baseElo).toBe(1562);
    expect(CLUB_BY_ID["bulgaria-pfc-levski-sofia"].baseElo).toBe(1579);
    expect(CLUB_BY_ID["romania-cfr-1907-cluj-napoca"].baseElo).toBe(1523);
    expect(CLUB_BY_ID["san-marino-ss-virtus"].baseElo).toBe(1131);
    expect(CLUB_BY_ID["san-marino-sp-la-fiorita"].baseElo).toBe(1099);
    expect(CLUB_BY_ID["san-marino-sp-tre-fiori"].baseElo).toBe(964);
    expect(CLUBS.filter((club) => club.ratingConfidence === "individual").length).toBeGreaterThanOrEqual(575);
  });


  it("uses the latest published country-table ratings for Israel, Ireland, Finland and Iceland", () => {
    expect(CLUB_BY_ID["israel-hapoel-beer-sheva"].baseElo).toBe(1585);
    expect(CLUB_BY_ID["israel-maccabi-haifa"].baseElo).toBe(1512);
    expect(CLUB_BY_ID["republic-of-ireland-shamrock-rovers-fc"].baseElo).toBe(1424);
    expect(CLUB_BY_ID["finland-hjk"].baseElo).toBe(1423);
    expect(CLUB_BY_ID["iceland-vikingur-reykjavik"].baseElo).toBe(1521);
    expect(CLUBS.filter((club) => club.ratingConfidence === "individual").length).toBeGreaterThanOrEqual(590);
  });


  it("verifies the newly sourced French, Spanish, German, English and smaller-league ratings", () => {
    expect(CLUB_BY_ID["france-red-star-fc"].baseElo).toBe(1552);
    expect(CLUB_BY_ID["france-as-nancy"].baseElo).toBe(1535);
    expect(CLUB_BY_ID["france-olympique-lyonnais"].baseElo).toBe(1793);
    expect(CLUB_BY_ID["spain-sd-eibar"].baseElo).toBe(1666);
    expect(CLUB_BY_ID["germany-hertha-bsc-berlin"].baseElo).toBe(1690);
    expect(CLUB_BY_ID["england-grimsby-town"].baseElo).toBe(1443);
    expect(CLUB_BY_ID["kazakhstan-kairat-almaty"].baseElo).toBe(1462);
    expect(CLUB_BY_ID["belarus-maxline-vitebsk"].baseElo).toBe(1479);
    expect(CLUB_BY_ID["greece-ael-1964"].baseElo).toBe(1358);
    expect(CLUBS.filter((club) => club.ratingConfidence === "individual").length).toBeGreaterThanOrEqual(650);
  });


  it("verifies additional Balkan, Baltic and micro-league ClubElo country tables", () => {
    expect(CLUB_BY_ID["faroe-islands-ki-klaksvik"].baseElo).toBe(1410);
    expect(CLUB_BY_ID["georgia-fc-iberia-1999"].baseElo).toBe(1393);
    expect(CLUB_BY_ID["moldova-fc-sheriff"].baseElo).toBe(1389);
    expect(CLUB_BY_ID["estonia-tallinna-fci-levadia"].baseElo).toBe(1374);
    expect(CLUB_BY_ID["slovenia-nk-celje"].baseElo).toBe(1532);
    expect(CLUB_BY_ID["lithuania-kauno-zalgiris"].baseElo).toBe(1393);
    expect(CLUB_BY_ID["north-macedonia-fk-skendija-79"].baseElo).toBe(1429);
    expect(CLUB_BY_ID["kosovo-kf-drita"].baseElo).toBe(1412);
    expect(CLUB_BY_ID["albania-fk-egnatia"].baseElo).toBe(1438);
    expect(CLUB_BY_ID["bosnia-herzegovina-hsk-zrinjski-mostar"].baseElo).toBe(1486);
    expect(CLUBS.filter((club) => club.ratingConfidence === "individual").length).toBeGreaterThanOrEqual(700);
  });


  it("verifies additional Dutch, Belgian, Azerbaijani and Armenian club ratings", () => {
    expect(CLUB_BY_ID["netherlands-heracles-almelo"].baseElo).toBe(1472);
    expect(CLUB_BY_ID["netherlands-jong-fc-utrecht"].baseElo).toBe(1223);
    expect(CLUB_BY_ID["belgium-kvc-westerlo"].baseElo).toBe(1561);
    expect(CLUB_BY_ID["belgium-rfc-liege"].baseElo).toBe(1295);
    expect(CLUB_BY_ID["azerbaijan-fk-karabakh"].baseElo).toBe(1584);
    expect(CLUB_BY_ID["azerbaijan-pfc-neftchi"].baseElo).toBe(1478);
    expect(CLUB_BY_ID["armenia-fc-noah"].baseElo).toBe(1466);
    expect(CLUB_BY_ID["armenia-fc-urartu"].baseElo).toBe(1320);
    expect(CLUBS.filter((club) => club.ratingConfidence === "individual").length).toBeGreaterThanOrEqual(725);
  });


  it("refreshes the latest full-day ClubElo tables for Spain, Portugal, Serbia and nearby leagues", () => {
    expect(CLUB_BY_ID["spain-cd-leganes"].baseElo).toBe(1588);
    expect(CLUB_BY_ID["spain-ad-ceuta-fc"].baseElo).toBe(1524);
    expect(CLUB_BY_ID["portugal-benfica"].baseElo).toBe(1866);
    expect(CLUB_BY_ID["portugal-amarante-fc"].baseElo).toBe(1307);
    expect(CLUB_BY_ID["serbia-red-star-belgrade"].baseElo).toBe(1672);
    expect(CLUB_BY_ID["serbia-fk-vojvodina"].baseElo).toBe(1481);
    expect(CLUB_BY_ID["austria-fc-red-bull-salzburg"].baseElo).toBe(1652);
    expect(CLUB_BY_ID["switzerland-ac-lugano"].baseElo).toBe(1675);
    expect(CLUB_BY_ID["estonia-tallinna-fci-levadia"].baseElo).toBe(1374);
    expect(CLUB_BY_ID["moldova-fc-sheriff"].baseElo).toBe(1389);
    expect(CLUBS.filter((club) => club.ratingConfidence === "individual").length).toBeGreaterThanOrEqual(740);
  });


  it("verifies the latest Slovak, Latvian, Czech, Italian, German and Croatian country tables", () => {
    expect(CLUB_BY_ID["slovakia-sk-slovan-bratislava"].baseElo).toBe(1543);
    expect(CLUB_BY_ID["slovakia-msk-zilina"].baseElo).toBe(1467);
    expect(CLUB_BY_ID["latvia-riga-fc"].baseElo).toBe(1484);
    expect(CLUB_BY_ID["latvia-fc-rfs"].baseElo).toBe(1451);
    expect(CLUB_BY_ID["czechia-fc-brno"].baseElo).toBe(1542);
    expect(CLUB_BY_ID["italy-benevento"].baseElo).toBe(1558);
    expect(CLUB_BY_ID["germany-karlsruher-sc"].baseElo).toBe(1551);
    expect(CLUB_BY_ID["germany-spvgg-greuther-furth"].baseElo).toBe(1519);
    expect(CLUB_BY_ID["croatia-nk-slaven-koprivnica"].baseElo).toBe(1415);
    expect(CLUBS.filter((club) => club.ratingConfidence === "individual").length).toBeGreaterThanOrEqual(775);
  });


  it("matches the latest Estonia, Lithuania, Moldova, Malta and San Marino ClubElo listings", () => {
    expect(CLUB_BY_ID["estonia-tallinna-fc-flora"].baseElo).toBe(1245);
    expect(CLUB_BY_ID["estonia-tallinna-fci-levadia"].baseElo).toBe(1374);
    expect(CLUB_BY_ID["estonia-paide-linnameeskond"].baseElo).toBe(1262);
    expect(CLUB_BY_ID["estonia-nomme-kalju-fc"].baseElo).toBe(1284);
    expect(CLUB_BY_ID["lithuania-kauno-zalgiris"].baseElo).toBe(1393);
    expect(CLUB_BY_ID["lithuania-vilniaus-zalgiris"].baseElo).toBe(1354);
    expect(CLUB_BY_ID["lithuania-fk-panevezys"].baseElo).toBe(1297);
    expect(CLUB_BY_ID["lithuania-kauno-raj-hegelmann"].baseElo).toBe(1251);
    expect(CLUB_BY_ID["lithuania-gargzdu-banga"].baseElo).toBe(1245);
    expect(CLUB_BY_ID["moldova-fc-sheriff"].baseElo).toBe(1389);
    expect(CLUB_BY_ID["moldova-fc-petrocub"].baseElo).toBe(1357);
    expect(CLUB_BY_ID["moldova-fc-milsami"].baseElo).toBe(1237);
    expect(CLUB_BY_ID["malta-hamrun-spartans"].baseElo).toBe(1364);
    expect(CLUB_BY_ID["malta-marsaxlokk-fc"].baseElo).toBe(1251);
    expect(CLUB_BY_ID["malta-hibernians-fc"].baseElo).toBe(1213);
    expect(CLUB_BY_ID["san-marino-ss-virtus"].baseElo).toBe(1131);
    expect(CLUB_BY_ID["san-marino-sp-la-fiorita"].baseElo).toBe(1099);
    expect(CLUB_BY_ID["san-marino-sp-tre-fiori"].baseElo).toBe(964);
  });

  it("adds only logos matched to verified club identities", () => {
    expect(CLUB_BY_ID["germany-tsg-hoffenheim"].logoUrl).toContain("/germany/Hoffenheim.svg");
    expect(CLUB_BY_ID["russia-dinamo-moscow"].logoUrl).toContain("/russia/Dynamo_Moscow.svg");
    expect(CLUB_BY_ID["france-grenoble-foot"].logoUrl).toContain("/france/Grenoble_Foot_38.svg");
  });


  it("adds verified crests for 26 previously missing clubs", () => {
    const mapped = [
      "turkiye-amedspor", "germany-1-fc-koln", "denmark-fc-k-benhavn",
      "italy-sudtirol-alto-adige", "denmark-odense-bk", "czechia-bohemians-1905",
      "czechia-fc-brno", "hungary-zalaegerszegi-te", "hungary-gyori-eto-fc",
      "scotland-heart-of-midlothian", "cyprus-ac-omonia", "portugal-gd-chaves",
      "kazakhstan-fc-zhetysu", "kazakhstan-fc-elimai", "iceland-or-akureyri",
      "iceland-vikingur-reykjavik", "romania-as-miercurea-ciuc", "azerbaijan-araz-nakhchivan",
      "north-macedonia-fk-tikves", "north-macedonia-kf-shkendija-haracine",
      "republic-of-ireland-ucd-afc", "slovenia-nk-nafta-1903", "greece-ael-1964",
      "latvia-bfc-daugavpils", "wales-cardiff-met", "luxembourg-swift-hesperange"
    ];
    expect(mapped.every((id) =>
      CLUB_BY_ID[id].logoUrl?.startsWith("https://raw.githubusercontent.com/JoseArroyave/football-logos/")
    )).toBe(true);
    expect(mapped.every((id) => CLUB_BY_ID[id].logoSource === "JoseArroyave/football-logos (MIT)")).toBe(true);
    expect(CLUBS.filter((club) => club.logoUrl).length).toBeGreaterThanOrEqual(915);
  });

  it("maps all ten Faroese club crests to the correctly identified badges", () => {
    const faroeseIds = [
      "faroe-islands-argja-boltfelag", "faroe-islands-b36-torshavn",
      "faroe-islands-b68-toftir", "faroe-islands-07-vestur",
      "faroe-islands-eb-streymur", "faroe-islands-hb-torshavn",
      "faroe-islands-ki-klaksvik", "faroe-islands-nsi-runavik",
      "faroe-islands-skala-if", "faroe-islands-vikingur-g-ta"
    ];
    expect(faroeseIds.every((id) => CLUB_BY_ID[id].logoUrl?.includes("/faroe-islands/700x700/"))).toBe(true);
    expect(faroeseIds.every((id) => CLUB_BY_ID[id].logoSource === "football-logos.cc (attribution required)")).toBe(true);
    expect(faroeseIds.every((id) => CLUB_BY_ID[id].logoAttributionUrl === "https://football-logos.cc/faroe-islands/")).toBe(true);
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

describe("current ClubElo coverage and estimate labels", () => {
  it("keeps more 2026-12-04 Turkish individual ratings source-labelled and leaves unlisted Bursaspor estimated", () => {
    expect(CLUB_BY_ID["turkiye-amedspor"]).toMatchObject({baseElo:1689,ratingConfidence:"individual",ratingSource:"ClubElo 2026-12-04"});
    expect(CLUB_BY_ID["turkiye-goztepe-as"]).toMatchObject({baseElo:1628,ratingConfidence:"individual",ratingSource:"ClubElo 2026-12-04"});
    expect(CLUB_BY_ID["turkiye-istanbul-basaksehir-fk"]).toMatchObject({baseElo:1654,ratingConfidence:"individual",ratingSource:"ClubElo 2026-12-04"});
    expect(CLUB_BY_ID["turkiye-bandirmaspor"]).toMatchObject({baseElo:1573,ratingConfidence:"individual",ratingSource:"ClubElo 2026-12-04"});
    expect(CLUB_BY_ID["turkiye-bursaspor"].ratingConfidence).toBe("division-average");
    expect(CLUBS.filter(club => club.ratingConfidence === "individual")).toHaveLength(780);
    expect(CLUBS.filter(club => club.ratingConfidence === "division-average")).toHaveLength(183);
  });
});

describe("starting Elo calibration", () => {
  it("keeps elite, strong second-tier and microstate club strength separated", () => {
    expect(CLUB_BY_ID["spain-real-madrid"].baseElo).toBe(1998);
    expect(CLUB_BY_ID["germany-bayern-munich"].baseElo).toBe(2027);
    expect(CLUB_BY_ID["denmark-br-ndby-if"].baseElo).toBe(1575);
    expect(CLUB_BY_ID["gibraltar-lincoln-red-imps-fc"].baseElo).toBe(1349);
    expect(CLUB_BY_ID["san-marino-sp-tre-fiori"].baseElo).toBe(964);
    expect(CLUB_BY_ID["san-marino-ss-virtus"].baseElo).toBe(1131);
    expect(CLUB_BY_ID["san-marino-sp-tre-penne"].baseElo).toBe(1004);
    expect(CLUBS.filter(club=>club.associationId==="san-marino").every(club=>club.baseElo<=1133)).toBe(true);
    expect(CLUB_BY_ID["san-marino-sp-tre-fiori"].leaguePosition).toBe(1);
  });

  it("uses individual ClubElo ratings for clubs previously flattened to league averages", () => {
    expect(CLUB_BY_ID["scotland-rangers"].baseElo).toBe(1638);
    expect(CLUB_BY_ID["scotland-hibernian"].baseElo).toBe(1473);
    expect(CLUB_BY_ID["czechia-ac-sparta-praha"].baseElo).toBe(1635);
    expect(CLUB_BY_ID["poland-lech-poznan"].ratingConfidence).toBe("individual");
    expect(CLUB_BY_ID["sweden-hammarby-if"].baseElo).toBe(1638);
    expect(CLUBS.filter((club) => club.ratingConfidence === "individual").length).toBeGreaterThanOrEqual(490);
  });

  it("keeps the expanded verified crest coverage", () => {
    expect(CLUBS.filter((club) => club.logoUrl).length).toBeGreaterThanOrEqual(893);
    expect(CLUB_BY_ID["russia-zenit-st-petersburg"].logoUrl).toContain("/logos/russia/Zenit.svg");
    expect(CLUB_BY_ID["germany-sc-paderborn-07"].logoUrl).toContain("/logos/germany/SC_Paderborn.svg");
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
    .slice(0, 42)
    .map((club) => club.id);

  it("gives the 42 highest-rated clubs the mathematically necessary byes", () => {
    const draw = createRoundDraw(ids, ratings, 20261204);
    expect(draw.roundName).toBe("Preliminary Round");
    expect(draw.targetNextRound).toBe(512);
    expect(draw.byes).toHaveLength(42);
    expect(draw.pairings).toHaveLength(470);
    expect(draw.byes).toEqual(expectedByeIds);
  });

  it("randomly pairs every non-bye club exactly once", () => {
    const draw = createRoundDraw(ids, ratings, 20261204);
    const paired = draw.pairings.flat();
    const preliminaryTeams = ids.filter((id) => !draw.byes.includes(id));
    expect(paired).toHaveLength(940);
    expect(new Set(paired).size).toBe(940);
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

describe("upset leaderboard ranking", () => {
  it("includes every upset and sorts the least-likely winners first", () => {
    const results = [
      { id:"routine", upsetProbability:21.4, homeScore:2, awayScore:0, playedAt:"2026-12-01" },
      { id:"small", upsetProbability:51.2, homeScore:1, awayScore:0, playedAt:"2026-12-02" },
      { id:"wild", upsetProbability:97.8, homeScore:2, awayScore:1, playedAt:"2026-12-03" },
      { id:"huge", upsetProbability:86.5, homeScore:5, awayScore:0, playedAt:"2026-12-04" },
      { id:"legacy", winnerWinProbability:8.1, homeScore:0, awayScore:1, playedAt:"2026-12-05" }
    ];
    expect(getUpsetLeaderboard(results).map((record) => record.id)).toEqual([
      "wild", "legacy", "huge", "small"
    ]);
    expect(getUpsetLeaderboard(results)).toHaveLength(4);
    expect(getUpsetLeaderboard([
      {id:"even",upsetProbability:50,homeScore:0,awayScore:0,playedAt:"2026-12-06"},
      {id:"edge",upsetProbability:50.1,homeScore:1,awayScore:0,playedAt:"2026-12-07"}
    ]).map((record) => record.id)).toEqual(["edge"]);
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


describe("small-association preliminary and open qualifying rounds", () => {
  it("sends the 555 lowest-ranked clubs to the preliminary round and randomizes their pairings", () => {
    const world=startTournament(createWorld(42));
    const tournament=world.currentTournament;
    expect(tournament.roundName).toBe("Preliminary Round");
    expect(tournament.preliminaryTeamCount).toBe(555);
    expect(tournament.directEntryCount).toBe(427);
    expect(tournament.roundMatches).toHaveLength(277);
    expect(tournament.byes).toHaveLength(1);
    const ranked=Object.keys(world.teams).sort((a,b)=>
      (world.teams[b].elo-world.teams[a].elo) ||
      CLUB_BY_ID[a].name.localeCompare(CLUB_BY_ID[b].name)
    );
    const expectedDirect=ranked.slice(0,427);
    const expectedPreliminary=ranked.slice(427);
    expect(new Set(tournament.currentEntrants)).toEqual(new Set(expectedPreliminary));
    expect(new Set(tournament.directEntrants)).toEqual(new Set(expectedDirect));
    expect(tournament.byes).toEqual([expectedPreliminary[0]]);
    const ids=tournament.roundMatches.flatMap(f=>[f.homeId,f.awayId]);
    expect([...ids,...tournament.byes]).toHaveLength(555);
    expect(new Set([...ids,...tournament.byes])).toEqual(new Set(expectedPreliminary));
  });

  it("uses a fully open random cut in qualification to create 512 main-round entrants", () => {
    const started=startTournament(createWorld(43));
    const result=simulateRound(started);
    const tournament=result.world.currentTournament;
    expect(result.simulated).toBe(277);
    expect(tournament.roundName).toBe("Qualifying Round 2");
    expect(tournament.phase).toBe("qualifying");
    expect(tournament.currentEntrants).toHaveLength(705);
    expect(started.currentTournament.directEntrants).toContain("england-manchester-city");
    expect(started.currentTournament.directEntrants).toContain("england-chelsea");
    expect(started.currentTournament.currentEntrants).not.toContain("england-manchester-city");
    expect(started.currentTournament.currentEntrants).not.toContain("england-chelsea");
    expect(tournament.currentEntrants).toContain("england-manchester-city");
    expect(tournament.currentEntrants).toContain("england-chelsea");
    expect(tournament.byes).toHaveLength(319);
    expect(tournament.roundMatches).toHaveLength(193);
    const previousRounds = getTournamentRoundHistory(result.world, tournament.number);
    expect(previousRounds.map((round) => round.roundName)).toEqual(["Preliminary Round"]);
    expect(previousRounds[0].fixtures).toHaveLength(277);
    expect(previousRounds[0].fixtures.every((fixture) => fixture.status === "played" && fixture.recordId)).toBe(true);
    expect(previousRounds[0].fixtures.every((fixture) => fixture.roundName === "Preliminary Round")).toBe(true);
    const all=[...tournament.byes,...tournament.roundMatches.flatMap(f=>[f.homeId,f.awayId])];
    expect(new Set(all).size).toBe(705);
    const openDraw=createOpenCutDraw(tournament.currentEntrants,512,12345);
    const shuffledAgain=createOpenCutDraw(tournament.currentEntrants,512,12346);
    expect(openDraw.pairings).not.toEqual(shuffledAgain.pairings);
    expect(openDraw.byes).not.toEqual(shuffledAgain.byes);
  });

  it("simulates only the selected individual fixture", () => {
    const started=startTournament(createWorld(44));
    const target=started.currentTournament.roundMatches[12];
    const result=simulateFixture(started,target.id);
    expect(result.record).not.toBeNull();
    expect(result.record.fixtureId).toBe(target.id);
    expect(result.world.currentTournament.roundMatches.filter(f=>f.status==="played")).toHaveLength(1);
  });

  it("resets an in-progress tournament to the exact pre-tournament state", () => {
    const initial=createWorld(45);
    const started=startTournament(initial);
    const target=started.currentTournament.roundMatches[0];
    const played=simulateFixture(started,target.id).world;
    const reset=resetTournament(played);
    expect(reset.currentTournament).toBeNull();
    expect(reset.matchHistory).toHaveLength(0);
    for (const club of CLUBS) {
      expect(reset.teams[club.id].elo).toBe(initial.teams[club.id].elo);
      expect(reset.teams[club.id].stats).toEqual(initial.teams[club.id].stats);
      expect(reset.teams[club.id].rankHistory).toEqual(initial.teams[club.id].rankHistory);
    }
  });
});


describe("Elo gap match dominance", () => {
  it("gives an elite club overwhelming possession, shot volume and xG against a microstate team", () => {
    const world=startTournament(createWorld(20261205));
    const fixture=world.currentTournament.roundMatches[0];
    fixture.homeId="spain-real-madrid";
    fixture.awayId="san-marino-san-marino-academy-u22";
    const result=simulateFixture(world,fixture.id);
    expect(result.record).not.toBeNull();
    expect(result.record.eloBefore.home-result.record.eloBefore.away).toBeGreaterThan(1_000);
    expect(result.record.homeStats.possessionTicks).toBeGreaterThan(75);
    expect(result.record.homeStats.shots).toBeGreaterThan(result.record.awayStats.shots*8);
    expect(result.record.homeStats.xg).toBeGreaterThan(result.record.awayStats.xg*8);
    expect(result.record.homeScore).toBeGreaterThan(result.record.awayScore);
    expect(result.record.homeScore).toBeGreaterThanOrEqual(5);
  });

  it("makes a 600-point favourite dominate across repeated fixtures without guaranteeing each result", () => {
    let homeShots = 0, awayShots = 0, homeXg = 0, awayXg = 0, homeWins = 0;
    const matchCount = 12;
    for (let seed = 20261206; seed < 20261206 + matchCount; seed += 1) {
      const world=startTournament(createWorld(seed));
      const fixture=world.currentTournament.roundMatches[0];
      fixture.homeId="france-paris-saint-germain";
      fixture.awayId="romania-fc-arges";
      const record=simulateFixture(world,fixture.id).record;
      expect(record).not.toBeNull();
      expect(record.eloBefore.home-record.eloBefore.away).toBeGreaterThan(500);
      homeShots += record.homeStats.shots;
      awayShots += record.awayStats.shots;
      homeXg += record.homeStats.xg;
      awayXg += record.awayStats.xg;
      if (record.homeScore > record.awayScore) homeWins += 1;
    }
    expect(homeShots).toBeGreaterThan(awayShots * 1.5);
    expect(homeXg).toBeGreaterThan(awayXg * 2.5);
    expect(homeWins).toBeGreaterThanOrEqual(7);
  });
});


describe("underdog blowout control", () => {
  it("applies one-goal underdog pressure from the 80th minute through regulation full-time", () => {
    expect(getComebackPressure(1998, 1448, 0, 1, 79)).toBe(0);
    expect(getComebackPressure(1998, 1448, 0, 1, 80)).toBe(87);
    expect(getComebackPressure(1998, 1448, 0, 1, 90)).toBe(87);
    expect(getComebackPressure(1998, 1448, 0, 1, 91)).toBe(0);
  });

  it("resets one-goal pressure during extra time and restores it at minute 115", () => {
    expect(getComebackPressure(1998, 1448, 0, 1, 91)).toBe(0);
    expect(getComebackPressure(1998, 1448, 0, 1, 105)).toBe(0);
    expect(getComebackPressure(1998, 1448, 0, 1, 114)).toBe(0);
    expect(getComebackPressure(1998, 1448, 0, 1, 115)).toBe(87);
    expect(getComebackPressure(1998, 1448, 0, 1, 120)).toBe(87);
  });

  it("applies the same late pressure when the home club is the underdog", () => {
    expect(getComebackPressure(1448, 1998, 1, 0, 79)).toBe(0);
    expect(getComebackPressure(1448, 1998, 1, 0, 80)).toBe(87);
    expect(getComebackPressure(1448, 1998, 1, 0, 114)).toBe(0);
    expect(getComebackPressure(1448, 1998, 1, 0, 115)).toBe(87);
  });

  it("starts two-goal underdog pressure five minutes before the one-goal trigger", () => {
    expect(getComebackPressure(1998, 1448, 0, 2, 74)).toBe(0);
    expect(getComebackPressure(1998, 1448, 0, 2, 75)).toBe(174);
    expect(getComebackPressure(1998, 1448, 0, 2, 80)).toBe(174);
    expect(getComebackPressure(1998, 1448, 0, 1, 75)).toBe(0);
    expect(getComebackPressure(1998, 1448, 0, 1, 80)).toBe(87);
  });

  it("resets two-goal pressure during extra time and restores it at minute 115", () => {
    expect(getComebackPressure(1998, 1448, 0, 2, 91)).toBe(0);
    expect(getComebackPressure(1998, 1448, 0, 2, 105)).toBe(0);
    expect(getComebackPressure(1998, 1448, 0, 2, 114)).toBe(0);
    expect(getComebackPressure(1998, 1448, 0, 2, 115)).toBe(174);
    expect(getComebackPressure(1998, 1448, 0, 2, 120)).toBe(174);
  });

  it("adds stronger-team comeback pressure to a three-goal underdog lead at any minute", () => {
    expect(getComebackPressure(1998, 1448, 0, 3)).toBeGreaterThan(0);
    expect(getComebackPressure(1998, 1448, 0, 5)).toBeGreaterThan(
      getComebackPressure(1998, 1448, 0, 3)
    );
    expect(getComebackPressure(1448, 1998, 3, 0)).toBeGreaterThan(0);
  });

  it("does not dampen blowouts by the higher-rated club", () => {
    expect(getComebackPressure(1998, 1448, 5, 0)).toBe(0);
    expect(getComebackPressure(1448, 1998, 0, 5)).toBe(0);
  });

  it("preserves the underdog's pre-match win probability", () => {
    const forecast = predictMatchOutcome(1998, 1448);
    expect(forecast.awayWinProbability).toBeGreaterThan(0.08);
    expect(forecast.awayWinProbability).toBeLessThan(0.13);
  });
});

describe("bounded combined match-day form", () => {
  it("prevents extreme form rolls from turning Roma against Lugano into a mismatch", () => {
    expect(getMatchFormSwingLimit(1877, 1675)).toBe(200);
    expect(getMatchFormDifference(1877, 1675, 547, -547)).toBe(200);
    expect(getMatchFormDifference(1877, 1675, -547, 547)).toBe(-200);

    const forecast = predictMatchOutcome(1877, 1675);
    expect(forecast.homeWinProbability).toBeGreaterThan(0.65);
    expect(forecast.homeWinProbability).toBeLessThan(0.75);
    expect(forecast.awayWinProbability).toBeGreaterThan(0.25);
    expect(forecast.awayExpectedGoals).toBeLessThan(0.85);
  });

  it("widens the form allowance smoothly for genuine large mismatches", () => {
    expect(getMatchFormSwingLimit(1998, 1448)).toBe(294);
    expect(getMatchFormSwingLimit(1800, 1200)).toBe(300);
    expect(getMatchFormDifference(1998, 1448, 547, -547)).toBe(294);
  });
});

describe("moderate-gap scoring calibration", () => {
  it("reduces Glacis-v-Haverfordwest goal pressure while keeping the underdog upset chance high", () => {
    // The current seed ratings are Glacis United 1205 and Haverfordwest County 1016.
    // This is a meaningful favourite, not a 14-0-level strength mismatch.
    const forecast = predictMatchOutcome(1205, 1016);
    expect(forecast.homeWinProbability).toBeGreaterThan(0.5);
    expect(forecast.awayWinProbability).toBeGreaterThan(0.32);
    expect(forecast.homeExpectedGoals).toBeLessThan(1.85);
    expect(forecast.awayExpectedGoals).toBeGreaterThan(0.7);
  });

  it("increases rather than suppresses the underdog route in a 600-Elo mismatch", () => {
    const forecast = predictMatchOutcome(1800, 1200);
    expect(forecast.homeWinProbability).toBeGreaterThan(0.85);
    expect(forecast.awayWinProbability).toBeGreaterThan(0.07);
  });

  it("retains the previous dominance curve for truly huge mismatches", () => {
    const forecast = predictMatchOutcome(1998, 960);
    expect(forecast.homeExpectedGoals).toBeGreaterThan(10);
    expect(forecast.awayExpectedGoals).toBeLessThan(0.1);
    expect(forecast.homeWinProbability).toBeGreaterThan(0.999);
  });
});

describe("tournament variety", () => {
  it("does not make the same two superclubs finalists in every seeded world", () => {
    const finalists = new Set();
    const finalPairs = [];
    for (let seed = 20261220; seed < 20261225; seed += 1) {
      let world = startTournament(createWorld(seed));
      let guard = 0;
      while (world.currentTournament && world.currentTournament.roundName !== "Final" && guard < 12) {
        world = simulateRound(world).world;
        guard += 1;
      }
      expect(world.currentTournament?.roundName).toBe("Final");
      const finalFixture = world.currentTournament.roundMatches.find((fixture) => fixture.status === "scheduled");
      expect(finalFixture).toBeTruthy();
      finalists.add(finalFixture.homeId);
      finalists.add(finalFixture.awayId);
      finalPairs.push([finalFixture.homeId, finalFixture.awayId]);
    }
    expect(finalists.size).toBeGreaterThanOrEqual(5);
    expect(finalPairs.some(([home, away]) =>
      !([home, away].includes("spain-fc-barcelona") && [home, away].includes("spain-real-madrid"))
    )).toBe(true);
  }, 30000);

  it("keeps a 1,000-Elo mismatch dominant while making mid-sized gaps less deterministic", () => {
    const midGap = predictMatchOutcome(1900, 1600);
    const hugeGap = predictMatchOutcome(1998, 960);
    expect(midGap.awayWinProbability).toBeGreaterThan(0.05);
    expect(midGap.homeWinProbability).toBeLessThan(0.95);
    expect(hugeGap.homeExpectedGoals).toBeGreaterThan(10);
    expect(hugeGap.awayExpectedGoals).toBeLessThan(0.1);
    expect(hugeGap.homeWinProbability).toBeGreaterThan(0.999);
  });
});

describe("shot and goal statistics consistency", () => {
  it("never records a goal without also recording an on-target shot", () => {
    for (let seed = 20261240; seed < 20261340; seed += 1) {
      const world = startTournament(createWorld(seed));
      const fixture = world.currentTournament.roundMatches[0];
      fixture.homeId = "malta-hamrun-spartans";
      fixture.awayId = "gibraltar-st-josephs-fc";
      const record = simulateFixture(world, fixture.id).record;
      expect(record).not.toBeNull();
      expect(record.homeStats.shotsOnTarget).toBeGreaterThanOrEqual(record.homeScore);
      expect(record.awayStats.shotsOnTarget).toBeGreaterThanOrEqual(record.awayScore);
      expect(record.homeStats.shots).toBeGreaterThanOrEqual(record.homeStats.shotsOnTarget);
      expect(record.awayStats.shots).toBeGreaterThanOrEqual(record.awayStats.shotsOnTarget);
    }
  });
});

describe("match-day variance and blowout tails", () => {
  it("allows a much stronger visiting side to win by seven or more at Ibrox", () => {
    const awayScores = [];
    const homeScores = [];
    for (let seed = 61000; seed < 61300; seed += 1) {
      const initial = createWorld(seed);
      initial.id = "ibrox-blowout-test-" + seed;
      const world = startTournament(initial);
      const fixture = world.currentTournament.roundMatches[0];
      fixture.homeId = "scotland-rangers";
      fixture.awayId = "england-liverpool";
      const record = simulateFixture(world, fixture.id).record;
      expect(record).not.toBeNull();
      homeScores.push(record.homeScore);
      awayScores.push(record.awayScore);
    }
    expect(Math.max(...awayScores)).toBeGreaterThanOrEqual(7);
    expect(awayScores.some((score, index) => score >= 7 && homeScores[index] <= 1)).toBe(true);
    expect(awayScores.some((score, index) => score <= homeScores[index])).toBe(true);
  }, 30000);

  it("keeps a 150-Elo match uncertain enough for either side to win", () => {
    const forecast = predictMatchOutcome(1800, 1650);
    expect(forecast.homeWinProbability).toBeGreaterThan(0.5);
    expect(forecast.homeWinProbability).toBeLessThan(0.9);
    expect(forecast.awayWinProbability).toBeGreaterThan(0.1);
  });

  it("uses the same match-day variance in the pre-match forecast", () => {
    const close = predictMatchOutcome(1700, 1700);
    const awayFavourite = predictMatchOutcome(1638, 1950);
    expect(close.homeWinProbability).toBeGreaterThan(close.awayWinProbability);
    expect(awayFavourite.homeWinProbability).toBeGreaterThan(0.01);
    expect(awayFavourite.awayWinProbability).toBeGreaterThan(awayFavourite.homeWinProbability);
  });
});

describe("home advantage", () => {
  it("gives the home side a small edge in the forecast without overwhelming equal teams", () => {
    const equalStrength = predictMatchOutcome(1700, 1700);
    expect(equalStrength.homeExpectedGoals).toBeGreaterThan(equalStrength.awayExpectedGoals);
    expect(equalStrength.homeWinProbability).toBeGreaterThan(equalStrength.awayWinProbability);
    expect(equalStrength.homeWinProbability - equalStrength.awayWinProbability).toBeLessThan(0.1);
  });
});

describe("match forecast odds", () => {
  it("uses the same expected-goals model as the match engine", () => {
    const close = predictMatchOutcome(1700, 1700);
    const psgAgainstArges = predictMatchOutcome(1989, 1376);
    const madridAgainstSanMarino = predictMatchOutcome(1998, 960);
    expect(close.homeWinProbability).toBeGreaterThan(0.4);
    expect(close.homeWinProbability).toBeLessThan(0.6);
    expect(psgAgainstArges.homeExpectedGoals).toBeGreaterThan(psgAgainstArges.awayExpectedGoals * 8);
    expect(psgAgainstArges.awayWinProbability).toBeGreaterThan(0.05);
    expect(psgAgainstArges.awayWinProbability).toBeLessThan(0.1);
    expect(psgAgainstArges.homeWinProbability).toBeGreaterThan(0.9);
    expect(madridAgainstSanMarino.homeExpectedGoals).toBeGreaterThan(10);
    expect(madridAgainstSanMarino.awayExpectedGoals).toBeLessThan(0.1);
    expect(madridAgainstSanMarino.homeWinProbability).toBeGreaterThan(0.999);
  });
});


describe("expanded dated ClubElo coverage", () => {
  it("uses the 4 December 2026 ratings across more European leagues", () => {
    const samples = {
      "russia-fc-rodina-moscow":1520, "finland-fc-inter":1510,
      "latvia-riga-fc":1484, "bosnia-herzegovina-fk-velez-mostar":1280,
      "kazakhstan-kairat-almaty":1462, "armenia-fc-noah":1466,
      "albania-fk-egnatia":1438, "north-macedonia-fk-skendija-79":1429,
      "republic-of-ireland-shamrock-rovers-fc":1424, "kosovo-kf-drita":1412,
      "faroe-islands-ki-klaksvik":1410, "lithuania-kauno-zalgiris":1393,
      "georgia-fc-iberia-1999":1393, "moldova-fc-sheriff":1389,
      "estonia-tallinna-fci-levadia":1374, "malta-hamrun-spartans":1364,
      "wales-the-new-saints":1360, "gibraltar-lincoln-red-imps-fc":1349,
      "luxembourg-fc-atert-bissen":1333, "montenegro-fk-sutjeska-niksic":1264,
      "romania-fc-arges":1435, "bulgaria-pfc-levski-sofia":1579,
      "ukraine-fc-shakhtar-donetsk":1670, "denmark-fc-k-benhavn":1671,
      "czechia-ac-sparta-praha":1635, "croatia-dinamo-zagreb":1672,
      "serbia-red-star-belgrade":1672, "poland-lech-poznan":1670,
      "austria-fc-red-bull-salzburg":1652, "sweden-hammarby-if":1638,
      "norway-fk-bod-glimt":1786, "greece-olympiakos-cfp":1743
    };
    for (const [id, elo] of Object.entries(samples)) {
      expect(CLUB_BY_ID[id]).toMatchObject({
        baseElo:elo, ratingConfidence:"individual",
        ratingSource:"ClubElo 2026-12-04", ratingDate:"2026-12-04"
      });
    }
  });

  it("refreshes 4 December ClubElo ratings across 25 additional league tables", () => {
    const samples = {
      "russia-zenit-st-petersburg": 1818,
      "russia-fc-krasnodar": 1739,
      "russia-fc-spartak-moscow": 1725,
      "russia-dinamo-moscow": 1702,
      "russia-cska-moscow": 1681,
      "russia-fc-rostov": 1620,
      "russia-lokomotiv-moscow": 1614,
      "russia-fc-baltika-kaliningrad": 1606,
      "russia-fc-rubin-kazan": 1581,
      "russia-krylya-sovetov-samara": 1546,
      "russia-fc-akhmat-grozny": 1541,
      "russia-fc-orenburg": 1537,
      "russia-fc-dynamo-makhachkala": 1510,
      "russia-fc-fakel-voronezh": 1502,
      "russia-fc-akron-tolyatti": 1479,
      "russia-fc-rodina-moscow": 1520,
      "greece-olympiakos-cfp": 1743,
      "greece-aek-athens": 1696,
      "greece-panathinaikos": 1678,
      "greece-paok-thessaloniki": 1652,
      "greece-aris-thessaloniki": 1527,
      "greece-kalamata": 1515,
      "greece-ofi-crete": 1494,
      "greece-iraklis": 1459,
      "greece-levadiakos-fc": 1448,
      "greece-atromitos": 1430,
      "greece-asteras-tripolis": 1403,
      "greece-ae-kifisia": 1401,
      "greece-panetolikos-fc": 1387,
      "greece-volos-nfc": 1346,
      "greece-kallithea-fc": 1372,
      "greece-ael-1964": 1358,
      "greece-panserraikos-fc": 1329,
      "azerbaijan-fk-karabakh": 1584,
      "azerbaijan-sabah-fk": 1566,
      "azerbaijan-pfc-turan-tauz": 1481,
      "azerbaijan-pfc-neftchi": 1478,
      "azerbaijan-zira-fk": 1450,
      "azerbaijan-shamakhi-fk": 1333,
      "azerbaijan-araz-nakhchivan": 1299,
      "azerbaijan-imisli-fk": 1288,
      "azerbaijan-fc-kapaz-ganja": 1275,
      "azerbaijan-fk-qabala": 1235,
      "azerbaijan-shafa-baku": 1112,
      "bulgaria-pfc-levski-sofia": 1579,
      "bulgaria-pfc-ludogorets-razgrad": 1562,
      "bulgaria-cska-sofia": 1521,
      "bulgaria-fc-cska-1948-sofia": 1454,
      "bulgaria-fc-arda-kardzhali": 1402,
      "bulgaria-pfc-cherno-more-varna": 1371,
      "bulgaria-botev-plovdiv": 1358,
      "bulgaria-lokomotiv-plovdiv": 1332,
      "bulgaria-pfc-slavia-sofia": 1314,
      "bulgaria-botev-vratsa": 1287,
      "bulgaria-lokomotiv-sofia": 1276,
      "bulgaria-pfc-spartak-varna": 1269,
      "bulgaria-dunav-rousse": 1246,
      "bulgaria-pfc-septemvri-sofia": 1231,
      "slovenia-nk-celje": 1532,
      "slovenia-nk-olimpija": 1479,
      "slovenia-fc-koper": 1479,
      "slovenia-nk-maribor": 1475,
      "slovenia-nk-bravo": 1423,
      "slovenia-nk-nafta-1903": 1315,
      "slovenia-nk-aluminij": 1304,
      "slovenia-ns-mura": 1299,
      "slovenia-nk-radomlje": 1285,
      "slovenia-brinje-grosuplje": 1280,
      "iceland-vikingur-reykjavik": 1521,
      "iceland-valur-reykjavik": 1398,
      "iceland-stjarnan-fc": 1376,
      "iceland-brei-ablik-ubk": 1371,
      "iceland-ka-akureyri": 1267,
      "finland-fc-inter": 1510,
      "finland-kups": 1456,
      "finland-hjk": 1423,
      "finland-ilves": 1402,
      "finland-sjk": 1347,
      "bosnia-herzegovina-fk-borac-banja-luka": 1493,
      "bosnia-herzegovina-hsk-zrinjski-mostar": 1486,
      "bosnia-herzegovina-fk-sarajevo": 1389,
      "bosnia-herzegovina-fk-velez-mostar": 1280,
      "bosnia-herzegovina-nk-zeljeznicar": 1266,
      "latvia-riga-fc": 1484,
      "latvia-fc-rfs": 1451,
      "latvia-fk-auda": 1315,
      "latvia-fk-liepaja": 1274,
      "latvia-bfc-daugavpils": 1248,
      "belarus-maxline-vitebsk": 1479,
      "belarus-dinamo-minsk": 1437,
      "belarus-neman-grodno": 1391,
      "belarus-dinamo-brest": 1382,
      "belarus-torpedo-belaz-zhodino": 1345,
      "belarus-bate-borisov": 1282,
      "armenia-fc-noah": 1466,
      "armenia-fc-ararat-armenia": 1431,
      "armenia-pyunik-yerevan": 1418,
      "armenia-alashkert-martuni": 1327,
      "armenia-fc-urartu": 1320,
      "kazakhstan-kairat-almaty": 1462,
      "kazakhstan-fc-ordabasy": 1441,
      "kazakhstan-fc-astana": 1436,
      "kazakhstan-fk-aktobe": 1386,
      "kazakhstan-fc-tobol": 1366,
      "albania-fk-egnatia": 1438,
      "albania-fc-dinamo-city": 1400,
      "albania-af-elbasani": 1377,
      "albania-ks-vllaznia": 1376,
      "albania-kf-partizani": 1344,
      "north-macedonia-fk-skendija-79": 1429,
      "north-macedonia-fk-vardar": 1391,
      "north-macedonia-fk-sileks": 1319,
      "republic-of-ireland-shamrock-rovers-fc": 1424,
      "republic-of-ireland-derry-city-fc": 1378,
      "republic-of-ireland-shelbourne-fc": 1376,
      "republic-of-ireland-bohemian-fc": 1357,
      "republic-of-ireland-st-patrick-s-athletic-fc": 1350,
      "kosovo-kf-drita": 1412,
      "kosovo-kf-ballkani": 1376,
      "kosovo-kf-prishtina": 1368,
      "kosovo-kf-malisheva": 1326,
      "kosovo-kf-dukagjini": 1245,
      "faroe-islands-ki-klaksvik": 1410,
      "faroe-islands-nsi-runavik": 1338,
      "faroe-islands-hb-torshavn": 1322,
      "faroe-islands-vikingur-g-ta": 1270,
      "lithuania-kauno-zalgiris": 1393,
      "lithuania-vilniaus-zalgiris": 1354,
      "lithuania-fk-panevezys": 1297,
      "lithuania-kauno-raj-hegelmann": 1251,
      "lithuania-gargzdu-banga": 1245,
      "georgia-fc-iberia-1999": 1393,
      "georgia-dinamo-tbilisi": 1378,
      "georgia-fc-torpedo-kutaisi": 1341,
      "georgia-fc-dila-gori": 1310,
      "georgia-fc-spaeri": 1155,
      "moldova-fc-sheriff": 1389,
      "moldova-fc-petrocub": 1357,
      "moldova-fc-zimbru": 1330,
      "moldova-fc-milsami": 1237,
      "estonia-tallinna-fci-levadia": 1374,
      "estonia-nomme-kalju-fc": 1284,
      "estonia-paide-linnameeskond": 1262,
      "estonia-tallinna-fc-flora": 1245,
      "malta-hamrun-spartans": 1364,
      "malta-floriana-fc": 1279,
      "malta-marsaxlokk-fc": 1251,
      "malta-birkirkara-fc": 1244,
      "malta-hibernians-fc": 1213,
      "malta-valletta-fc": 1186,
      "wales-the-new-saints": 1360,
      "wales-connah-s-quay-nomads": 1151,
      "wales-penybont": 1144,
      "wales-caernarfon-town": 1084,
      "wales-haverfordwest-county": 1016,
      "gibraltar-lincoln-red-imps-fc": 1349,
      "gibraltar-st-josephs-fc": 1205,
      "gibraltar-fc-magpies": 1035,
      "luxembourg-fc-atert-bissen": 1333,
      "luxembourg-fc-differdange-03": 1321,
      "luxembourg-una-strassen": 1296,
      "luxembourg-us-mondorf-les-bains": 1255,
      "luxembourg-f91-dudelange": 1241,
      "luxembourg-racing-luxembourg": 1196,
      "montenegro-fk-sutjeska-niksic": 1264,
      "montenegro-fk-mornar": 1232,
      "montenegro-fk-decic": 1207,
      "montenegro-ofk-petrovac": 1193,
      "northern-ireland-larne-fc": 1310,
      "northern-ireland-linfield-fc": 1305,
      "northern-ireland-coleraine-fc": 1304,
      "northern-ireland-glentoran-fc": 1243,
      "northern-ireland-cliftonville-fc": 1179,
      "northern-ireland-dungannon-swifts-fc": 1134,
      "san-marino-ss-virtus": 1131,
      "san-marino-sp-la-fiorita": 1099,
      "san-marino-sp-tre-fiori": 964
};
    for (const [id, elo] of Object.entries(samples)) {
      expect(CLUB_BY_ID[id]).toMatchObject({
        baseElo: elo,
        baseRating: Math.round((elo - 850) / 12),
        ratingConfidence: "individual",
        ratingSource: "ClubElo 2026-12-04",
        ratingDate: "2026-12-04"
      });
    }
  });

  it("includes source-matched crests from three additional associations", () => {
    const added = [
      "estonia-tallinna-fc-flora", "cyprus-eny-digenis-ypsonas", "slovenia-nk-olimpija"
    ];
    expect(added.every(id => CLUB_BY_ID[id].logoSource === "JoseArroyave/football-logos (MIT)")).toBe(true);
    expect(CLUBS.filter(club => club.logoUrl).length).toBeGreaterThanOrEqual(922);
  });
});


describe("football-logos.cc crest attribution", () => {
  it("maps nine Maltese clubs to their exact source pages and retains attribution", () => {
    const mapped = [
      ["malta-balzan-fc","balzan"], ["malta-birkirkara-fc","birkirkara"],
      ["malta-floriana-fc","floriana"], ["malta-gzira-united","gzira"],
      ["malta-hibernians-fc","hibernians"], ["malta-marsaxlokk-fc","marsaxlokk"],
      ["malta-mosta-fc","mosta"], ["malta-sliema-wanderers-fc","sliema"],
      ["malta-valletta-fc","valletta"]
    ];
    for (const [id,slug] of mapped) {
      expect(CLUB_BY_ID[id].logoUrl).toMatch(/^https:\/\/assets\.football-logos\.cc\/logos\/malta\/700x700\//);
      expect(CLUB_BY_ID[id].logoSource).toBe("football-logos.cc (credit required; club owns trademark)");
      expect(CLUB_BY_ID[id].logoSourceUrl).toBe(`https://football-logos.cc/malta/${slug}/`);
    }
    expect(CLUBS.filter(club => club.logoUrl).length).toBeGreaterThanOrEqual(931);
  });
});


describe("football-logos.cc Gibraltar, Kosovo and Andorra crests", () => {
  it("maps 19 exact club badges and preserves source-page attribution", () => {
    const ids = ["gibraltar-college-1975-fc","gibraltar-europa-fc","gibraltar-europa-point-fc","gibraltar-glacis-united-fc","gibraltar-fc-hound-dogs","gibraltar-lions-gibraltar-fc","gibraltar-lynx-fc","gibraltar-fc-magpies","gibraltar-mons-calpe-fc","gibraltar-st-josephs-fc","kosovo-kf-ballkani","kosovo-kf-drenica","kosovo-kf-dukagjini","kosovo-kf-feronikeli","kosovo-kf-gjilani","kosovo-kf-llapi","kosovo-kf-prishtina","kosovo-fc-vushtrria","andorra-penya-encarnada"];
    for (const id of ids) {
      expect(CLUB_BY_ID[id].logoUrl).toMatch(/^https:\/\/assets\.football-logos\.cc\/logos\//);
      expect(CLUB_BY_ID[id].logoSource).toBe("football-logos.cc (credit required; club owns trademark)");
      expect(CLUB_BY_ID[id].logoSourceUrl).toMatch(/^https:\/\/football-logos\.cc\//);
    }
    expect(CLUBS.filter(club => club.logoUrl).length).toBeGreaterThanOrEqual(950);
  });
});


describe("Liechtenstein crest coverage", () => {
  it("maps FC Vaduz to the exact Liechtenstein club crest and its source page", () => {
    expect(CLUB_BY_ID["liechtenstein-fc-vaduz"].logoUrl).toBe("https://assets.football-logos.cc/logos/liechtenstein/700x700/vaduz.49fa78ff.png");
    expect(CLUB_BY_ID["liechtenstein-fc-vaduz"].logoSourceUrl).toBe("https://football-logos.cc/liechtenstein/vaduz/");
    expect(CLUBS.filter(club => club.logoUrl).length).toBeGreaterThanOrEqual(951);
  });
});


describe("Montenegro crest coverage", () => {
  it("maps eight exact Montenegrin club badges and keeps source attribution", () => {
    const ids = ["montenegro-fk-arsenal-tivat","montenegro-fk-bokelj","montenegro-fk-buducnost","montenegro-fk-decic","montenegro-fk-jezero","montenegro-fk-mornar","montenegro-ofk-petrovac","montenegro-fk-sutjeska-niksic"];
    for (const id of ids) {
      expect(CLUB_BY_ID[id].logoUrl).toMatch(/^https:\/\/assets\.football-logos\.cc\/logos\/montenegro\/700x700\//);
      expect(CLUB_BY_ID[id].logoSourceUrl).toMatch(/^https:\/\/football-logos\.cc\/montenegro\//);
    }
    expect(CLUBS.filter(club => club.logoUrl).length).toBeGreaterThanOrEqual(959);
  });
});


describe("reserve-team and CC0 crest handling", () => {
  it("uses the parent Anderlecht crest for RSCA Futures and the CC0 Vora badge", () => {
    expect(CLUB_BY_ID["belgium-rsca-futures"].logoUrl).toBe(CLUB_BY_ID["belgium-rsc-anderlecht"].logoUrl);
    expect(CLUB_BY_ID["belgium-rsca-futures"].logoSource).toContain("shared parent-club identity");
    expect(CLUB_BY_ID["albania-vora-fk"]).toMatchObject({
      logoUrl:"https://upload.wikimedia.org/wikipedia/commons/8/82/Fk_vora_2.png",
      logoSource:"Wikimedia Commons (CC0 1.0)",
      logoSourceUrl:"https://commons.wikimedia.org/wiki/File:Fk_vora_2.png"
    });
    expect(CLUBS.filter(club => club.logoUrl).length).toBeGreaterThanOrEqual(961);
  });
});


describe("Greek and Andorran verified crests", () => {
  it("maps Panthrakikos and CF Esperança d'Andorra with matching source records", () => {
    expect(CLUB_BY_ID["greece-panthrakikos-fc"]).toMatchObject({
      logoUrl:"https://images.seeklogo.com/logo-png/56/1/panthrakikos-komotini-logo-png_seeklogo-565560.png",
      logoSource:"Seeklogo (Panthrakikos Komotini crest listing; club owns trademark)"
    });
    expect(CLUB_BY_ID["andorra-cf-esperanca-d-andorra"]).toMatchObject({
      logoUrl:"https://www.footylogos.com/downloads/logo/cf-esperanca-dandorra-logo-footylogos.png",
      logoSource:"FootyLogos.com (credit source; club owns trademark)",
      logoSourceUrl:"https://www.footylogos.com/logos/cf-esperanca-dandorra"
    });
    expect(CLUBS.filter(club => club.logoUrl).length).toBe(982);
  });
});


describe("Panthrakikos crest verification", () => {
  it("uses the matching green circular torch crest and records its source", () => {
    expect(CLUB_BY_ID["greece-panthrakikos-fc"]).toMatchObject({
      logoUrl:"https://images.seeklogo.com/logo-png/56/1/panthrakikos-komotini-logo-png_seeklogo-565560.png",
      logoSource:"Seeklogo (Panthrakikos Komotini crest listing; club owns trademark)",
      logoSourceUrl:"https://seeklogo.com/vector-logo/565560/panthrakikos-komotini"
    });
  });
});

describe("expanded verified crest coverage", () => {
  it("maps eleven additional exact club badges to their identifying source pages", () => {
    const expected = {
      "kazakhstan-fc-altai": ["https://api.qjl.kz/storage/club-images/Altw.webp", "https://qjl.kz/ru/clubs/altay"],
      "bosnia-herzegovina-bsk-banja-luka": ["https://r2.thesportsdb.com/images/media/team/badge/vizs2e1689326848.png", "https://www.thesportsdb.com/team/147518-BSK-Banja-Luka"],
      "andorra-ac-d-escaldes": ["https://assets.footylogos.com/logos/atletic-club-descaldes/atletic-club-descaldes-logo-footylogos.svg", "https://www.footylogos.com/logos/atletic-club-descaldes"],
      "greece-apollon-pontus-fc": ["https://tmssl.akamaized.net/images/wappen/head/3392.png?lm=1720444658", "https://www.transfermarkt.com/apollon-pontou/datenfakten/verein/3392"],
      "greece-zakynthos-fc": ["https://images.seeklogo.com/logo-png/27/1/aps-zakynthos-fc-logo-png_seeklogo-271455.png", "https://seeklogo.com/vector-logo/271455/aps-zakynthos-fc"],
      "greece-pas-pyrgos": ["https://www.pyrgosafc.com/api/media/file/PYRGOS%20AFC%202026%20OFFICIAL%20LOGO-04%20%281%29.png", "https://www.pyrgosafc.com/en"],
      "andorra-sporting-club-d-escaldes": ["https://scescaldes.com/wp-content/uploads/2025/05/sporting-club-escaldes-escudo-2025.png", "https://scescaldes.com/fr/notre-bouclier/"],
      "malta-birzebbuga-st-peter-s": ["https://upload.wikimedia.org/wikipedia/commons/4/41/Bir%C5%BCebbu%C4%A1a_St._Peter%27s_F.C._badge.png", "https://commons.wikimedia.org/wiki/File:Bir%C5%BCebbu%C4%A1a_St._Peter%27s_F.C._badge.png"],
      "malta-zabbar-st-patrick-fc": ["https://ips.gov.mt/NR/image/3539347", "https://ips.gov.mt/NR/TM63039"],
      "montenegro-ofk-mladost-donja-gorica": ["https://images.seeklogo.com/logo-png/49/1/ofk-mladost-donja-gorica-logo-png_seeklogo-492300.png", "https://seeklogo.com/vector-logo/492300/ofk-mladost-donja-gorica"],
      "montenegro-fk-otrant-olympic": ["https://www.logotypes101.com/logos/535/E7D476399AE2383462F8DC20D5777C3A/fk_otrant-olympic_ulcinj-ulqin.png", "https://www.logotypes101.com/logo/fk-otrant-olympic-ulcinj-ulqin"]
    };
    for (const [id,[logoUrl,sourceUrl]] of Object.entries(expected)) {
      expect(CLUB_BY_ID[id].logoUrl).toBe(logoUrl);
      expect(CLUB_BY_ID[id].logoSourceUrl).toBe(sourceUrl);
      expect(CLUB_BY_ID[id].logoSource).toBeTruthy();
    }
    expect(CLUBS.filter(club => club.logoUrl).length).toBe(982);
  });

  it("uses the Andorra municipal register crest for CE Casa de Portugal", () => {
    expect(CLUB_BY_ID["andorra-ce-casa-de-portugal"]).toMatchObject({
      logoUrl:"https://cdn.prognosticos.pt/images/team/team-ce-casa-de-portugal-26888-logo.webp",
      logoSource:"Prognosticos team profile (isolated crest image)",
      logoSourceUrl:"https://www.prognosticos.pt/equipas/ce-casa-de-portugal"
    });
  });
});

describe("UEFA-style association coefficients", () => {
  it("uses UEFA baseline values, qualifying-round weighting and knockout progression bonuses", () => {
    const englandId = CLUBS.find(club => club.association === "England").id;
    const scotlandId = CLUBS.find(club => club.association === "Scotland").id;
    const record = {
      id: "coefficient-final", worldId: "coefficient-test-world", worldNo: 1, tournamentNo: 1,
      homeId: englandId, awayId: scotlandId, homeScore: 2, awayScore: 1,
      roundName: "Final", playedAt: "2026-12-04T12:00:00.000Z"
    };
    const table = getAssociationCoefficientRankings([record]);
    const england = table.find(row => row.association === "England");
    const scotland = table.find(row => row.association === "Scotland");
    expect(england.baseCoefficient).toBe(109.019);
    expect(england.currentSeasonCoefficient).toBe(0.048);
    expect(scotland.currentSeasonCoefficient).toBe(0.208);
    expect(table[0].association).toBe("England");
    expect(table[0].starRating).toBe(5);
  });

  it("awards a draw to both clubs and half match points in the preliminary round", () => {
    const englandId = CLUBS.find(club => club.association === "England").id;
    const scotlandId = CLUBS.find(club => club.association === "Scotland").id;
    const preliminaryDraw = {
      id: "coefficient-prelim", worldId: "coefficient-test-world", worldNo: 1, tournamentNo: 2,
      homeId: englandId, awayId: scotlandId, homeScore: 1, awayScore: 1,
      penaltyScore: {home:5,away:4}, roundName: "Preliminary Round", playedAt: "2026-12-04T12:00:00.000Z"
    };
    // A completed final in the same cup makes this a completed coefficient
    // season, while ensuring England and Scotland only contribute their
    // preliminary-round draw points to the values asserted below.
    const liechtensteinClub = CLUB_BY_ID["liechtenstein-fc-vaduz"].id;
    const otherLiechtensteinClub = CLUB_BY_ID["liechtenstein-fc-balzers"].id;
    const final = {
      id: "coefficient-final-completes-season", worldId: "coefficient-test-world", worldNo: 1, tournamentNo: 2,
      homeId: liechtensteinClub, awayId: otherLiechtensteinClub, homeScore: 1, awayScore: 0,
      roundName: "Final", playedAt: "2026-12-04T12:30:00.000Z"
    };
    const table = getAssociationCoefficientRankings([preliminaryDraw, final]);
    expect(table.find(row => row.association === "England").currentSeasonCoefficient).toBe(0.010);
    expect(table.find(row => row.association === "Scotland").currentSeasonCoefficient).toBe(0.083);
  });
});

describe("extended history records", () => {
  it("identifies home and away wins and match-stat records separately", () => {
    const records = [
      {homeId:"h",awayId:"a",homeScore:7,awayScore:1,winnerId:"h",upsetProbability:4,homeStats:{shots:14,xg:2.4,corners:8,yellowCards:2,redCards:0},awayStats:{shots:3,xg:0.2,corners:1,yellowCards:1,redCards:1}},
      {homeId:"b",awayId:"c",homeScore:0,awayScore:6,winnerId:"c",upsetProbability:88,homeStats:{shots:2,xg:0.1,corners:2,yellowCards:3,redCards:0},awayStats:{shots:16,xg:3.8,corners:10,yellowCards:0,redCards:0}}
    ];
    const highlights = getHistoryHighlights({matchHistory:records});
    expect(highlights.biggestWin.homeId).toBe("h");
    expect(highlights.biggestHomeWin.homeId).toBe("h");
    expect(highlights.biggestAwayWin.awayId).toBe("c");
    expect(highlights.mostTeamGoals.homeId).toBe("h");
    expect(highlights.mostShots.awayId).toBe("c");
    expect(highlights.highestXg.awayId).toBe("c");
    expect(highlights.mostCorners.awayId).toBe("c");
    expect(highlights.mostCards.homeId).toBe("h");
    expect(highlights.biggestUpset.homeId).toBe("b");
  });

  it("builds all-time club leaderboards across match and title records", () => {
    const clubs = [
      {id:"one",name:"One",association:"A"},
      {id:"two",name:"Two",association:"B"},
      {id:"three",name:"Three",association:"C"}
    ];
    const records = [
      {homeId:"one",awayId:"two",homeScore:2,awayScore:0,winnerId:"one"},
      {homeId:"three",awayId:"one",homeScore:1,awayScore:3,winnerId:"one"},
      {homeId:"two",awayId:"three",homeScore:1,awayScore:2,winnerId:"three"}
    ];
    const leaders = getAllTimeClubRecords(records,[{championId:"one"},{championId:"three"}],clubs);
    expect(leaders.mostTitles[0]).toMatchObject({clubId:"one",titles:1});
    expect(leaders.mostWins[0]).toMatchObject({clubId:"one",wins:2});
    expect(leaders.mostGoals[0]).toMatchObject({clubId:"one",goalsFor:5});
  });
});

describe("match completion report and Elo setting", () => {
  it("keeps the just-finished live match available for a full-time report until dismissed or replaced", () => {
    const started = startTournament(createWorld(71));
    const fixture = started.currentTournament.roundMatches[0];
    const result = simulateFixture(started,fixture.id);
    expect(result.record).toBeTruthy();
    expect(result.world.liveMatch).toBeNull();
    expect(result.world.completedLiveMatch).toMatchObject({
      isComplete:true, recordId:result.record.id,
      homeScore:result.record.homeScore, awayScore:result.record.awayScore
    });
    const nextFixture = result.world.currentTournament.roundMatches.find(item => item.status === "scheduled");
    if (nextFixture) {
      const next = startMatch(result.world,nextFixture.id);
      expect(next.completedLiveMatch).toBeNull();
    }
  });

  it("can freeze dynamic Elo without disabling match results and statistics", () => {
    const world = createWorld(72);
    world.settings.dynamicElo = false;
    const started = startTournament(world);
    const fixture = started.currentTournament.roundMatches[0];
    const homeBefore = started.teams[fixture.homeId].elo;
    const awayBefore = started.teams[fixture.awayId].elo;
    const result = simulateFixture(started,fixture.id);
    expect(result.record).toMatchObject({dynamicEloEnabled:false,eloDeltaHome:0,eloDeltaAway:0});
    expect(result.world.teams[fixture.homeId].elo).toBe(homeBefore);
    expect(result.world.teams[fixture.awayId].elo).toBe(awayBefore);
    expect(result.world.teams[fixture.homeId].stats.matches).toBe(1);
  });
});


describe("round simulation report handling", () => {
  it("does not leave an arbitrary last-fixture report after simulating a whole round", () => {
    const started = startTournament(createWorld(73));
    const result = simulateRound(started);
    expect(result.simulated).toBeGreaterThan(0);
    expect(result.records).toHaveLength(result.simulated);
    expect(result.world.completedLiveMatch).toBeNull();
    for (const record of result.records) {
      expect(result.world.matchHistory.some(item => item.id === record.id)).toBe(true);
    }
  });
});


describe("Liechtenstein senior-club field and UEFA representation", () => {
  it("includes exactly the seven senior LFV clubs, with Vaduz representing Liechtenstein", () => {
    const liechtenstein = CLUBS.filter(club => club.association === "Liechtenstein");
    expect(TOTAL_CLUBS).toBe(982);
    expect(liechtenstein).toHaveLength(7);
    expect(liechtenstein.map(club => club.name).sort()).toEqual([
      "FC Balzers","FC Ruggell","FC Schaan","FC Triesen","FC Triesenberg","FC Vaduz","USV Eschen/Mauren"
    ]);
    expect(CLUB_BY_ID["liechtenstein-fc-vaduz"]).toMatchObject({
      name:"FC Vaduz",association:"Liechtenstein",competition:"Swiss Super League",
      baseElo:1422,ratingConfidence:"individual"
    });
    expect(CLUB_BY_ID["liechtenstein-usv-eschen-mauren"].competition).toBe("Swiss 1. Liga");
    expect(CLUB_BY_ID["liechtenstein-fc-balzers"].competition).toBe("Swiss 2. Liga interregional");
    expect(CLUB_BY_ID["liechtenstein-fc-ruggell"].competition).toBe("Swiss 2. Liga interregional");
    expect(CLUB_BY_ID["liechtenstein-fc-schaan"].competition).toBe("Swiss 2. Liga");
    expect(CLUB_BY_ID["liechtenstein-fc-triesenberg"].competition).toBe("Swiss 3. Liga");
    expect(CLUB_BY_ID["liechtenstein-fc-triesen"].competition).toBe("Swiss 4. Liga");
    expect(liechtenstein.filter(club => club.ratingConfidence === "competition-tier-estimate")).toHaveLength(6);
    expect(liechtenstein.every(club => club.logoUrl && club.verificationSourceUrl)).toBe(true);
  });

  it("includes Liechtenstein as the 55th UEFA association with its official five-year baseline", () => {
    const table = getAssociationCoefficientRankings([]);
    expect(table).toHaveLength(55);
    const liechtenstein = table.find(row => row.association === "Liechtenstein");
    expect(liechtenstein).toMatchObject({
      clubCount:7,baseCoefficient:11,projectedCoefficient:11,rank:39
    });
  });

  it("uses the current Sumqayıt FK identity, 2026-12-04 ClubElo value and correct crest", () => {
    expect(CLUB_BY_ID["azerbaijan-sumqayit-fk"]).toMatchObject({
      name:"Sumqayıt FK",baseElo:1282,ratingConfidence:"individual",
      logoUrl:"https://assets.football-logos.cc/logos/azerbaijan/700x700/sumqayit.33ac21d2.png"
    });
    expect(CLUB_BY_ID["azerbaijan-fk-standard-sumgayit"]).toBeUndefined();
  });

  it("migrates old Vaduz and obsolete Standard Sumgayit IDs without dropping world history", () => {
    const world = createWorld(88);
    const vaduz = world.teams["liechtenstein-fc-vaduz"];
    const sumqayit = world.teams["azerbaijan-sumqayit-fk"];
    delete world.teams["liechtenstein-fc-vaduz"];
    delete world.teams["azerbaijan-sumqayit-fk"];
    world.teams["switzerland-fc-vaduz"] = vaduz;
    world.teams["azerbaijan-fk-standard-sumgayit"] = sumqayit;
    for (const id of [
      "liechtenstein-usv-eschen-mauren","liechtenstein-fc-balzers","liechtenstein-fc-ruggell",
      "liechtenstein-fc-schaan","liechtenstein-fc-triesenberg","liechtenstein-fc-triesen"
    ]) delete world.teams[id];
    world.matchHistory.push({
      id:"legacy-identity-test",homeId:"switzerland-fc-vaduz",
      awayId:"azerbaijan-fk-standard-sumgayit",winnerId:"switzerland-fc-vaduz",
      homeScore:2,awayScore:1
    });
    const oldSave = {schemaVersion:4,active:world,archives:[]};
    const restored = hydrateSave(oldSave);
    expect(restored.active.teams["liechtenstein-fc-vaduz"].elo).toBe(vaduz.elo);
    expect(restored.active.teams["azerbaijan-sumqayit-fk"].elo).toBe(sumqayit.elo);
    expect(restored.active.matchHistory[0]).toMatchObject({
      homeId:"liechtenstein-fc-vaduz",
      awayId:"azerbaijan-sumqayit-fk",
      winnerId:"liechtenstein-fc-vaduz"
    });
    expect(Object.keys(restored.active.teams)).toHaveLength(982);
  });
});


describe("five-cup coefficient transition", () => {
  it("removes the UEFA starting baseline after five completed cups and then uses only Madness coefficients", () => {
    const englandId = CLUBS.find(club => club.association === "England").id;
    const scotlandId = CLUBS.find(club => club.association === "Scotland").id;
    const records = Array.from({length:5},(_,index)=>({
      id:"mature-coefficient-"+(index+1),
      worldId:"coefficient-maturity-world",
      worldNo:1,
      tournamentNo:index+1,
      homeId:englandId,
      awayId:scotlandId,
      homeScore:2,
      awayScore:1,
      roundName:"Final",
      playedAt:"2026-12-"+String(5+index).padStart(2,"0")+"T12:00:00.000Z"
    }));
    const table = getAssociationCoefficientRankings(records);
    expect(table).toHaveLength(55);
    const england = table.find(row => row.association === "England");
    expect(england.completedCupCount).toBe(5);
    expect(england.coefficientMode).toBe("madness-only");
    expect(england.uefaStartingBaseline).toBe(109.019);
    expect(england.baseCoefficient).toBe(0);
    expect(england.projectedCoefficient).toBe(england.madnessCoefficient);
    expect(england.madnessCoefficient).toBeGreaterThan(0);
  });

  it("does not count an unfinished tournament toward the five-cup handover", () => {
    const englandId = CLUBS.find(club => club.association === "England").id;
    const scotlandId = CLUBS.find(club => club.association === "Scotland").id;
    const records = Array.from({length:5},(_,index)=>({
      id:"unfinished-coefficient-"+(index+1),
      worldId:"unfinished-coefficient-world",
      worldNo:1,
      tournamentNo:index+1,
      homeId:englandId,
      awayId:scotlandId,
      homeScore:2,
      awayScore:1,
      roundName:"Semi-finals",
      playedAt:"2026-12-"+String(5+index).padStart(2,"0")+"T12:00:00.000Z"
    }));
    const table = getAssociationCoefficientRankings(records);
    const england = table.find(row => row.association === "England");
    expect(england.completedCupCount).toBe(0);
    expect(england.coefficientMode).toBe("uefa-transition");
    expect(england.baseCoefficient).toBe(109.019);
    expect(england.madnessCoefficient).toBe(0);
  });
});


describe("penalty shoot-out score in fixture history", () => {
  it("persists the penalty score on completed fixtures and archived rounds", () => {
    let penaltyResult = null;
    for (let seed = 120; seed < 160 && !penaltyResult; seed += 1) {
      const started = startTournament(createWorld(seed));
      const fixture = started.currentTournament.roundMatches[0];
      const live = startMatch(started,fixture.id);
      live.liveMatch.minute = 119;
      live.liveMatch.homeScore = 0;
      live.liveMatch.awayScore = 0;
      const result = stepMatch(live);
      if (result.record?.penaltyScore) penaltyResult = {result,fixtureId:fixture.id};
    }
    expect(penaltyResult).not.toBeNull();
    const {result,fixtureId} = penaltyResult;
    const fixture = result.world.currentTournament.roundMatches.find(item=>item.id===fixtureId);
    expect(fixture.winnerBy).toBe("penalties");
    expect(fixture.penaltyScore).toEqual(result.record.penaltyScore);
    const archived = getTournamentRoundHistory(result.world,result.record.tournamentNo);
    const historicFixture = archived.flatMap(round=>round.fixtures).find(item=>item.id===fixtureId);
    expect(historicFixture.penaltyScore).toEqual(result.record.penaltyScore);
  });
});


describe("transparent crest asset corrections", () => {
  it("keeps background-free crest assets for the corrected smaller-league clubs", () => {
    expect(CLUB_BY_ID["andorra-ac-d-escaldes"].logoUrl).toBe("https://assets.footylogos.com/logos/atletic-club-descaldes/atletic-club-descaldes-logo-footylogos.svg");
    expect(CLUB_BY_ID["andorra-ce-casa-de-portugal"].logoUrl).toBe("https://cdn.prognosticos.pt/images/team/team-ce-casa-de-portugal-26888-logo.webp");
    expect(CLUB_BY_ID["montenegro-ofk-mladost-donja-gorica"].logoUrl).toBe("https://images.seeklogo.com/logo-png/49/1/ofk-mladost-donja-gorica-logo-png_seeklogo-492300.png");
    expect(CLUB_BY_ID["azerbaijan-sumqayit-fk"].logoUrl).toBe("https://assets.football-logos.cc/logos/azerbaijan/700x700/sumqayit.33ac21d2.png");
  });
});


describe("best tournament run and Madness news feed", () => {
  it("chooses the furthest completed cup stage across all saved appearances", () => {
    const history = [
      { worldNo: 1, tournamentNo: 1, place: 257, result: "Eliminated", roundName: "Round of 512" },
      { worldNo: 1, tournamentNo: 2, place: 17, result: "Eliminated", roundName: "Quarter-finals" },
      { worldNo: 2, tournamentNo: 1, place: 2, result: "Runner-up", roundName: "Final" },
      { worldNo: 2, tournamentNo: 2, place: 9, result: "Eliminated", roundName: "Round of 16" }
    ];
    expect(getBestTournamentRun(history)).toMatchObject({
      worldNo: 2, tournamentNo: 1, place: 2, result: "Runner-up", roundName: "Final"
    });
    expect(getBestTournamentRun([])).toBeNull();
  });

  it("builds current-world stories from actual results and tournament state", () => {
    const homeId = CLUBS.find(club => club.association === "England").id;
    const awayId = CLUBS.find(club => club.association === "San Marino").id;
    const home = CLUB_BY_ID[homeId];
    const away = CLUB_BY_ID[awayId];
    const record = {
      id: "news-upset-result", worldId: "news-world", worldNo: 3, tournamentNo: 2,
      homeId, awayId, winnerId: awayId, homeScore: 0, awayScore: 2,
      roundName: "Round of 64", upsetProbability: 91, playedAt: "2026-12-08T12:00:00.000Z"
    };
    const finalRecord = {
      ...record, id: "news-final", winnerId: homeId, homeScore: 2, awayScore: 1,
      roundName: "Final", upsetProbability: 0, playedAt: "2026-12-08T13:00:00.000Z"
    };
    const news = getMadnessNews(
      [record, finalRecord],
      [{
        id: "news-cup", worldId: "news-world", worldNo: 3, number: 2,
        championId: homeId, runnerUpId: awayId, completedAt: "2026-12-08T13:00:00.000Z"
      }],
      {
        id: "active-cup", worldId: "active-world", worldNo: 4, number: 1,
        roundName: "Preliminary Round", startedAt: "2026-12-08T11:00:00.000Z",
        roundMatches: [{ status: "played" }, { status: "scheduled" }]
      }
    );
    expect(news.some(story => story.category === "upsets" && story.headline.includes(away.name))).toBe(true);
    expect(news.some(story => story.category === "tournaments" && story.headline.includes(home.name))).toBe(true);
    expect(news.some(story => story.id === "draw-active-world-active-cup" && story.summary.includes("1 completed"))).toBe(true);
  });
});


describe("upset win-chance filters", () => {
  const sample = [
    { id:"clear-upset", winnerWinProbability:12.4, upsetProbability:87.6 },
    { id:"threshold-upset", winnerWinProbability:33.3, upsetProbability:66.7 },
    { id:"just-over-threshold", winnerWinProbability:33.4, upsetProbability:66.6 },
    { id:"small-underdog-win", winnerWinProbability:49.9, upsetProbability:50.1 },
    { id:"even-match", winnerWinProbability:50, upsetProbability:50 }
  ];

  it("shows only winners with a 33.3% pre-match chance or lower by default", () => {
    expect(filterUpsetsByWinChance(sample).map(record => record.id))
      .toEqual(["clear-upset", "threshold-upset"]);
  });

  it("includes minor underdog wins when the expansion toggle is enabled", () => {
    expect(filterUpsetsByWinChance(sample, true).map(record => record.id))
      .toEqual(["clear-upset", "threshold-upset", "just-over-threshold", "small-underdog-win"]);
  });
});

describe("league phase format", () => {
  it("cuts the field to 936 through a qualifying round and splits it into 12 pots of 78", () => {
    const started = startTournament(createWorld(101), "league");
    const qualifying = started.currentTournament;
    expect(LEAGUE_POT_COUNT).toBe(12);
    expect(LEAGUE_MATCHDAYS).toBe(12);
    expect(LEAGUE_ADVANCING_TEAMS).toBe(512);
    expect(LEAGUE_PHASE_TEAMS).toBe(936);
    expect(qualifying.phase).toBe("qualifying");
    expect(qualifying.roundName).toBe("Qualifying Round");
    expect(qualifying.qualifyingTeamCount).toBe(92);
    expect(qualifying.directEntryCount).toBe(890);
    expect(qualifying.roundMatches).toHaveLength(46);
    const ranked = [...CLUBS].sort((a, b) =>
      (started.teams[b.id].elo - started.teams[a.id].elo) || a.name.localeCompare(b.name)
    );
    expect(new Set(qualifying.currentEntrants)).toEqual(new Set(ranked.slice(-92).map(club => club.id)));
    const result = simulateRound(started);
    const tournament = result.world.currentTournament;
    expect(result.simulated).toBe(46);
    expect(tournament.phase).toBe("league");
    expect(tournament.leagueEntrants).toHaveLength(936);
    expect(tournament.roundName).toBe("League Phase · Matchday 1");
    expect(Object.keys(tournament.eliminated)).toHaveLength(46);
    expect(Object.values(tournament.eliminated).every(entry =>
      entry.roundName === "Qualifying Round" && entry.remainingTeams === 936
    )).toBe(true);
    const potValues = Object.values(tournament.pots);
    expect(potValues).toHaveLength(936);
    expect(new Set(potValues).size).toBe(12);
    expect(Array.from({ length: 12 }, (_, index) => potValues.filter(pot => pot === index + 1).length))
      .toEqual(Array(12).fill(78));
    const top = [...tournament.leagueEntrants].sort((a, b) =>
      (result.world.teams[b].elo - result.world.teams[a].elo) || CLUB_BY_ID[a].name.localeCompare(CLUB_BY_ID[b].name)
    );
    expect(tournament.pots[top[0]]).toBe(1);
    expect(tournament.pots[top.at(-1)]).toBe(12);
    expect(tournament.pots["germany-bayern-munich"]).toBe(1);
  }, 30000);

  it("builds 12 matchdays with 6 home, 6 away, no repeat opponents and reciprocal pot draws", () => {
    const started = simulateRound(startTournament(createWorld(102), "league")).world;
    const tournament = started.currentTournament;
    expect(tournament.format).toBe("league");
    expect(tournament.phase).toBe("league");
    expect(tournament.leagueRounds).toHaveLength(12);
    expect(tournament.roundName).toBe("League Phase · Matchday 1");
    expect(tournament.roundMatches).toHaveLength(468);
    const allFixtures = tournament.leagueRounds.flat();
    expect(allFixtures).toHaveLength(5616);
    const home = new Map(), away = new Map(), opponents = new Map(), potOpponents = new Map();
    for (const [homeId, awayId] of allFixtures) {
      expect(homeId).not.toBe(awayId);
      home.set(homeId, (home.get(homeId) ?? 0) + 1);
      away.set(awayId, (away.get(awayId) ?? 0) + 1);
      if (!opponents.has(homeId)) opponents.set(homeId, new Set());
      if (!opponents.has(awayId)) opponents.set(awayId, new Set());
      expect(opponents.get(homeId).has(awayId)).toBe(false);
      opponents.get(homeId).add(awayId);
      opponents.get(awayId).add(homeId);
      for (const [team, opponent] of [[homeId, awayId], [awayId, homeId]]) {
        if (!potOpponents.has(team)) potOpponents.set(team, new Map());
        const map = potOpponents.get(team);
        const pot = tournament.pots[opponent];
        map.set(pot, (map.get(pot) ?? 0) + 1);
      }
    }
    for (const clubId of tournament.leagueEntrants) {
      expect(home.get(clubId)).toBe(6);
      expect(away.get(clubId)).toBe(6);
      expect(opponents.get(clubId).size).toBe(12);
    }
    const pot1Pot6 = allFixtures.filter(([homeId, awayId]) => {
      const homePot = tournament.pots[homeId], awayPot = tournament.pots[awayId];
      return (homePot === 1 && awayPot === 6) || (homePot === 6 && awayPot === 1);
    });
    expect(pot1Pot6).toHaveLength(78);
    for (const [homeId, awayId] of pot1Pot6) {
      const pot1Club = tournament.pots[homeId] === 1 ? homeId : awayId;
      const pot6Club = tournament.pots[homeId] === 6 ? homeId : awayId;
      expect(potOpponents.get(pot1Club).get(6)).toBe(1);
      expect(potOpponents.get(pot6Club).get(1)).toBe(1);
    }
    const deviations = tournament.leagueEntrants.filter(clubId => {
      const map = potOpponents.get(clubId);
      return Array.from({ length: 12 }, (_, index) => index + 1).some(pot => map.get(pot) !== 1);
    });
    expect(deviations).toEqual([]);
  }, 30000);

  it("uses the saved default format and allows a per-draw override", () => {
    const leagueWorld = createWorld(103);
    leagueWorld.settings.cupFormat = "league";
    expect(startTournament(leagueWorld).currentTournament.format).toBe("league");
    const knockoutWorld = createWorld(104);
    knockoutWorld.settings.cupFormat = "knockout";
    expect(startTournament(knockoutWorld).currentTournament.format).toBe("knockout");
    expect(startTournament(knockoutWorld, "league").currentTournament.format).toBe("league");
    expect(startTournament(leagueWorld, "knockout").currentTournament.format).toBe("knockout");
    expect(normalizeCupFormat("anything")).toBe("knockout");
  });

  it("redraws a cup in a different format after reset", () => {
    const started = startTournament(createWorld(109), "knockout");
    const reset = resetTournament(started);
    expect(reset.currentTournament).toBeNull();
    const redrawn = startTournament(reset, "league");
    expect(redrawn.currentTournament.format).toBe("league");
    expect(redrawn.currentTournament.number).toBe(1);
    expect(redrawn.matchHistory).toHaveLength(0);
  });

  it("orders the league table by points, goal difference, goals scored, goals conceded and head-to-head", () => {
    const tournament = { number: 1, entrants: ["a", "b", "c", "d"], pots: { a: 1, b: 2, c: 3, d: 4 } };
    const record = (homeId, awayId, homeScore, awayScore) => ({
      tournamentNo: 1, stage: "league", roundName: "League Phase · Matchday 1",
      homeId, awayId, homeScore, awayScore
    });
    const records = [
      record("a", "b", 1, 0), record("c", "a", 1, 0), record("a", "d", 0, 0),
      record("b", "c", 1, 0), record("b", "d", 0, 0), record("c", "d", 1, 0)
    ];
    const table = computeLeagueStandings(tournament, records);
    expect(table.map(row => row.clubId)).toEqual(["c", "a", "b", "d"]);
    expect(table.find(row => row.clubId === "a")).toMatchObject({
      played: 3, won: 1, drawn: 1, lost: 1, goalsFor: 1, goalsAgainst: 1, goalDifference: 0, points: 4
    });
    expect(table.find(row => row.clubId === "c")).toMatchObject({ points: 6, goalDifference: 1 });
    expect(table.find(row => row.clubId === "d")).toMatchObject({ played: 3, drawn: 2, lost: 1, points: 2 });
    expect(table[0].position).toBe(1);
    expect(table[0].qualified).toBe(true);
  });

  it("finishes league matches at 90 minutes, allows draws and advances to matchday 2", () => {
    const started = simulateRound(startTournament(createWorld(105), "league")).world;
    const result = simulateRound(started);
    const tournament = result.world.currentTournament;
    expect(result.simulated).toBe(468);
    expect(tournament.leagueMatchday).toBe(2);
    expect(tournament.roundName).toBe("League Phase · Matchday 2");
    expect(tournament.roundMatches).toHaveLength(468);
    const records = result.records;
    expect(records).toHaveLength(468);
    expect(records.every(record => record.stage === "league" && record.roundName === "League Phase · Matchday 1")).toBe(true);
    expect(records.every(record => !record.penaltyScore)).toBe(true);
    expect(records.every(record => Math.max(...record.events.map(event => event.minute)) <= 90)).toBe(true);
    const draws = records.filter(record => record.winnerId === null && record.winnerBy === "draw");
    expect(draws.length).toBeGreaterThan(0);
    const standings = computeLeagueStandings(tournament, result.world.matchHistory);
    expect(standings).toHaveLength(936);
    expect(standings.every(row => row.played === 1)).toBe(true);
    expect(standings.reduce((sum, row) => sum + row.points, 0))
      .toBe(records.reduce((sum, record) => sum + (record.winnerId ? 3 : 2), 0));
  }, 30000);

  it("advances the top 512 to the Round of 512 after the final league matchday", () => {
    const started = simulateRound(startTournament(createWorld(108), "league")).world;
    started.currentTournament.leagueRoundCount = 1;
    const result = simulateRound(started);
    const tournament = result.world.currentTournament;
    expect(tournament.phase).toBe("main");
    expect(tournament.roundName).toBe("Round of 512");
    expect(tournament.roundMatches).toHaveLength(256);
    expect(tournament.currentEntrants).toHaveLength(512);
    expect(Object.keys(tournament.eliminated)).toHaveLength(TOTAL_CLUBS - 512);
    const standings = computeLeagueStandings(tournament, result.world.matchHistory);
    expect(standings).toHaveLength(936);
    expect(new Set(tournament.currentEntrants)).toEqual(new Set(standings.slice(0, 512).map(row => row.clubId)));
    expect(tournament.roundMatches.every(fixture => fixture.stage === "knockout")).toBe(true);
  }, 30000);

  it("adds a club season history row as soon as league phase Matchday 12 finishes", () => {
    let world = simulateRound(startTournament(createWorld(111), "league")).world;
    world.currentTournament.leagueRoundCount = 1;
    world = simulateRound(world).world;
    expect(world.currentTournament.leagueStandings).toHaveLength(936);
    expect(world.currentTournament.championId).toBeFalsy();
    expect(world.currentTournament.phase).toBe("main");
    const clubId = world.currentTournament.leagueStandings[0].clubId;
    const seasons = getClubLeaguePhaseSeasons(clubId, world, []);
    expect(seasons).toHaveLength(1);
    expect(seasons[0].live).toBe(true);
    expect(seasons[0].worldNo).toBe(world.number);
    expect(seasons[0].played).toBe(1);
    expect(seasons[0].position).toBe(1);
    expect(seasons[0].qualified).toBe(true);
    const otherId = world.currentTournament.leagueStandings[935].clubId;
    expect(getClubLeaguePhaseSeasons(otherId, world, [])[0].qualified).toBe(false);
  }, 30000);

  it("stores completed league phase tables and team records for past cups", () => {
    let world = simulateRound(startTournament(createWorld(110), "league")).world;
    world.currentTournament.leagueRoundCount = 1;
    world = simulateRound(world).world;
    let guard = 0;
    while (world.currentTournament && !world.currentTournament.championId && guard < 15) {
      world = simulateRound(world).world;
      guard += 1;
    }
    expect(world.currentTournament.championId).toBeTruthy();
    const completed = world.completedTournaments[0];
    expect(completed.format).toBe("league");
    expect(completed.leagueStandings).toHaveLength(936);
    expect(completed.leagueEntrants).toHaveLength(936);
    expect(Object.keys(completed.pots)).toHaveLength(936);
    const championHistory = world.teamTournamentHistory[completed.championId][0];
    expect(championHistory.leaguePhase).toBeTruthy();
    expect(championHistory.leaguePhase.position).toBeGreaterThanOrEqual(1);
    expect(championHistory.leaguePhase.played).toBe(1);
    const restored = hydrateSave(serializeSave(world, []));
    expect(restored.active.completedTournaments[0].format).toBe("league");
    expect(restored.active.completedTournaments[0].leagueStandings).toHaveLength(936);
    expect(getLeaguePhaseTeamRecords(world.completedTournaments, "best")).toHaveLength(936);
  }, 60000);

  it("orders best and worst single-season league phase teams by points, goal difference, goals scored then goals conceded", () => {
    const standing = (clubId, goalsFor, goalsAgainst, extra = {}) => ({
      clubId, pot: 1, position: 1, played: 12, won: 0, drawn: 0, lost: 0,
      goalsFor, goalsAgainst, goalDifference: goalsFor - goalsAgainst, points: 0, ...extra
    });
    const completed = [
      {
        id: "cup-1", number: 1, worldNo: 1, format: "league", championId: "alpha",
        completedAt: "2026-01-01T00:00:00.000Z",
        leagueStandings: [
          standing("alpha", 22, 12),   // GD +10, GF 22
          standing("beta", 25, 15),    // GD +10, GF 25
          standing("gamma", 30, 20),   // GD +10, GF 30
          standing("delta", 10, 20),   // GD -10
          standing("epsilon", 10, 25), // GD -15, GF 10
          standing("zeta", 5, 20)      // GD -15, GF 5
        ]
      },
      {
        id: "cup-2", number: 2, worldNo: 2, format: "league", championId: "eta",
        completedAt: "2026-02-01T00:00:00.000Z",
        leagueStandings: [
          standing("alpha", 11, 21),   // Same club, new season record
          standing("eta", 20, 10)
        ]
      },
      { id: "cup-3", number: 1, worldNo: 3, format: "knockout", leagueStandings: null }
    ];
    const best = getLeaguePhaseTeamRecords(completed, "best");
    expect(best.slice(0, 3).map(row => row.clubId)).toEqual(["gamma", "beta", "alpha"]);
    expect(best.slice(-3).map(row => row.clubId)).toEqual(["delta", "epsilon", "zeta"]);
    expect(best.filter(row => row.clubId === "alpha")).toHaveLength(2);
    expect(best.find(row => row.clubId === "eta").cupChampion).toBe(true);
    const worst = getLeaguePhaseTeamRecords(completed, "worst");
    expect(worst.slice(0, 3).map(row => row.clubId)).toEqual(["zeta", "epsilon", "delta"]);
    expect(worst.slice(-3).map(row => row.clubId)).toEqual(["alpha", "beta", "gamma"]);
  });

  it("puts points before goal difference on the best and worst pages", () => {
    const standing = (clubId, goalsFor, goalsAgainst, points) => ({
      clubId, pot: 1, position: 1, played: 12, won: 0, drawn: 0, lost: 0,
      goalsFor, goalsAgainst, goalDifference: goalsFor - goalsAgainst, points
    });
    const completed = [{
      id: "cup-1", number: 1, worldNo: 1, format: "league", championId: "high",
      leagueStandings: [
        standing("high", 30, 10, 12), // More points, huge positive goal difference
        standing("mid", 5, 20, 1),
        standing("low", 20, 18, 0)    // Zero points, positive goal difference
      ]
    }];
    expect(getLeaguePhaseTeamRecords(completed, "best").map(row => row.clubId)).toEqual(["high", "mid", "low"]);
    expect(getLeaguePhaseTeamRecords(completed, "worst").map(row => row.clubId)).toEqual(["low", "mid", "high"]);
  });

  it("uses goals conceded as the third single-season record key", () => {
    const row = (clubId, goalsAgainst) => ({
      clubId, pot: 1, position: 1, played: 12, goalsFor: 10, goalsAgainst,
      goalDifference: 5, points: 30
    });
    const completed = [{
      id: "cup-1", number: 1, worldNo: 1, format: "league", championId: "x",
      leagueStandings: [row("x", 5), row("y", 3)]
    }];
    expect(getLeaguePhaseTeamRecords(completed, "best").map(item => item.clubId)).toEqual(["y", "x"]);
    expect(getLeaguePhaseTeamRecords(completed, "worst").map(item => item.clubId)).toEqual(["x", "y"]);
  });

  it("keeps league phase progress in saves and defaults old saves to knockout", () => {
    const qualifying = startTournament(createWorld(106), "league");
    const restoredQualifying = hydrateSave(serializeSave(qualifying, []));
    expect(restoredQualifying.active.currentTournament.format).toBe("league");
    expect(restoredQualifying.active.currentTournament.phase).toBe("qualifying");
    expect(restoredQualifying.active.currentTournament.roundMatches).toHaveLength(46);
    const league = simulateRound(qualifying).world;
    const restoredLeague = hydrateSave(serializeSave(league, []));
    expect(restoredLeague.active.currentTournament.phase).toBe("league");
    expect(restoredLeague.active.currentTournament.leagueRounds).toHaveLength(12);
    expect(restoredLeague.active.currentTournament.leagueEntrants).toHaveLength(936);
    expect(restoredLeague.active.settings.cupFormat).toBe("knockout");
    const legacy = serializeSave(createWorld(107), []);
    delete legacy.active.settings.cupFormat;
    expect(hydrateSave(legacy).active.settings.cupFormat).toBe("knockout");
  }, 30000);
});
