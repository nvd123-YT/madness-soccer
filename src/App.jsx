import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CLUBS, CLUB_BY_ID, TOTAL_CLUBS, createWorld, startTournament, startMatch,
  nextScheduledFixture, stepMatch, simulateRest, simulateRound, simulateFixture, resetTournament,
  rankTeams, getHistoryHighlights, getUpsetLeaderboard, getTournamentRoundHistory, getAssociationCoefficientRankings,
  getAllTimeClubRecords, getBestTournamentRun, getMadnessNews, filterUpsetsByWinChance, createNewWorldFrom, serializeSave, hydrateSave,
  computeLeagueStandings, normalizeCupFormat, LEAGUE_ADVANCING_TEAMS, LEAGUE_PHASE_TEAMS,
  getLeaguePhaseTeamRecords, getClubLeaguePhaseSeasons
} from "./engine";
import { loadSave, saveSave, clearSave } from "./storage";
import "./styles.css";

const NAV = [
  { id: "overview", label: "Overview", icon: "◫" },
  { id: "tournament", label: "Tournament", icon: "⚽" },
  { id: "league-phase", label: "League phase", icon: "▦" },
  { id: "league-best", label: "Best league phase", icon: "▲" },
  { id: "league-worst", label: "Worst league phase", icon: "▼" },
  { id: "news", label: "Madness news", icon: "▣" },
  { id: "rankings", label: "World rankings", icon: "↗" },
  { id: "leagues", label: "Leagues", icon: "▤" },
  { id: "league-rankings", label: "League rankings", icon: "★" },
  { id: "clubs", label: "Club directory", icon: "♜" },
  { id: "history", label: "History & records", icon: "◷" },
  { id: "honours", label: "Tournament honours", icon: "♛" },
  { id: "biggest-wins", label: "Biggest wins", icon: "↗" },
  { id: "upsets", label: "Upsets", icon: "↯" },
  { id: "settings", label: "Settings", icon: "⚙" }
];
const fmt = (value) => Math.round(Number(value) || 0).toLocaleString("en-US");
const dateFmt = (value) => value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";
const signed = (value) => (value > 0 ? "+" : "") + fmt(value);
const clubName = (id) => CLUB_BY_ID[id]?.name ?? "Unknown club";
const countryName = (club) => club?.association ?? club?.associationId ?? "—";
const matchText = (value) => String(value ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const roundShort = (value) => value === "Preliminary Round" ? "PRELIM" : value ?? "—";
const bestRunLabel = (run) => !run ? "No completed run" : run.result === "Champion" || run.place === 1 ? "Champions" : run.result === "Runner-up" || run.place === 2 ? "Runner-up" : run.roundName ?? run.result ?? "—";
const winnerWinChance = (record) => Math.round(Number(record?.winnerWinProbability ?? (100-(record?.upsetProbability ?? 0)))*10)/10;
function getLastRoundMovement(state) {
  const history=state?.rankHistory ?? [];
  if (history.length<2) return {symbol:"—",places:0,movement:0,label:"No completed round yet"};
  const latest=history[history.length-1], previous=history[history.length-2];
  if (!String(latest.label ?? "").startsWith("After ")) return {symbol:"—",places:0,movement:0,label:"No completed round yet"};
  const movement=(previous.rank ?? latest.rank)-latest.rank;
  return {symbol:movement>0?"↑":movement<0?"↓":"—",places:Math.abs(movement),movement,label:latest.label};
}

function ClubMark({ club, size = "md" }) {
  if (club?.logoUrl) return <img className={"club-mark " + size} src={club.logoUrl} alt={club.name + " crest"} loading="lazy" />;
  const initials = (club?.name ?? "FC").replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "FC";
  const colors = ["#263d5f", "#26364b", "#43324d", "#55412c", "#26425a", "#473b4e"];
  const seed = (club?.id ?? "club").split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return <span className={"club-mark fallback " + size} style={{ "--mark-bg": colors[seed % colors.length] }}>{initials}</span>;
}

function EloPill({ elo, delta }) {
  return <span className="elo-stack"><strong>{fmt(elo)}</strong>{Number.isFinite(delta) && delta !== 0 && <small className={delta > 0 ? "positive" : "negative"}>{signed(delta)}</small>}</span>;
}
function Metric({ label, value, detail, accent = "" }) {
  return <div className="metric-card"><span className="eyebrow">{label}</span><strong className={accent}>{value}</strong>{detail && <small>{detail}</small>}</div>;
}
function SectionTitle({ eyebrow, title, aside }) {
  return <div className="section-title"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h2>{title}</h2></div>{aside}</div>;
}
function EmptyState({ title, text }) {
  return <div className="empty-state"><div className="empty-orbit">✳</div><h3>{title}</h3><p>{text}</p></div>;
}
function MatchScore({ record, compact = false, onClub }) {
  const home = CLUB_BY_ID[record.homeId];
  const away = CLUB_BY_ID[record.awayId];
  return <div className={"match-score " + (compact ? "compact" : "")}>
    <button className="score-team" onClick={() => onClub?.(record.homeId)}><ClubMark club={home} size="sm" /><span>{home?.name ?? "Home"}</span></button>
    <div className="score-centre"><strong>{record.homeScore} <i>:</i> {record.awayScore}</strong>{record.penaltyScore && <small>PEN {record.penaltyScore.home}–{record.penaltyScore.away}</small>}</div>
    <button className="score-team away" onClick={() => onClub?.(record.awayId)}><span>{away?.name ?? "Away"}</span><ClubMark club={away} size="sm" /></button>
  </div>;
}
function SaveBadge({ status }) {
  const label = status === "saved" ? "Saved locally" : status === "saving" ? "Saving…" : status === "failed" ? "Save failed" : "Loading save";
  return <span className={"save-status " + status}><i />{label}</span>;
}

export default function App() {
  const [world, setWorld] = useState(() => createWorld(1));
  const [archives, setArchives] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [saveStatus, setSaveStatus] = useState("loading");
  const [activeTab, setActiveTab] = useState("overview");
  const [selectedClubId, setSelectedClubId] = useState(null);
  const [selectedAssociation, setSelectedAssociation] = useState(null);
  const [clubPageTab, setClubPageTab] = useState("overview");
  const [leaguePageTab, setLeaguePageTab] = useState("teams");
  const [rankSearch, setRankSearch] = useState("");
  const [clubSearch, setClubSearch] = useState("");
  const [matchSearch, setMatchSearch] = useState("");
  const [matchLimit, setMatchLimit] = useState(48);
  const [autoPlay, setAutoPlay] = useState(false);
  const [matchSpeed, setMatchSpeed] = useState(1);
  const [selectedMatchId, setSelectedMatchId] = useState(null);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [drawFormat, setDrawFormat] = useState("knockout");
  const [toast, setToast] = useState("");
  const fileInput = useRef(null);
  const skipFirstSave = useRef(true);

  useEffect(() => {
    let active = true;
    loadSave().then((raw) => {
      if (!active || !raw) return;
      const data = hydrateSave(raw);
      if (data) {
        setWorld(data.active);
        setArchives(data.archives ?? []);
      }
    }).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    setDrawFormat(normalizeCupFormat(world.settings?.cupFormat));
  }, [world.id, world.settings?.cupFormat]);

  useEffect(() => {
    if (!loaded) return;
    if (skipFirstSave.current) {
      skipFirstSave.current = false;
      return;
    }
    setSaveStatus("saving");
    // Save after a short idle period, so auto-play and fast simulation do not
    // rewrite storage between every minute or match.
    const handle = window.setTimeout(async () => {
      const status = await saveSave(serializeSave(world, archives));
      setSaveStatus(status === "failed" ? "failed" : "saved");
    }, 1200);
    return () => window.clearTimeout(handle);
  }, [world, archives, loaded]);

  useEffect(() => {
    if (!autoPlay || !world.liveMatch) return;
    const handle = window.setInterval(() => {
      setWorld((current) => stepMatch(current).world);
    }, 650 / matchSpeed);
    return () => window.clearInterval(handle);
  }, [autoPlay, matchSpeed, world.liveMatch?.fixtureId]);

  useEffect(() => {
    if (!world.liveMatch && autoPlay) setAutoPlay(false);
  }, [world.liveMatch, autoPlay]);

  useEffect(() => {
    if (!toast) return;
    const handle = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(handle);
  }, [toast]);

  const ranking = useMemo(() => rankTeams(world), [world]);
  const activeTournament = world.currentTournament;
  const fixtures = activeTournament?.roundMatches ?? [];
  const playedFixtures = fixtures.filter((fixture) => fixture.status === "played").length;
  const scheduledFixture = nextScheduledFixture(world);
  const allRecords = useMemo(() => {
    const allWorlds = [...archives, world];
    return allWorlds.flatMap((item) => {
      const records = item.matchHistory ?? [];
      if (records.every((record) => record.worldNo !== undefined && record.worldId !== undefined)) return records;
      return records.map((record) => ({ ...record, worldNo: item.number, worldId: item.id }));
    });
  }, [archives, world.matchHistory, world.number, world.id]);
  const allCompleted = useMemo(() => {
    const allWorlds = [...archives, world];
    return allWorlds.flatMap((item) => (item.completedTournaments ?? []).map((tournament) => ({ ...tournament, worldNo: item.number, worldId: item.id }))).sort((a, b) => (b.worldNo - a.worldNo) || (b.number - a.number));
  }, [archives, world.completedTournaments, world.number, world.id]);
  const selectedClub = selectedClubId ? CLUB_BY_ID[selectedClubId] : null;
  const viewingClub = Boolean(selectedClub);
  const viewingLeague = !viewingClub && Boolean(selectedAssociation);
  // Only calculate the history tables that the visible page needs. Scanning
  // every saved match for every hidden tab made each new result slower as the
  // archive grew.
  const needsHighlights = !viewingClub && !viewingLeague && (activeTab === "overview" || activeTab === "history");
  const needsUpsets = !viewingClub && !viewingLeague && activeTab === "upsets";
  const needsLeagueRanking = !viewingClub && (viewingLeague || activeTab === "leagues" || activeTab === "league-rankings");
  const needsClubRecords = !viewingClub && !viewingLeague && activeTab === "history";
  const needsNews = !viewingClub && !viewingLeague && activeTab === "news";
  const needsClubDirectory = !viewingClub && !viewingLeague && activeTab === "clubs";
  const highlights = useMemo(() => {
    if (!needsHighlights) return null;
    const emptyWorld = { matchHistory: allRecords };
    return getHistoryHighlights(emptyWorld);
  }, [allRecords, needsHighlights]);
  const allUpsets = useMemo(() => needsUpsets ? getUpsetLeaderboard(allRecords) : [], [allRecords, needsUpsets]);
  const leagueRanking = useMemo(() => needsLeagueRanking ? getAssociationCoefficientRankings(allRecords) : [], [allRecords, needsLeagueRanking]);
  const clubRecords = useMemo(() => needsClubRecords ? getAllTimeClubRecords(allRecords, allCompleted) : null, [allRecords, allCompleted, needsClubRecords]);
  const clubTournamentHistories = useMemo(() => {
    if (!needsClubDirectory && !selectedClubId) return {};
    const histories = {};
    for (const savedWorld of [...archives, world]) {
      for (const [clubId, entries] of Object.entries(savedWorld.teamTournamentHistory ?? {})) {
        (histories[clubId] ??= []).push(...entries);
      }
    }
    return histories;
  }, [archives, world.teamTournamentHistory, world.number, world.id, needsClubDirectory, selectedClubId]);
  const clubBestRuns = useMemo(() => needsClubDirectory ? Object.fromEntries(
    CLUBS.map(club => [club.id, getBestTournamentRun(clubTournamentHistories[club.id] ?? [])])
  ) : {}, [clubTournamentHistories, needsClubDirectory]);
  const selectedClubBestRun = useMemo(() => selectedClubId
    ? getBestTournamentRun(clubTournamentHistories[selectedClubId] ?? [])
    : null, [selectedClubId, clubTournamentHistories]);
  const madnessNews = useMemo(() => needsNews ? getMadnessNews(
    allRecords,
    allCompleted,
    world.currentTournament ? { ...world.currentTournament, worldNo: world.number, worldId: world.id } : null
  ) : [], [allRecords, allCompleted, world.currentTournament, world.number, world.id, needsNews]);
  const currentLeader = ranking[0];
  const selectedMatch = selectedMatchId ? allRecords.find(record=>record.id===selectedMatchId) : null;
  const filteredRanking = useMemo(() => {
    const q = rankSearch.trim().toLowerCase();
    if (!q) return ranking;
    return ranking.filter(({ club }) => club.name.toLowerCase().includes(q) || countryName(club).toLowerCase().includes(q) || club.competition.toLowerCase().includes(q));
  }, [ranking, rankSearch]);
  const filteredClubs = useMemo(() => {
    const q = clubSearch.trim().toLowerCase();
    if (!q) return CLUBS;
    return CLUBS.filter((club) => club.name.toLowerCase().includes(q) || countryName(club).toLowerCase().includes(q) || club.competition.toLowerCase().includes(q));
  }, [clubSearch]);

  const openClub = (id) => {
    setSelectedMatchId(null);
    setSelectedClubId(id);
    setClubPageTab("overview");
  };
  const openLeague = (association) => {
    setSelectedClubId(null);
    setSelectedMatchId(null);
    setSelectedAssociation(association);
    setLeaguePageTab("teams");
    setActiveTab("league-rankings");
  };
  const openMatch = (id) => { if (id) setSelectedMatchId(id); };
  const playFixture = (fixtureId) => {
    setWorld((current) => startMatch(current, fixtureId));
    setAutoPlay(false);
    setActiveTab("tournament");
  };
  const dismissMatchReport = () => setWorld(current => ({ ...current, completedLiveMatch: null }));
  const setDynamicElo = (enabled) => {
    setWorld(current => ({ ...current, settings: { ...(current.settings ?? {}), dynamicElo: enabled } }));
    setToast(enabled ? "Dynamic Elo ratings enabled." : "Dynamic Elo ratings disabled; match results and statistics will continue normally.");
  };
  const setDefaultCupFormat = (format) => {
    const next = normalizeCupFormat(format);
    setWorld(current => ({ ...current, settings: { ...(current.settings ?? {}), cupFormat: next } }));
    setToast(next === "league" ? "Default cup format set to league phase." : "Default cup format set to knockout phase.");
  };
  const advanceMinute = () => setWorld((current) => stepMatch(current).world);
  const simulateMatchRest = () => {
    setAutoPlay(false);
    setWorld((current) => simulateRest(current).world);
  };
  const simulateOneFixture = (fixtureId) => {
    setAutoPlay(false);
    setWorld((current) => {
      const result=simulateFixture(current,fixtureId);
      if (result.record) setToast(clubName(result.record.homeId)+" "+result.record.homeScore+"–"+result.record.awayScore+" "+clubName(result.record.awayId)+" simulated.");
      return result.world;
    });
  };
  const redrawCurrentTournament = (format = null) => {
    if (!world.currentTournament) return;
    const label = "Cup #" + world.currentTournament.number;
    setAutoPlay(false);
    setWorld(current => {
      const reset = resetTournament(current);
      if (!format) return reset;
      return startTournament(reset, format);
    });
    setSelectedMatchId(null);
    setToast(format
      ? label + " redrawn as " + (format === "league" ? "a league phase cup." : "a knockout cup.")
      : label + " reset. Pre-tournament ratings and statistics restored.");
  };
  const simulateCurrentRound = () => {
    setAutoPlay(false);
    const result = simulateRound(world);
    setWorld(result.world);
    setToast(result.simulated
      ? result.roundName + " simulated: " + result.simulated + " matches completed."
      : "There are no remaining matches to simulate in this round.");
  };
  const beginTournament = () => {
    const format = normalizeCupFormat(drawFormat);
    setWorld((current) => startTournament(current, format));
    setMatchLimit(48);
    setMatchSearch("");
    setActiveTab("tournament");
    const excess = Math.max(0, TOTAL_CLUBS - LEAGUE_PHASE_TEAMS);
    setToast(format === "league"
      ? "League phase draw ready. The " + fmt(excess * 2) + " lowest-Elo clubs play a qualifying round; " + fmt(TOTAL_CLUBS - excess) + " clubs enter the league phase, and the top 512 advance to the Round of 512."
      : "The draw is ready. The 555 lowest-Elo clubs enter the preliminary round; the " + (TOTAL_CLUBS - 555) + " highest-Elo clubs enter directly in Qualifying Round 2.");
  };
  const beginNewWorld = () => {
    if (!window.confirm("Start a new world? This archives the current world's results and resets every club to its original base Elo.")) return;
    const result = createNewWorldFrom({ ...world, archives });
    setWorld(result.active);
    setArchives(result.archives);
    setAutoPlay(false);
    setSelectedClubId(null);
    setSelectedAssociation(null);
    setSelectedMatchId(null);
    setActiveTab("overview");
    setToast("New world created. Previous rankings and tournament history are archived.");
  };
  const resetAllData = async () => {
    if (!window.confirm("RESET ALL DATA? This permanently deletes the current world, every archived world, all tournaments, every match result and all saved statistics in this browser. Export a backup first if you want to keep anything. Continue?")) return;
    setAutoPlay(false);
    setSaveStatus("saving");
    try {
      const cleared = await clearSave();
      if (cleared === "failed") throw new Error("The browser did not allow the saved data to be cleared.");
      const freshWorld = createWorld(1);
      const persisted = await saveSave(serializeSave(freshWorld, []));
      setWorld(freshWorld);
      setArchives([]);
      setSelectedClubId(null);
      setSelectedAssociation(null);
      setSelectedMatchId(null);
      setRankSearch("");
      setClubSearch("");
      setMatchSearch("");
      setShowAllHistory(false);
      setMatchLimit(48);
      setActiveTab("overview");
      setSaveStatus(persisted === "failed" ? "failed" : "saved");
      setToast(persisted === "failed"
        ? "Data reset in memory, but the browser could not save the clean new world."
        : "All simulator data cleared. You are starting from a completely fresh world.");
    } catch (error) {
      setSaveStatus("failed");
      setToast(error.message || "Could not clear all saved simulator data.");
    }
  };
  const exportSave = () => {
    const payload = serializeSave(world, archives);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "madness-soccer-world-" + world.number + "-backup.json";
    anchor.click();
    URL.revokeObjectURL(url);
    setToast("World backup exported.");
  };
  const importSave = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const data = hydrateSave(parsed);
      if (!data) throw new Error("Unsupported save format");
      setWorld(data.active);
      setArchives(data.archives ?? []);
      setAutoPlay(false);
      setSelectedClubId(null);
      setSelectedAssociation(null);
      setToast("World backup imported.");
    } catch {
      setToast("That file is not a valid Madness Soccer Simulator backup.");
    } finally {
      event.target.value = "";
    }
  };

  return <div className="app-shell">
    <div className="noise-overlay" />
    <header className="topbar">
      <button className="brand" onClick={() => { setSelectedClubId(null); setSelectedAssociation(null); setActiveTab("overview"); }} aria-label="Madness Soccer Simulator home">
        <span className="brand-mark">M<span>⚽</span></span>
        <span className="brand-copy"><strong>THE MADNESS</strong><small>SOCCER SIMULATOR</small></span>
      </button>
      <nav className="main-nav" aria-label="Main navigation">
        {NAV.map((item) => <button key={item.id} className={activeTab === item.id ? "active" : ""} onClick={() => { setSelectedClubId(null); setSelectedAssociation(null); setActiveTab(item.id); }}>
          <span>{item.icon}</span>{item.label}
        </button>)}
      </nav>
      <div className="top-actions">
        <SaveBadge status={saveStatus} />
        <button className="icon-button" onClick={exportSave} title="Export backup" aria-label="Export backup">⇧</button>
        <button className="icon-button" onClick={() => fileInput.current?.click()} title="Import backup" aria-label="Import backup">⇩</button>
        <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={importSave} />
      </div>
    </header>

    <main className="page-shell">
      {selectedClub
        ? <ClubProfile club={selectedClub} world={world} archives={archives} ranking={ranking} allRecords={allRecords} allCompleted={allCompleted} bestRun={selectedClubBestRun} tab={clubPageTab} setTab={setClubPageTab} onOpenMatch={openMatch} onLeague={() => openLeague(selectedClub.association)} onBack={() => setSelectedClubId(null)} />
        : selectedAssociation
          ? <LeagueProfilePage
              association={selectedAssociation} clubs={CLUBS} world={world} ranking={ranking}
              allRecords={allRecords} leagueRanking={leagueRanking} tab={leaguePageTab}
              setTab={setLeaguePageTab} onBack={() => setSelectedAssociation(null)}
              onClub={openClub} onLeague={openLeague} onOpenMatch={openMatch}
            />
          : <>
              {activeTab === "overview" && <Overview
                world={world} ranking={ranking} currentLeader={currentLeader} allCompleted={allCompleted}
                highlights={highlights} onTab={setActiveTab} onClub={openClub} onStart={beginTournament}
              />}
              {activeTab === "tournament" && <TournamentPage
                world={world} fixtures={fixtures} allFixtureCount={fixtures.length}
                playedFixtures={playedFixtures} scheduledFixture={scheduledFixture}
                matchSearch={matchSearch} setMatchSearch={setMatchSearch}
                matchLimit={matchLimit} setMatchLimit={setMatchLimit}
                autoPlay={autoPlay} setAutoPlay={setAutoPlay} matchSpeed={matchSpeed} setMatchSpeed={setMatchSpeed}
                onStart={beginTournament} onPlay={playFixture}
                onStep={advanceMinute} onSimulate={simulateMatchRest}
                onSimulateFixture={simulateOneFixture} onSimulateRound={simulateCurrentRound}
                onRedraw={redrawCurrentTournament} drawFormat={drawFormat} setDrawFormat={setDrawFormat}
                onClub={openClub} onOpenMatch={openMatch} onDismissReport={dismissMatchReport}
              />}
              {activeTab === "league-phase" && <LeaguePhasePage world={world} allCompleted={allCompleted} onClub={openClub} />}
              {activeTab === "league-best" && <LeaguePhaseRecordsPage mode="best" allCompleted={allCompleted} onClub={openClub} />}
              {activeTab === "league-worst" && <LeaguePhaseRecordsPage mode="worst" allCompleted={allCompleted} onClub={openClub} />}
              {activeTab === "news" && <NewsPage stories={madnessNews} onClub={openClub} onOpenMatch={openMatch} />}
              {activeTab === "rankings" && <RankingsPage ranking={filteredRanking} search={rankSearch} setSearch={setRankSearch} onClub={openClub} />}
              {activeTab === "leagues" && <LeaguesPage clubs={CLUBS} world={world} leagueRanking={leagueRanking} onLeague={openLeague} />}
              {activeTab === "league-rankings" && <LeagueRankingsPage ranking={leagueRanking} onLeague={openLeague} />}
              {activeTab === "clubs" && <ClubDirectory clubs={filteredClubs} search={clubSearch} setSearch={setClubSearch} bestRuns={clubBestRuns} onClub={openClub} />}
              {activeTab === "history" && <HistoryPage world={world} allRecords={allRecords} highlights={highlights} clubRecords={clubRecords} onClub={openClub} onOpenMatch={openMatch} showAll={showAllHistory} setShowAll={setShowAllHistory} />}
              {activeTab === "honours" && <TournamentHonoursPage tournaments={allCompleted} records={allRecords} onClub={openClub} onOpenMatch={openMatch} />}
              {activeTab === "biggest-wins" && <BiggestWinsPage records={allRecords} onClub={openClub} onOpenMatch={openMatch} />}
              {activeTab === "upsets" && <UpsetsPage upsets={allUpsets} onClub={openClub} onOpenMatch={openMatch} />}
              {activeTab === "settings" && <SettingsPage world={world} onDynamicElo={setDynamicElo} onCupFormat={setDefaultCupFormat} />}
            </>}
    </main>
    <footer className="footer">
      <div><span className="footer-emblem">M</span><span>THE MADNESS SOCCER SIMULATOR</span></div>
      <span>{TOTAL_CLUBS.toLocaleString()} CLUBS · ONE TROPHY · INFINITE POSSIBILITIES</span>
      <span className="footer-logo-credit">LOGOS: <a href="https://github.com/JoseArroyave/football-logos" target="_blank" rel="noreferrer">JoseArroyave (MIT)</a> · <a href="https://football-logos.cc/license/" target="_blank" rel="noreferrer">football-logos.cc (attribution required)</a> · <a href="https://commons.wikimedia.org/wiki/File:Fk_vora_2.png" target="_blank" rel="noreferrer">Wikimedia Commons (CC0)</a> · <a href="https://www.footylogos.com/logo-usage-right" target="_blank" rel="noreferrer">FootyLogos.com (source credit)</a></span>
      <div className="footer-actions">
        <button onClick={beginNewWorld}>Start a new world ↗</button>
        <button className="reset-all-button" onClick={resetAllData}>Reset all data ⟲</button>
      </div>
    </footer>

    {selectedMatch && <MatchDetailsModal record={selectedMatch} onClose={() => setSelectedMatchId(null)} onClub={openClub} />}
    {toast && <div className="toast"><span>✳</span>{toast}</div>}
  </div>;
}

function Overview({ world, ranking, currentLeader, allCompleted, highlights, onTab, onClub, onStart }) {
  const tournament = world.currentTournament;
  const latest = world.matchHistory.slice(-5).reverse();
  const champion = tournament?.championId ? CLUB_BY_ID[tournament.championId] : null;
  return <div className="content-grid">
    <section className="hero-panel">
      <div className="hero-orb orb-one" /><div className="hero-orb orb-two" />
      <div className="hero-copy">
        <div className="eyebrow bright"><span className="live-dot" /> THE EUROPEAN CLUBS MEGA-TOURNAMENT</div>
        <h1>ONE CONTINENT.<br /><em>NO MERCY.</em></h1>
        <p>Every European top flight. The entire EFL. More second-tier challengers. One shot at the crown.</p>
        <div className="hero-buttons">
          {!tournament || champion ? <button className="button-primary" onClick={onStart}>{champion ? "Launch next tournament" : "Start the madness"} <span>→</span></button>
            : <button className="button-primary" onClick={() => onTab("tournament")}>Return to tournament <span>→</span></button>}
          <button className="button-quiet" onClick={() => onTab("rankings")}>Explore world rankings</button>
        </div>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="hero-ring ring-a" /><div className="hero-ring ring-b" />
        <div className="hero-ball">⚽</div>
        <div className="hero-flag flag-a">MADNESS</div><div className="hero-flag flag-b">EST. 2026</div>
      </div>
      <div className="hero-foot"><span>THE LONG ROAD TO GLORY</span><span>WORLD #{world.number} <b>·</b> SEASON {tournament?.number ? "TOURNAMENT " + tournament.number : "READY TO BEGIN"}</span></div>
    </section>

    <section className="metrics-grid">
      <Metric label="Clubs in the field" value={fmt(TOTAL_CLUBS)} detail="54 UEFA top-flight catalogues + lower tiers" />
      <Metric label="World tournaments" value={fmt(world.completedTournaments.length)} detail="History is never reset" />
      <Metric label="Matches played" value={fmt(world.matchHistory.length)} detail="Across this world" />
      <Metric label="World #1" value={currentLeader ? currentLeader.club.name : "—"} detail={currentLeader ? fmt(currentLeader.state.elo) + " Elo" : "Awaiting first world"} accent="metric-leader" />
    </section>

    <section className="panel tournament-summary">
      <SectionTitle eyebrow="THE ROAD TO THE FINAL" title="Tournament control" aside={<button className="text-link" onClick={() => onTab("tournament")}>Open tournament →</button>} />
      {champion ? <div className="champion-banner">
        <div className="champion-cup">♛</div><div><span className="eyebrow">TOURNAMENT #{tournament.number} CHAMPIONS</span><h3>{champion.name}</h3><p>Champions crowned {dateFmt(tournament.completedAt)}. The next world challenge awaits.</p></div>
        <button className="button-primary" onClick={onStart}>Next tournament →</button>
      </div> : tournament ? <div className="tournament-progress">
        <div className="round-stamp"><span>ROUND</span><strong>{tournament.roundNo}</strong></div>
        <div className="progress-info"><div className="progress-top"><strong>{tournament.roundName}</strong><span>{fmt(tournament.roundMatches.filter(x=>x.status==="played").length)} / {fmt(tournament.roundMatches.length)} matches complete</span></div>
          <div className="progress-track"><span style={{width:(tournament.roundMatches.length ? tournament.roundMatches.filter(x=>x.status==="played").length / tournament.roundMatches.length * 100 : 0)+"%"}} /></div>
          <small>{tournament.byes.length ? fmt(tournament.byes.length)+" seeded clubs received byes into the next round." : "Every club in this round has been drawn."}</small>
        </div>
        <button className="button-outline" onClick={() => onTab("tournament")}>View draw →</button>
      </div> : <div className="empty-inline"><span className="empty-symbol">✳</span><div><strong>The bracket is waiting.</strong><p>Start the first tournament to make its draw. The Settings tab lets you choose knockout or league phase as the default format.</p></div><button className="button-primary" onClick={onStart}>Create first draw →</button></div>}
    </section>

    <section className="two-column">
      <div className="panel leader-panel">
        <SectionTitle eyebrow="LIVE WORLD ORDER" title="The top five" aside={<button className="text-link" onClick={() => onTab("rankings")}>Full rankings →</button>} />
        <div className="leader-list">{ranking.slice(0,5).map((row) => <button className="leader-row" key={row.club.id} onClick={() => onClub(row.club.id)}>
          <span className={"rank-number " + (row.rank===1?"first":"")}>#{row.rank}</span><ClubMark club={row.club} /><span className="leader-name"><strong>{row.club.name}</strong><small>{countryName(row.club)}</small></span><span className="leader-elo"><strong>{fmt(row.state.elo)}</strong><small>ELO</small></span><span className="row-chevron">↗</span>
        </button>)}</div>
      </div>
      <div className="panel moments-panel">
        <SectionTitle eyebrow="THE STORY SO FAR" title="World records" aside={<button className="text-link" onClick={() => onTab("history")}>All records →</button>} />
        <RecordFeature label="BIGGEST UPSET" record={highlights.biggestUpset} mode="upset" onClub={onClub} />
        <RecordFeature label="BIGGEST WIN" record={highlights.biggestWin} mode="win" onClub={onClub} />
        <RecordFeature label="MOST GOALS" record={highlights.mostGoals} mode="goals" onClub={onClub} />
      </div>
    </section>

    <section className="panel recent-panel">
      <SectionTitle eyebrow="LATEST ACTION" title="Recent results" aside={<button className="text-link" onClick={() => onTab("history")}>Match archive →</button>} />
      {latest.length ? <div className="recent-list">{latest.map((record) => <div className="recent-row" key={record.id}>
        <span className="recent-stage">{roundShort(record.roundName)}<small>TOURNAMENT {record.tournamentNo}</small></span>
        <MatchScore record={record} compact onClub={onClub} />
        <span className="recent-date">{dateFmt(record.playedAt)}</span>
      </div>)}</div> : <EmptyState title="No matches have kicked off" text="The first result could be a routine win… or an instant giant-killing." />}
    </section>
    <section className="data-footnote"><span>DATABASE NOTE</span><p>Seed ratings use ClubElo individual ratings where available, with division-average estimates for unlisted clubs. New worlds reset to base Elo; tournament results create a separate permanent ranking history.</p></section>
  </div>;
}

function RecordFeature({ label, record, mode, onClub }) {
  if (!record) return <div className="record-feature"><span>{label}</span><strong>Waiting for history</strong><small>The first matches will write this record.</small></div>;
  const winner = record.winnerId;
  const detail = mode === "upset" ? winnerWinChance(record) + "% pre-match winner odds"
    : mode === "win" ? Math.abs(record.homeScore-record.awayScore) + " goal margin"
    : (record.homeScore + record.awayScore) + " total goals";
  return <div className="record-feature"><span>{label}</span><button onClick={()=>onClub(winner)}><strong>{clubName(winner)}</strong></button><small>{clubName(record.homeId)} {record.homeScore}–{record.awayScore} {clubName(record.awayId)} · {detail}</small></div>;
}

function TournamentPage({ world, fixtures, allFixtureCount, playedFixtures, scheduledFixture, matchSearch, setMatchSearch, matchLimit, setMatchLimit, autoPlay, setAutoPlay, matchSpeed, setMatchSpeed, onStart, onPlay, onStep, onSimulate, onSimulateFixture, onSimulateRound, onRedraw, drawFormat, setDrawFormat, onClub, onOpenMatch, onDismissReport }) {
  const tournament = world.currentTournament;
  const live = world.liveMatch;
  const completedMatch = world.completedLiveMatch;
  const matchToDisplay = live ?? completedMatch;
  const champion = tournament?.championId ? CLUB_BY_ID[tournament.championId] : null;
  const [selectedRoundNo, setSelectedRoundNo] = useState(null);
  const [fixtureLeague, setFixtureLeague] = useState("all");
  const [redrawOpen, setRedrawOpen] = useState(false);
  const matchPanelRef = useRef(null);
  useEffect(() => {
    if (!completedMatch?.recordId) return;
    matchPanelRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [completedMatch?.recordId]);
  useEffect(() => {
    setSelectedRoundNo(tournament?.roundNo ?? null);
  }, [tournament?.id, tournament?.roundNo]);
  useEffect(() => {
    setFixtureLeague("all");
  }, [tournament?.id]);
  const archivedRounds = useMemo(
    () => tournament ? getTournamentRoundHistory(world, tournament.number) : [],
    [world.matchHistory, tournament?.number]
  ).map((round, index) => ({ ...round, roundNo: index + 1 }));
  const currentRound = tournament ? {
    roundNo: tournament.roundNo,
    roundName: tournament.roundName,
    fixtures: tournament.roundMatches ?? [],
    byes: tournament.byes ?? [],
    entrants: tournament.currentEntrants ?? []
  } : null;
  const roundViews = !tournament ? [] : champion
    ? archivedRounds
    : [...archivedRounds.filter((round) => round.roundName !== tournament.roundName), currentRound]
      .sort((a, b) => a.roundNo - b.roundNo);
  const activeRoundNo = roundViews.some((round) => round.roundNo === selectedRoundNo)
    ? selectedRoundNo : (roundViews.at(-1)?.roundNo ?? tournament?.roundNo ?? null);
  const viewedRound = roundViews.find((round) => round.roundNo === activeRoundNo) ?? currentRound;
  const viewingCurrentRound = Boolean(tournament && viewedRound?.roundNo === tournament.roundNo);
  const roundFixtures = viewedRound?.fixtures ?? fixtures;
  const query = matchSearch.trim().toLowerCase();
  const fixtureLeagues = [...new Set(roundFixtures.flatMap(fixture => [
    CLUB_BY_ID[fixture.homeId]?.competition,
    CLUB_BY_ID[fixture.awayId]?.competition
  ]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const activeFixtureLeague = fixtureLeague === "all" || fixtureLeagues.includes(fixtureLeague)
    ? fixtureLeague : "all";
  const visibleFixtures = roundFixtures.filter(fixture => {
    const home = CLUB_BY_ID[fixture.homeId];
    const away = CLUB_BY_ID[fixture.awayId];
    const matchesLeague = activeFixtureLeague === "all" || home?.competition === activeFixtureLeague || away?.competition === activeFixtureLeague;
    const matchesSearch = !query ||
      clubName(fixture.homeId).toLowerCase().includes(query) ||
      clubName(fixture.awayId).toLowerCase().includes(query) ||
      fixture.status.includes(query);
    return matchesLeague && matchesSearch;
  });
  const remaining = (tournament?.roundMatches ?? fixtures).filter((fixture) => fixture.status === "scheduled").length;
  return <div className="page-stack">
    <div className="page-heading">
      <div><div className="eyebrow">THE BRACKET IS UNFORGIVING</div><h1>Tournament <em>centre</em></h1><p>One match. One winner. Every club starts with a chance.</p></div>
      <div className="heading-actions">
        {tournament && <span className="world-chip">WORLD #{world.number} · CUP #{tournament.number}{tournament.format === "league" ? " · LEAGUE PHASE" : " · KNOCKOUT"}</span>}
        {tournament && <button className="button-outline" onClick={() => setRedrawOpen(true)}>Redraw cup ↺</button>}
        {(!tournament || champion) && <label className="draw-format-select"><span>CUP FORMAT</span><select value={drawFormat} onChange={event => setDrawFormat(normalizeCupFormat(event.target.value))}><option value="knockout">Knockout phase (current)</option><option value="league">League phase + Round of 512</option></select></label>}
        {(!tournament || champion) && <button className="button-primary" onClick={onStart}>{champion ? "Start next tournament" : "Draw tournament"} →</button>}
      </div>
    </div>
    {!tournament ? <EmptyState title="The first draw has not been made" text={fmt(TOTAL_CLUBS)+" clubs are waiting. Choose the cup format above, then make the draw. Knockout uses the 555-club preliminary round; league phase uses a qualifying round to cut the field to "+fmt(LEAGUE_PHASE_TEAMS)+" clubs, then one table for 12 matches before the top 512 enter the Round of 512."} /> :
      <>
        <div className="round-header panel"><div className="round-burst">R{tournament.roundNo}</div><div className="round-head-copy"><span className="eyebrow">TOURNAMENT #{tournament.number}</span><h2>{champion ? "The crown has been claimed" : tournament.roundName}</h2><p>{champion ? champion.name + " are the champions." : fmt(remaining)+" fixtures still to play in this round."}</p></div><div className="round-counter"><strong>{fmt(playedFixtures)}<i>/</i>{fmt(allFixtureCount)}</strong><span>MATCHES COMPLETE</span><div className="mini-progress"><span style={{width:(allFixtureCount?playedFixtures/allFixtureCount*100:0)+"%"}} /></div></div></div>
        {tournament.format === "league" && tournament.phase === "qualifying" && !champion && <div className="prelim-note"><span>✳</span><div><strong>LEAGUE PHASE QUALIFYING · {fmt(tournament.qualifyingTeamCount)} LOWEST-RANKED CLUBS</strong><p>The {fmt(tournament.qualifyingTeamCount)} lowest-Elo clubs play {fmt(tournament.roundMatches.length)} single-leg ties. The {fmt(tournament.roundMatches.length)} winners join the {fmt(tournament.directEntryCount)} highest-ranked clubs to make the {fmt(tournament.leagueTargetTeamCount)}-club league phase: 12 pots of {fmt(tournament.leagueTargetTeamCount / 12)} clubs.</p></div></div>}
        {tournament.format === "league" && tournament.phase === "league" && !champion && <div className="prelim-note"><span>✳</span><div><strong>LEAGUE PHASE · {fmt(tournament.leagueEntrants?.length ?? TOTAL_CLUBS)} CLUBS · 12 MATCHES EACH</strong><p>All clubs are ranked by current Elo into 12 pots (pot 1 strongest, pot 12 weakest). Each club plays 12 matches: 6 home and 6 away, with one opponent from each pot. Draws count. The top 512 clubs in the table advance to the Round of 512; the rest are eliminated.</p></div></div>}
        {tournament.roundName === "Preliminary Round" && !champion && <div className="prelim-note"><span>✳</span><div><strong>QUALIFYING ROUND 1 · BOTTOM-555 ELO ENTRY</strong><p>The 555 lowest clubs on the global Elo ladder enter: {fmt(tournament.preliminaryTeamCount)} clubs, {fmt(tournament.byes.length)} bye and {fmt(tournament.roundMatches.length)} open-draw ties. The {fmt(tournament.directEntryCount)} highest-Elo clubs skip this round and enter Qualifying Round 2.</p></div></div>}
        {tournament.roundName === "Qualifying Round 2" && !champion && <div className="prelim-note"><span>✳</span><div><strong>QUALIFYING ROUND 2 · OPEN {fmt(tournament.directEntryCount+Math.ceil(tournament.preliminaryTeamCount/2))}-TO-512 CUT</strong><p>The preliminary survivors join the {fmt(tournament.directEntryCount)} highest-Elo direct entrants. Every club—including Manchester City and Chelsea—is in the same open draw: {fmt(tournament.byes.length)} randomly selected byes and {fmt(tournament.roundMatches.length)} random knockout ties create the 512-club main draw.</p></div></div>}
        {champion && <div className="winner-panel"><div className="winner-star">♛</div><div><span className="eyebrow">WINNERS · TOURNAMENT #{tournament.number}</span><h2>{champion.name}</h2><p>The next tournament will begin with every team restored to its original base Elo only in a new world. In this world, the champions' history and ratings remain.</p></div></div>}
        {matchToDisplay && <LiveMatchPanel panelRef={matchPanelRef} world={world} autoPlay={autoPlay} setAutoPlay={setAutoPlay} matchSpeed={matchSpeed} setMatchSpeed={setMatchSpeed} onStep={onStep} onSimulate={onSimulate} completed={!live} onDismiss={onDismissReport} />}
        {tournament.format === "league" && tournament.phase !== "qualifying" && !champion && <LeaguePhaseTable tournament={tournament} records={world.matchHistory} onClub={onClub} />}
        <section className="panel fixture-panel">
          <SectionTitle eyebrow="ROUND-BY-ROUND DRAW" title={viewedRound?.roundName ?? "Match list"} aside={<span className="muted-counter">{fmt(roundFixtures.length)} ties · {fmt(roundFixtures.filter((fixture) => fixture.status === "played").length)} played</span>} />
          <div className="round-history-tabs" aria-label="Tournament rounds">
            {roundViews.map((round) => <button key={round.roundNo} className={round.roundNo === activeRoundNo ? "active" : ""} onClick={() => { setSelectedRoundNo(round.roundNo); setMatchLimit(48); }}>
              <span>ROUND {round.roundNo}</span><strong>{round.roundName}</strong><small>{fmt(round.fixtures.filter((fixture) => fixture.status === "played").length)} / {fmt(round.fixtures.length)} played</small>
            </button>)}
          </div>
          <div className="fixture-toolbar">
            <div className="search-box"><span>⌕</span><input value={matchSearch} onChange={(e)=>{setMatchSearch(e.target.value);setMatchLimit(48);}} placeholder="Find a club or filter by status…" /></div>
            <label className="fixture-league-select"><span>LEAGUE</span><select value={activeFixtureLeague} onChange={event=>{setFixtureLeague(event.target.value);setMatchLimit(48);}}><option value="all">All leagues</option>{fixtureLeagues.map(league=><option key={league} value={league}>{league}</option>)}</select></label>
            <span className="muted-counter fixture-filter-count">{fmt(visibleFixtures.length)} fixtures</span>
            {viewingCurrentRound && !champion && <div className="fixture-actions"><button className="button-outline" disabled={!scheduledFixture || !!live} onClick={()=>onPlay(scheduledFixture?.id)}>Play next fixture →</button><button className="button-primary" disabled={!scheduledFixture || !!live} onClick={onSimulateRound}>Simulate entire round ↗</button></div>}
            {!viewingCurrentRound && <span className="muted-counter">Completed round · results archived</span>}
          </div>
          {(viewedRound?.byes?.length ?? 0)>0 && <div className="bye-list"><span>ROUND BYES</span><p>{viewedRound.byes.slice(0,12).map(id=>clubName(id)).join(" · ")}{viewedRound.byes.length>12 ? " · +" + (viewedRound.byes.length-12) + " more" : ""}</p></div>}
          <div className="fixture-list">{visibleFixtures.slice(0,matchLimit).map((fixture,index)=><FixtureRow key={fixture.id} fixture={fixture} index={index} roundName={viewedRound?.roundName ?? tournament.roundName} onPlay={()=>onPlay(fixture.id)} onSimulate={()=>onSimulateFixture(fixture.id)} onStats={()=>onOpenMatch(fixture.recordId ?? fixture.id)} onClub={onClub} busy={!!live || !viewingCurrentRound || !!champion} />)}</div>
          {visibleFixtures.length>matchLimit && <button className="load-more" onClick={()=>setMatchLimit((n)=>Math.min(n+60,visibleFixtures.length))}>Show {Math.min(60,visibleFixtures.length-matchLimit)} more fixtures ({fmt(visibleFixtures.length-matchLimit)} remaining) ↓</button>}
          {visibleFixtures.length===0 && <EmptyState title="No fixtures found" text="Try a different club name." />}
        </section>
      </>}
    {redrawOpen && tournament && <div className="modal-backdrop redraw-backdrop" onClick={() => setRedrawOpen(false)}>
      <section className="redraw-modal" onClick={event => event.stopPropagation()}>
        <button className="modal-close" onClick={() => setRedrawOpen(false)} aria-label="Close redraw options">×</button>
        <span className="eyebrow">RE-DRAW CUP #{tournament.number}</span>
        <h2>Choose the new cup format</h2>
        <p>All matches, Elo changes and results from this cup will be removed. Earlier completed cups and the rest of this world stay. The new draw uses a new shuffle.</p>
        <div className="redraw-options">
          <button className="redraw-option" onClick={() => { setRedrawOpen(false); onRedraw("knockout"); }}><strong>Knockout phase</strong><small>Current preliminary round, Qualifying Round 2 and open knockout draw.</small></button>
          <button className="redraw-option" onClick={() => { setRedrawOpen(false); onRedraw("league"); }}><strong>League phase</strong><small>Qualifying round for the lowest-ranked clubs, then {fmt(LEAGUE_PHASE_TEAMS)} clubs in one table for 12 matches (6 home, 6 away), then the top 512 enter the Round of 512.</small></button>
        </div>
        <button className="text-link redraw-reset-only" onClick={() => { setRedrawOpen(false); onRedraw(null); }}>Reset tournament without drawing again</button>
      </section>
    </div>}
  </div>;
}
function LeaguePhaseTable({ tournament, records, onClub }) {
  const standings = useMemo(() => computeLeagueStandings(tournament, records), [tournament, records]);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(60);
  const query = matchText(search.trim());
  const filtered = standings.filter(row => {
    if (!query) return true;
    const club = CLUB_BY_ID[row.clubId];
    return matchText(clubName(row.clubId)).includes(query) ||
      matchText(countryName(club)).includes(query) ||
      matchText(club?.competition).includes(query) ||
      ("pot " + row.pot).includes(query);
  });
  const visibleRows = query ? filtered : filtered.slice(0, limit);
  const leagueComplete = tournament.phase !== "league";
  return <section className="panel league-phase-panel">
    <SectionTitle eyebrow="LEAGUE PHASE TABLE" title={"All " + fmt(standings.length) + " clubs"} aside={<span className="muted-counter">Top {fmt(LEAGUE_ADVANCING_TEAMS)} advance to the Round of 512</span>} />
    <p className="league-phase-tiebreak-note">Order: points, goal difference, goals scored, fewest goals conceded, head-to-head points, head-to-head goal difference, head-to-head goals scored, wins, then club name.</p>
    <div className="league-table-toolbar"><div className="search-box"><span>⌕</span><input value={search} onChange={event => { setSearch(event.target.value); setLimit(60); }} placeholder="Search club, country or pot…" /></div><span className="muted-counter">{fmt(filtered.length)} clubs</span></div>
    <div className="ranking-table-wrap league-phase-table-wrap"><table className="ranking-table league-phase-table"><thead><tr><th>POS</th><th>POT</th><th>CLUB</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>PTS</th><th>STATUS</th></tr></thead><tbody>
      {visibleRows.map(row => <tr key={row.clubId} className={row.position === LEAGUE_ADVANCING_TEAMS ? "qualification-cut-row" : ""} onClick={() => onClub(row.clubId)}>
        <td className="rank-cell"><strong>{row.position}</strong></td>
        <td><span className="pot-chip">POT {row.pot ?? "—"}</span></td>
        <td><div className="club-cell"><ClubMark club={CLUB_BY_ID[row.clubId]} size="sm" /><strong>{clubName(row.clubId)}</strong></div></td>
        <td>{row.played}</td><td>{row.won}</td><td>{row.drawn}</td><td>{row.lost}</td>
        <td>{row.goalsFor}</td><td>{row.goalsAgainst}</td><td>{row.goalDifference > 0 ? "+" + row.goalDifference : row.goalDifference}</td><td className="elo-cell">{row.points}</td>
        <td><span className={"league-status " + (row.qualified ? "qualified" : leagueComplete ? "eliminated" : "pending")}>{row.qualified ? (leagueComplete ? "Round of 512" : "Top 512") : (leagueComplete ? "Eliminated" : "Outside top 512")}</span></td>
      </tr>)}
      {!filtered.length && <tr><td colSpan="12" className="table-empty">No clubs matched that search.</td></tr>}
    </tbody></table></div>
    {!query && filtered.length > limit && <button className="load-more" onClick={() => setLimit(n => Math.min(n + 100, filtered.length))}>Show {Math.min(100, filtered.length - limit)} more clubs ↓</button>}
    <div className="table-footer"><span>{leagueComplete ? "League phase complete · top " + fmt(LEAGUE_ADVANCING_TEAMS) + " advanced to the Round of 512" : fmt(standings.filter(row => row.played > 0).length) + " clubs have played at least one match"}</span><span>12 matches each · 6 home · 6 away</span></div>
  </section>;
}
function LeaguePhasePage({ world, allCompleted, onClub }) {
  const current = world.currentTournament;
  const currentIsLeague = current?.format === "league";
  const currentHasTable = currentIsLeague && current.phase !== "qualifying";
  const cups = useMemo(() => {
    const list = [];
    if (currentHasTable) {
      const standings = current.championId && Array.isArray(current.leagueStandings)
        ? current.leagueStandings
        : computeLeagueStandings(current, world.matchHistory);
      list.push({
        key: world.id + "-" + current.id,
        label: "World " + world.number + " · Cup " + current.number,
        worldNo: world.number,
        tournamentNo: current.number,
        status: current.championId ? "Completed" : "Live",
        standings,
        championId: current.championId,
        completedAt: current.completedAt,
        live: !current.championId
      });
    }
    for (const item of allCompleted) {
      if (item.format !== "league" || !Array.isArray(item.leagueStandings)) continue;
      if (currentHasTable && item.worldId === world.id && Number(item.number) === Number(current.number)) continue;
      list.push({
        key: (item.worldId ?? item.worldNo) + "-" + item.id,
        label: "World " + (item.worldNo ?? "—") + " · Cup " + item.number,
        worldNo: item.worldNo,
        tournamentNo: item.number,
        status: "Completed",
        standings: item.leagueStandings,
        championId: item.championId,
        completedAt: item.completedAt,
        live: false
      });
    }
    return list.sort((a, b) => (b.worldNo - a.worldNo) || (b.tournamentNo - a.tournamentNo));
  }, [world.id, world.number, world.matchHistory, allCompleted, currentHasTable,
    current?.id, current?.number, current?.phase, current?.championId,
    current?.leagueStandings, current?.completedAt]);
  const [selectedKey, setSelectedKey] = useState(null);
  const [search, setSearch] = useState("");
  useEffect(() => {
    if (!cups.length) { setSelectedKey(null); return; }
    if (!cups.some(cup => cup.key === selectedKey)) setSelectedKey(cups[0].key);
  }, [cups, selectedKey]);
  const selectedCup = cups.find(cup => cup.key === selectedKey) ?? cups[0] ?? null;
  const query = matchText(search.trim());
  const rows = (selectedCup?.standings ?? []).filter(row => {
    if (!query) return true;
    const club = CLUB_BY_ID[row.clubId];
    return matchText(clubName(row.clubId)).includes(query) ||
      matchText(countryName(club)).includes(query) ||
      matchText(club?.competition).includes(query) ||
      ("pot " + row.pot).includes(query);
  });
  const defaultFormat = normalizeCupFormat(world.settings?.cupFormat);
  let statusMessage = "";
  if (current && !currentIsLeague) {
    statusMessage = "Current cup #" + current.number + " uses the knockout format. It has no league phase table.";
  } else if (current && currentIsLeague && current.phase === "qualifying") {
    statusMessage = "Current cup #" + current.number + " is in the league phase qualifying round. The 936-club table appears after qualifying.";
  } else if (!current) {
    statusMessage = defaultFormat === "league"
      ? "No active cup. The default cup format is league phase; start a cup to see its table here."
      : "No active cup. The default cup format is knockout, so the next cup has no league phase table unless you choose league phase.";
  }
  const champion = selectedCup?.championId ? CLUB_BY_ID[selectedCup.championId] : null;
  return <div className="page-stack league-phase-page">
    <div className="page-heading">
      <div><div className="eyebrow">ALL 936 CLUBS IN ONE TABLE</div><h1>League <em>phase</em></h1><p>Full league phase tables for the current cup and past cups. Click any club to open its profile and records.</p></div>
      <div className="rank-total"><strong>{selectedCup ? fmt(selectedCup.standings.length) : "0"}</strong><span>CLUBS IN TABLE</span></div>
    </div>
    {statusMessage && <div className="prelim-note league-phase-status-note"><span>✳</span><div><strong>FORMAT STATUS</strong><p>{statusMessage}</p></div></div>}
    {!cups.length ? <EmptyState title="No league phase table yet" text={statusMessage || "Start a league phase cup to build the 936-club table."} /> : <>
      <section className="panel league-phase-panel league-phase-full-panel">
        <div className="league-phase-cup-toolbar">
          <label className="league-phase-cup-select"><span>SELECT CUP</span><select value={selectedCup?.key ?? ""} onChange={event => { setSelectedKey(event.target.value); setSearch(""); }}>{cups.map(cup => <option key={cup.key} value={cup.key}>{cup.label} · {cup.status}</option>)}</select></label>
          <div className="search-box"><span>⌕</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search club, country or pot…" /></div>
          <span className="muted-counter">{fmt(rows.length)} of {fmt(selectedCup?.standings.length ?? 0)} clubs</span>
        </div>
        {selectedCup && <div className="league-phase-cup-meta">
          <span className={"league-status " + (selectedCup.live ? "pending" : "qualified")}>{selectedCup.live ? "LIVE TABLE" : "COMPLETED CUP"}</span>
          {champion && <span>Champions: <button className="text-link" onClick={() => onClub(champion.id)}>{champion.name}</button></span>}
          {selectedCup.completedAt && <span>Completed {dateFmt(selectedCup.completedAt)}</span>}
          <span>Top 512 advanced to the Round of 512</span>
        </div>}
        <p className="league-phase-tiebreak-note">Order: points, goal difference, goals scored, fewest goals conceded, head-to-head points, head-to-head goal difference, head-to-head goals scored, wins, then club name.</p>
        <div className="league-phase-full-table-wrap"><table className="ranking-table league-phase-table"><thead><tr><th>POS</th><th>POT</th><th>CLUB</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>PTS</th><th>STATUS</th></tr></thead><tbody>
          {rows.map(row => <tr key={row.clubId} className={row.position === LEAGUE_ADVANCING_TEAMS ? "qualification-cut-row" : ""} onClick={() => onClub(row.clubId)}>
            <td className="rank-cell"><strong>{row.position}</strong></td>
            <td><span className="pot-chip">POT {row.pot ?? "—"}</span></td>
            <td><div className="club-cell"><ClubMark club={CLUB_BY_ID[row.clubId]} size="sm" /><strong>{clubName(row.clubId)}</strong></div></td>
            <td>{row.played}</td><td>{row.won}</td><td>{row.drawn}</td><td>{row.lost}</td>
            <td>{row.goalsFor}</td><td>{row.goalsAgainst}</td><td>{row.goalDifference > 0 ? "+" + row.goalDifference : row.goalDifference}</td><td className="elo-cell">{row.points}</td>
            <td><span className={"league-status " + (row.qualified ? "qualified" : selectedCup?.live ? "pending" : "eliminated")}>{row.qualified ? (selectedCup?.live ? "Top 512" : "Round of 512") : selectedCup?.live ? "Outside top 512" : "Eliminated"}</span></td>
          </tr>)}
          {!rows.length && <tr><td colSpan="12" className="table-empty">No clubs matched that search.</td></tr>}
        </tbody></table></div>
      </section>
    </>}
  </div>;
}
function LeaguePhaseRecordsPage({ mode, allCompleted, onClub }) {
  const worst = mode === "worst";
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(100);
  const rows = useMemo(() => getLeaguePhaseTeamRecords(allCompleted, mode), [allCompleted, mode]);
  const query = matchText(search.trim());
  const filtered = rows.filter(row => {
    if (!query) return true;
    const club = CLUB_BY_ID[row.clubId];
    const season = "world " + (row.worldNo ?? "") + " cup " + (row.tournamentNo ?? "");
    return matchText(clubName(row.clubId)).includes(query) ||
      matchText(countryName(club)).includes(query) ||
      matchText(club?.competition).includes(query) ||
      season.includes(query) ||
      ("pot " + row.pot).includes(query);
  });
  const visibleRows = query ? filtered : filtered.slice(0, limit);
  const orderNote = worst
    ? "Order: fewest points, then lowest goal difference, then fewest goals scored, then most goals conceded. Each row is one club in one league phase season."
    : "Order: most points, then highest goal difference, then most goals scored, then fewest goals conceded. Each row is one club in one league phase season.";
  return <div className="page-stack league-phase-page league-phase-records-page">
    <div className="page-heading">
      <div>
        <div className="eyebrow">SINGLE-SEASON LEAGUE PHASE RECORDS</div>
        <h1>{worst ? "Worst" : "Best"} <em>league phase teams</em></h1>
        <p>{worst
          ? "The weakest single-season league phase records in history, from every completed league phase cup and world."
          : "The strongest single-season league phase records in history, from every completed league phase cup and world."}</p>
      </div>
      <div className="rank-total"><strong>{fmt(rows.length)}</strong><span>TEAM SEASONS</span></div>
    </div>
    {!rows.length
      ? <EmptyState title="No league phase history yet" text="Complete a league phase cup to record its best and worst single-season teams here." />
      : <section className="panel league-phase-panel league-phase-full-panel">
        <div className="league-phase-cup-toolbar">
          <div className="search-box"><span>⌕</span><input value={search} onChange={event => { setSearch(event.target.value); setLimit(100); }} placeholder="Search club, country, world, cup or pot…" /></div>
          <span className="muted-counter">{fmt(filtered.length)} of {fmt(rows.length)} team seasons</span>
        </div>
        <p className="league-phase-tiebreak-note">{orderNote}</p>
        <div className="league-phase-full-table-wrap"><table className="ranking-table league-phase-table league-records-table"><thead><tr><th>RANK</th><th>CLUB</th><th>SEASON</th><th>POT</th><th>POS</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>PTS</th></tr></thead><tbody>
          {visibleRows.map((row, index) => <tr key={row.key} onClick={() => onClub(row.clubId)}>
            <td className="rank-cell"><strong>{index + 1}</strong></td>
            <td><div className="club-cell"><ClubMark club={CLUB_BY_ID[row.clubId]} size="sm" /><strong>{clubName(row.clubId)}</strong>{row.cupChampion && <span className="league-status qualified">CHAMPIONS</span>}</div></td>
            <td><div className="league-record-season"><span>World {row.worldNo ?? "—"} · Cup {row.tournamentNo ?? "—"}</span>{row.completedAt && <small>{dateFmt(row.completedAt)}</small>}</div></td>
            <td><span className="pot-chip">POT {row.pot ?? "—"}</span></td>
            <td>{row.position ?? "—"}</td>
            <td>{row.played}</td><td>{row.won}</td><td>{row.drawn}</td><td>{row.lost}</td>
            <td>{row.goalsFor}</td><td>{row.goalsAgainst}</td>
            <td>{row.goalDifference > 0 ? "+" + row.goalDifference : row.goalDifference}</td>
            <td className="elo-cell">{row.points}</td>
          </tr>)}
          {!filtered.length && <tr><td colSpan="13" className="table-empty">No team seasons matched that search.</td></tr>}
        </tbody></table></div>
        {!query && filtered.length > limit && <button className="load-more" onClick={() => setLimit(value => Math.min(value + 100, filtered.length))}>Show {Math.min(100, filtered.length - limit)} more team seasons ↓</button>}
      </section>}
  </div>;
}
function FixtureRow({ fixture, index, roundName, onPlay, onSimulate, onStats, onClub, busy }) {
  const home=CLUB_BY_ID[fixture.homeId], away=CLUB_BY_ID[fixture.awayId];
  const played=fixture.status==="played", live=fixture.status==="live";
  return <div className={"fixture-row "+(played?"played":"")}>
    <span className="fixture-number">{String(index+1).padStart(3,"0")}</span>
    <button className="fixture-club home" onClick={()=>onClub(fixture.homeId)}><ClubMark club={home} size="sm"/><span>{home?.name}</span></button>
    <div className="fixture-result">{played?<><strong>{fixture.homeScore} – {fixture.awayScore}</strong>{fixture.winnerBy==="penalties" ? <small className="fixture-penalty-score">PEN {fixture.penaltyScore?.home ?? "—"}–{fixture.penaltyScore?.away ?? "—"}</small> : <small>{fixture.winnerBy==="draw" ? "DRAW" : "FULL-TIME"}</small>}</>:<><strong>{live?"LIVE":"VS"}</strong><small>{roundShort(roundName)}</small></>}</div>
    <button className="fixture-club away" onClick={()=>onClub(fixture.awayId)}><span>{away?.name}</span><ClubMark club={away} size="sm"/></button>
    {played?<button className="fixture-stats" onClick={onStats}>View stats ↗</button>:
      <div className="fixture-row-actions"><button className="fixture-play" onClick={onPlay} disabled={busy||live}>Watch ↗</button><button className="fixture-simulate" onClick={onSimulate} disabled={busy||live}>Simulate</button></div>}
  </div>;
}
function LiveMatchPanel({ panelRef, world, autoPlay, setAutoPlay, matchSpeed, setMatchSpeed, onStep, onSimulate, completed = false, onDismiss }) {
  const match = world.liveMatch ?? world.completedLiveMatch;
  if (!match) return null;
  const home = CLUB_BY_ID[match.homeId], away = CLUB_BY_ID[match.awayId];
  const possessionTotal = match.homeStats.possessionTicks + match.awayStats.possessionTicks || 1;
  const hp = Math.round(match.homeStats.possessionTicks / possessionTotal * 100);
  const ap = 100 - hp;
  const currentMinute = completed ? "FULL TIME" : match.minute > 90 ? "ET " + match.minute : match.minute;
  const statRows = [
    ["Possession", hp+"%", ap+"%", hp, ap],
    ["Shots", match.homeStats.shots, match.awayStats.shots],
    ["On target", match.homeStats.shotsOnTarget, match.awayStats.shotsOnTarget],
    ["Expected goals", match.homeStats.xg.toFixed(2), match.awayStats.xg.toFixed(2)],
    ["Passes", match.homeStats.passes, match.awayStats.passes],
    ["Accurate passes", match.homeStats.accuratePasses, match.awayStats.accuratePasses],
    ["Corners", match.homeStats.corners, match.awayStats.corners],
    ["Tackles", match.homeStats.tackles, match.awayStats.tackles],
    ["Fouls", match.homeStats.fouls, match.awayStats.fouls],
    ["Yellow cards", match.homeStats.yellowCards, match.awayStats.yellowCards],
    ["Red cards", match.homeStats.redCards, match.awayStats.redCards]
  ];
  return <section ref={panelRef} className={"live-centre " + (completed ? "completed" : "")}>
    <div className="live-scoreboard">
      <div className="live-head"><span className="live-label"><i /> {completed ? "FULL-TIME MATCH REPORT" : "LIVE MATCH CENTRE"}</span><span>{match.roundName.toUpperCase()} · WORLD #{world.number}</span></div>
      <div className="scoreboard-teams">
        <div className="scoreboard-team"><ClubMark club={home} size="xl" /><strong>{home.name}</strong><small>{fmt(world.teams[home.id].elo)} ELO</small></div>
        <div className="big-score"><div className="minute-tag">{currentMinute}</div><strong>{match.homeScore}<i>:</i>{match.awayScore}</strong><span>{completed ? (match.penaltyScore ? "DECIDED ON PENALTIES" : match.winnerId === null ? "DRAW" : "FULL TIME") : match.phase.replaceAll("-"," ").toUpperCase()}</span></div>
        <div className="scoreboard-team"><ClubMark club={away} size="xl" /><strong>{away.name}</strong><small>{fmt(world.teams[away.id].elo)} ELO</small></div>
      </div>
      <div className="live-controls">
        {completed
          ? <><span className="fulltime-note">Result saved · Elo {match.recordId && (world.matchHistory.find(record=>record.id===match.recordId)?.dynamicEloEnabled === false ? "unchanged" : "updated")}</span><button className="button-outline" onClick={onDismiss}>Dismiss match report ×</button></>
          : <>
              <button className={autoPlay?"button-live active":"button-live"} onClick={()=>setAutoPlay(!autoPlay)}>{autoPlay?"Ⅱ Pause live feed":"▶ Auto-play live"}</button>
              <button className="button-outline" onClick={onStep} disabled={autoPlay}>Advance 1 minute</button>
              <button className="button-outline" onClick={onSimulate}>Simulate rest ↗</button>
              <div className="live-speed" role="group" aria-label="Live match speed"><span>SPEED</span>{[0.5,1,2,4].map(speed=><button key={speed} className={matchSpeed===speed?"selected":""} onClick={()=>setMatchSpeed(speed)}>{speed}x</button>)}</div>
            </>}
      </div>
    </div>
    <div className="live-lower">
      <div className="panel match-stats"><SectionTitle eyebrow={completed ? "FINAL NUMBERS" : "MATCH NUMBERS"} title={completed ? "Full-time statistics" : "Live statistics"} />
        <div className="stat-team-head"><span>{home.name}</span><span>{away.name}</span></div>
        <div className="stat-list">{statRows.map(([label,h,a,hv,av])=><div className="stat-row" key={label}>
          <span>{h}</span><div className="stat-centre"><label>{label}</label>{label==="Possession"&&<div className="possession-bar"><i style={{width:hp+"%"}}/><i style={{width:ap+"%"}}/></div>}</div><span>{a}</span>
        </div>)}</div>
      </div>
      <div className="panel commentary-panel"><SectionTitle eyebrow={completed ? "THE COMPLETE REPORT" : "THE LIVE FEED"} title="Play-by-play" aside={<span className={completed ? "fulltime-label" : "live-small-dot"}>{completed ? "FULL TIME" : "LIVE"}</span>} />
        <div className="commentary-feed">{match.events.slice(-80).reverse().map((event,index)=><div className={"event-row event-"+event.kind} key={event.id ?? index}>
          <span className="event-minute">{event.minute}'</span><span className="event-marker">{event.kind==="goal"?"⚽":event.kind==="card"?"▰":event.kind==="penalty"?"●":event.kind==="kickoff"?"◉":"·"}</span><p>{event.text}</p>
        </div>)}</div>
      </div>
    </div>
  </section>;
}

function RankingsPage({ ranking, search, setSearch, onClub }) {
  return <div className="page-stack">
    <div className="page-heading"><div><div className="eyebrow">THE PERMANENT ORDER</div><h1>World <em>rankings</em></h1><p>Every team, every place, one continuously updated Elo table.</p></div><div className="rank-total"><strong>{fmt(TOTAL_CLUBS)}</strong><span>CLUBS RANKED</span></div></div>
    <div className="ranking-explainer"><div><span className="ranking-symbol">#</span><div><strong>One global ranking. No tiers or resets.</strong><p>The ranking is ordered by current world Elo. Every club receives a numerical rank from <b>#1</b> to <b>#{TOTAL_CLUBS}</b>. A new world restores the base Elo but archives this world's entire ranking history.</p></div></div><div className="ranking-formula"><span>EXPECTED RESULT</span><strong>1 ÷ (1 + 10<sup>ΔElo / 400</sup>)</strong><small>40-point match K-factor · neutral venue</small></div></div>
    <section className="panel ranking-panel"><div className="ranking-toolbar"><div><div className="eyebrow">LIVE ELO LADDER</div><h2>All clubs</h2></div><div className="search-box"><span>⌕</span><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search club, country or league…" /></div></div>
      <div className="ranking-table-wrap"><table className="ranking-table"><thead><tr><th>RANK</th><th>CLUB</th><th>COUNTRY / LEAGUE</th><th>CURRENT ELO</th><th>BASE ELO</th><th>WORLD MOVEMENT</th></tr></thead><tbody>
        {ranking.map(({club,state,rank})=>{
          const movement=state.startRank-rank;
          return <tr key={club.id} onClick={()=>onClub(club.id)}><td className="rank-cell"><strong>#{rank}</strong></td><td><div className="club-cell"><ClubMark club={club} size="sm"/><strong>{club.name}</strong>{(() => { const rm=getLastRoundMovement(state); return <span className={"rank-change "+(rm.movement>0?"up":rm.movement<0?"down":"neutral")} title={rm.label+(rm.places?" · "+rm.places+" places":"")}>{rm.symbol}{rm.places?" "+rm.places:""}</span>; })()}</div></td><td><span>{countryName(club)}</span><small className="table-sub">{club.competition}</small></td><td className="elo-cell">{fmt(state.elo)}</td><td className="base-cell">{fmt(state.baseElo)}</td><td>{movement===0?<span className="movement neutral">—</span>:<span className={"movement "+(movement>0?"up":"down")}>{movement>0?"↑":"↓"} {Math.abs(movement)} places</span>}</td></tr>;
        })}
        {!ranking.length&&<tr><td colSpan="6" className="table-empty">No clubs matched that search.</td></tr>}
      </tbody></table></div>
      <div className="table-footer"><span>Showing {fmt(ranking.length)} of {fmt(TOTAL_CLUBS)} clubs · ranks are numerical and global</span><span>Sorted by current Elo ↓</span></div>
    </section>
    <p className="quiet-note">Base Elo is the starting point for a new world. Current Elo changes after every tournament match and is never recalculated from a club's division or reputation.</p>
  </div>;
}

function LeaguesPage({ clubs, world, leagueRanking, onLeague }) {
  const [search,setSearch] = useState("");
  const [sort,setSort] = useState("coefficient");
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = leagueRanking.map(association => {
      const teams = clubs.filter(club => club.association === association.association);
      const topTeams = [...teams].sort((a,b) =>
        ((world.teams[b.id]?.elo ?? b.baseElo) - (world.teams[a.id]?.elo ?? a.baseElo))
      ).slice(0,3);
      return { ...association, teams, topTeams };
    }).filter(row => !q || row.association.toLowerCase().includes(q) ||
      row.teams.some(club => club.name.toLowerCase().includes(q)));
    if (sort === "alphabetical") return all.sort((a,b)=>a.association.localeCompare(b.association));
    if (sort === "clubs") return all.sort((a,b)=>(b.clubCount-a.clubCount)||a.association.localeCompare(b.association));
    return all.sort((a,b)=>(a.rank-b.rank));
  },[clubs,world,leagueRanking,search,sort]);
  const clubCount = clubs.length;
  const coveredAssociations = leagueRanking.filter(row=>row.clubCount>0).length;
  return <div className="page-stack leagues-directory-page">
    <div className="page-heading">
      <div><div className="eyebrow">EUROPEAN FOOTBALL DIRECTORY</div><h1>All <em>leagues</em></h1><p>Browse all 55 UEFA associations, explore their senior clubs, rankings and full match histories.</p></div>
      <div className="rank-total"><strong>{leagueRanking.length}</strong><span>ASSOCIATIONS</span></div>
    </div>
    <div className="leagues-directory-metrics">
      <Metric label="UEFA associations" value={fmt(leagueRanking.length)} detail="Complete 2026/27 membership"/>
      <Metric label="Clubs in the simulator" value={fmt(clubCount)} detail="Senior club field"/>
      <Metric label="Associations with clubs" value={fmt(coveredAssociations)} detail="Represented in the loaded field"/>
      <Metric label="Association without a league" value="Liechtenstein" detail="Clubs compete in the Swiss pyramid"/>
    </div>
    <section className="panel leagues-directory-panel">
      <div className="leagues-directory-toolbar">
        <div><div className="eyebrow">SELECT AN ASSOCIATION</div><h2>Explore leagues</h2></div>
        <div className="leagues-directory-controls">
          <div className="search-box"><span>⌕</span><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search leagues or clubs…"/></div>
          <select value={sort} onChange={event=>setSort(event.target.value)} aria-label="Sort leagues">
            <option value="coefficient">UEFA rank</option>
            <option value="alphabetical">A–Z</option>
            <option value="clubs">Most clubs</option>
          </select>
        </div>
      </div>
      <div className="leagues-directory-grid">
        {rows.map(row=><button key={row.association} className="league-directory-card" onClick={()=>onLeague(row.association)}>
          <div className="league-directory-card-head">
            <span className="league-directory-rank">#{row.rank}</span>
            <span className="league-directory-stars">{row.stars}</span>
            <span className="league-directory-arrow">↗</span>
          </div>
          <strong className="league-directory-name">{row.association}</strong>
          <div className="league-directory-meta"><span>{row.clubCount} {row.clubCount===1?"club":"clubs"}</span><b>{row.projectedCoefficient.toFixed(3)}</b></div>
          <div className="league-directory-teams">
            {row.topTeams.length ? row.topTeams.map(club=><span key={club.id}><ClubMark club={club} size="xs"/>{club.name}</span>)
              : <small>No senior clubs in the current simulator field</small>}
          </div>
        </button>)}
      </div>
      {!rows.length && <EmptyState title="No leagues found" text="Try another association or club name."/>}
      <div className="table-footer"><span>Showing {rows.length} of {leagueRanking.length} UEFA associations</span><span>Click a league to open its full profile ↗</span></div>
    </section>
  </div>;
}

function LeagueRankingsPage({ ranking, onLeague }) {
  const [search,setSearch] = useState("");
  const filtered = ranking.filter(row => row.association.toLowerCase().includes(search.trim().toLowerCase()));
  const top = ranking.slice(0,5);
  const completedCupCount = ranking[0]?.completedCupCount ?? 0;
  const madnessOnly = completedCupCount >= 5;
  return <div className="page-stack">
    <div className="page-heading"><div><div className="eyebrow">ASSOCIATION COEFFICIENTS</div><h1>League <em>rankings</em></h1><p>The official UEFA table seeds the first five completed cups; after Cup 5, league strength is determined entirely by Madness results.</p></div><div className="rank-total"><strong>{ranking.length}</strong><span>ASSOCIATIONS</span></div></div>
    <div className="coefficient-summary-grid">
      <Metric label={madnessOnly ? "Current Madness leader" : "Current starting-table leader"} value={top[0]?.association??"—"} detail={madnessOnly ? (top[0]?.projectedCoefficient??0).toFixed(3)+" Madness points" : (top[0]?.uefaStartingBaseline??top[0]?.baseCoefficient??0).toFixed(3)+" UEFA points"} accent="metric-leader"/>
      <Metric label="UEFA starting baseline" value={madnessOnly ? "RETIRED" : "26 Nov 2026"} detail={madnessOnly ? "No longer affects rankings" : "2026/27 five-year table"}/>
      <Metric label="Completed Madness cups" value={completedCupCount+"/5"} detail={madnessOnly ? "Madness-only coefficient active" : "UEFA baseline transitions out after Cup 5"}/>
    </div>
    <div className="ranking-explainer coefficient-explainer">
      <div><span className="ranking-symbol">★</span><div><strong>Stars follow coefficient rank</strong><p>Five stars for the top five associations, four for 6–10, three for 11–20, two for 21–35, and one for the rest. Stars are an in-app tier, not a UEFA award.</p></div></div>
      <div className="ranking-formula"><span>COEFFICIENT SYSTEM</span><strong>{madnessOnly ? "Madness only" : "UEFA base → Madness"}</strong><small>{madnessOnly ? "Five completed cups; UEFA baseline retired." : "UEFA baseline expires after five completed cups."}</small></div>
    </div>
    <section className="panel ranking-panel coefficient-panel">
      <div className="ranking-toolbar"><div><div className="eyebrow">ASSOCIATION ORDER</div><h2>All leagues</h2></div><div className="search-box"><span>⌕</span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search association…"/></div></div>
      <div className="ranking-table-wrap"><table className="ranking-table coefficient-table"><thead><tr><th>RANK</th><th>ASSOCIATION</th><th>STAR TIER</th><th>CLUBS</th><th>UEFA CONTRIBUTION</th><th>MADNESS · LATEST 5 CUPS</th><th>ACTIVE COEFFICIENT</th></tr></thead><tbody>
        {filtered.map(row=><tr key={row.association}>
          <td className="rank-cell"><strong>#{row.rank}</strong></td>
          <td><button className="association-link" onClick={() => onLeague(row.association)}>{row.association}<span>↗</span></button></td>
          <td><span className="coefficient-stars" title={row.starRating+" star tier"}>{row.stars}</span></td>
          <td className="base-cell">{fmt(row.clubCount)}</td>
          <td className="elo-cell" title={madnessOnly ? "Official UEFA baseline retired after five cups" : "Temporary starting coefficient"}>{row.baseCoefficient.toFixed(3)}</td>
          <td className="base-cell">{row.madnessCoefficient.toFixed(3)}</td>
          <td className="elo-cell coefficient-total">{row.projectedCoefficient.toFixed(3)}</td>
        </tr>)}
        {!filtered.length&&<tr><td colSpan="7" className="table-empty">No associations matched that search.</td></tr>}
      </tbody></table></div>
      <div className="table-footer"><span>Showing {filtered.length} of {ranking.length} associations</span><span>Sorted by combined coefficient ↓</span></div>
    </section>
    <section className="panel coefficient-method">
      <SectionTitle eyebrow="CALCULATION METHOD" title="How association coefficients work"/>
      <p><strong>Starting point:</strong> the published UEFA men's association five-year coefficient snapshot, last updated 26 November 2026. It seeds the table initially, but is retired once five complete Madness cups have been played.</p>
      <p><strong>Madness seasons:</strong> simulator match points are aggregated by association and divided by that association's number of clubs in the 982-club field. Every modeled senior club enters each Madness cup. The simulator uses single-leg scoring: 3 points for a win, 2 for a draw and 1 for a defeat; preliminary and qualifying-round points are halved. Penalty shoot-outs do not turn a drawn score into a coefficient win.</p>
      <p><strong>Progression and five-cup handover:</strong> clubs reaching the Round of 16, quarter-finals, semi-finals and final receive a 1.5-point bonus at each stage. Before five cups are complete, the temporary UEFA starting baseline is added to the accumulated Madness season coefficients. Once Cup 5 is complete, the UEFA contribution becomes zero and the ranking uses only the sum of the five most recent Madness season coefficients. Later cups roll that five-cup window forward. Season coefficients are truncated, not rounded, to three decimal places.</p>
      <p className="quiet-note">{madnessOnly ? "The UEFA starting baseline has been fully retired. The active ranking now consists only of the five most recent completed Madness cups." : "The active ranking temporarily combines the UEFA starting baseline with Madness results. The UEFA contribution is removed after Cup 5. This is an in-app game coefficient, not an official UEFA ranking."}</p>
    </section>
  </div>;
}

function LeagueProfilePage({ association, clubs, world, ranking, allRecords, leagueRanking, tab, setTab, onBack, onClub, onLeague, onOpenMatch }) {
  const [resultSearch,setResultSearch] = useState("");
  const teams = useMemo(() => clubs.filter(club => club.association === association), [clubs, association]);
  const rankingById = useMemo(() => new Map(ranking.map(row => [row.club.id,row])), [ranking]);
  const teamRows = teams.map(club => ({
    club,
    state:world.teams[club.id] ?? {elo:club.baseElo,stats:{matches:0,wins:0}},
    global:rankingById.get(club.id)
  }));
  const teamRankRows = [...teamRows].sort((a,b)=>
    (b.state.elo-a.state.elo) || a.club.name.localeCompare(b.club.name)
  );
  const associationRow = leagueRanking.find(row => row.association === association);
  const ids = new Set(teams.map(club => club.id));
  const allTeamResults = allRecords.filter(record => ids.has(record.homeId) || ids.has(record.awayId));
  const results = allTeamResults.filter(record => {
      const query = resultSearch.trim().toLowerCase();
      if (!query) return true;
      return [clubName(record.homeId),clubName(record.awayId),record.roundName,String(record.worldNo),String(record.tournamentNo)]
        .join(" ").toLowerCase().includes(query);
    })
    .sort((a,b)=>new Date(b.playedAt)-new Date(a.playedAt));
  const isLiechtenstein = association === "Liechtenstein";
  const tabs = [
    ["teams","Teams"],
    ["team-rankings","Team rankings"],
    ["league-ranking","League ranking"],
    ["results","All results"]
  ];
  return <div className="page-stack league-profile-page">
    <div className="page-heading">
      <div>
        <div className="eyebrow">{isLiechtenstein ? "55TH UEFA ASSOCIATION · SWISS LEAGUE SYSTEM" : "UEFA ASSOCIATION · LEAGUE PROFILE"}</div>
        <h1>{association} <em>football</em></h1>
        <p>{isLiechtenstein
          ? "Seven senior clubs. No domestic league: first teams compete in the Swiss pyramid, and the Liechtenstein Cup winner represents the association in Europe."
          : "Every modeled senior club, current Elo standing, association coefficient and match result in one league hub."}</p>
      </div>
      <div className="heading-actions">
        <span className="world-chip">{teams.length} modeled teams</span>
        <button className="button-outline" onClick={onBack}>← All league rankings</button>
      </div>
    </div>
    <div className="league-overview-metrics">
      <Metric label="UEFA coefficient rank" value={associationRow ? "#"+associationRow.rank : "—"} detail="Among 55 associations"/>
      <Metric label="UEFA starting baseline" value={associationRow?.uefaStartingBaseline.toFixed(3) ?? "—"} detail={associationRow?.coefficientMode==="madness-only" ? "Historical reference · retired after Cup 5" : "Temporary 2026/27 starting point"}/>
      <Metric label="Madness overlay" value={associationRow?.madnessCoefficient.toFixed(3) ?? "—"} detail="Five most recent simulator cups"/>
      <Metric label="All-time team results" value={fmt(allTeamResults.length)} detail="Across current and archived worlds"/>
    </div>
    <nav className="league-page-tabs" aria-label={association+" page sections"}>
      {tabs.map(([id,label])=><button key={id} className={tab===id?"active":""} onClick={()=>setTab(id)}>{label}</button>)}
    </nav>
    {tab === "teams" && <section className="panel league-section-panel">
      <SectionTitle eyebrow="ALL REGISTERED FIRST TEAMS" title={isLiechtenstein?"Seven Liechtenstein senior clubs":"Clubs in the simulator field"} aside={<span className="muted-counter">{teams.length} teams</span>}/>
      {isLiechtenstein && <div className="league-context-note"><strong>No Liechtenstein domestic league exists.</strong><span>These are the seven LFV senior member clubs and their actual Swiss competition levels for 2026/27. Reserve, youth and women's teams are intentionally not listed.</span></div>}
      <div className="league-team-grid">
        {teamRows.sort((a,b)=>a.club.name.localeCompare(b.club.name)).map(({club,state,global})=><button className="league-team-card" key={club.id} onClick={()=>onClub(club.id)}>
          <ClubMark club={club} size="lg"/>
          <span className="league-team-main"><strong>{club.name}</strong><small>{club.competition} · Tier {club.tier}</small><small>{club.ratingConfidence==="individual"?"Verified individual Elo":club.ratingConfidence==="competition-tier-estimate"?"Competition-tier estimate":"Division-average estimate"}</small></span>
          <span className="league-team-rating"><strong>{fmt(state.elo)}</strong><small>ELO</small><small>WORLD #{global?.rank??"—"}</small></span>
        </button>)}
      </div>
      {!teams.length && <EmptyState title="No clubs in this association" text="This association is included in the UEFA coefficient table but has no clubs in the current simulator field."/>}
    </section>}
    {tab === "team-rankings" && <section className="panel league-section-panel">
      <SectionTitle eyebrow="CURRENT WORLD ELO" title={association+" team rankings"} aside={<span className="muted-counter">Sorted by current Elo</span>}/>
      <div className="league-ranking-table-wrap"><table className="ranking-table league-team-ranking-table"><thead><tr><th>LEAGUE RANK</th><th>CLUB</th><th>COMPETITION</th><th>WORLD RANK</th><th>CURRENT ELO</th><th>START ELO</th><th>RATING SOURCE</th></tr></thead><tbody>
        {teamRankRows.map(({club,state,global},index)=><tr key={club.id}>
          <td className="rank-cell"><strong>#{index+1}</strong></td>
          <td><button className="association-link" onClick={()=>onClub(club.id)}>{club.name}<span>↗</span></button></td>
          <td className="base-cell">{club.competition}</td>
          <td className="base-cell">#{global?.rank??"—"}</td>
          <td className="elo-cell">{fmt(state.elo)}</td>
          <td className="base-cell">{fmt(state.baseElo??club.baseElo)}</td>
          <td className="base-cell">{club.ratingConfidence==="individual"?"ClubElo":"Tier estimate"}</td>
        </tr>)}
      </tbody></table></div>
      {!teams.length && <EmptyState title="No team rankings available" text="This association has no clubs in the simulator field."/>}
    </section>}
    {tab === "league-ranking" && <section className="panel league-section-panel">
      <SectionTitle eyebrow="UEFA FIVE-YEAR COEFFICIENT" title={association+" association ranking"} aside={<span className="muted-counter">2026/27 table</span>}/>
      {associationRow ? <div className="league-coefficient-highlight">
        <div className="league-coefficient-rank"><span>UEFA POSITION</span><strong>#{associationRow.rank}</strong><small>{associationRow.stars}</small></div>
        <div className="league-coefficient-values">
          <div><span>UEFA starting baseline (historical)</span><strong>{associationRow.uefaStartingBaseline.toFixed(3)}</strong></div>
          <div><span>Madness · latest five completed cups</span><strong>{associationRow.madnessCoefficient.toFixed(3)}</strong></div>
          <div><span>{associationRow.coefficientMode==="madness-only"?"Madness-only active coefficient":"Temporary combined coefficient"}</span><strong>{associationRow.projectedCoefficient.toFixed(3)}</strong></div>
        </div>
      </div> : <EmptyState title="No coefficient row found" text="This association is not included in the current coefficient data."/>}
      <p className="quiet-note">{associationRow?.coefficientMode==="madness-only" ? "Five completed Madness cups have been recorded, so the official UEFA starting baseline no longer contributes. The ranking now depends entirely on the latest five cups." : "The official UEFA baseline is a temporary starting point and is removed after the fifth completed Madness cup."}</p>
      {isLiechtenstein && <p className="quiet-note">FC Vaduz is Liechtenstein's current European representative, but the association's UEFA entry is determined by the Liechtenstein Cup, not by a domestic league position. The other six senior clubs remain in the senior-club field.</p>}
      <SectionTitle eyebrow="ALL ASSOCIATIONS" title="Full coefficient ladder"/>
      <div className="league-mini-ranking">{leagueRanking.map(row=><button key={row.association} className={row.association===association?"selected":""} onClick={()=>onLeague(row.association)}>
        <span>#{row.rank}</span><strong>{row.association}</strong><small>{row.stars}</small><b>{row.projectedCoefficient.toFixed(3)}</b>
      </button>)}</div>
    </section>}
    {tab === "results" && <section className="panel league-section-panel">
      <div className="ranking-toolbar"><div><div className="eyebrow">EVERY MATCH FEATURING A {association.toUpperCase()} CLUB</div><h2>All team results</h2></div>
        <div className="search-box"><span>⌕</span><input value={resultSearch} onChange={event=>setResultSearch(event.target.value)} placeholder="Search club, opponent, world or round…"/></div>
      </div>
      {results.length ? <div className="league-results-list">{results.map(record=><div className="league-result-row" key={(record.worldId??record.worldNo)+"-"+record.id}>
        <div className="league-result-meta"><strong>WORLD {record.worldNo??"—"} · CUP {record.tournamentNo??"—"}</strong><small>{record.roundName} · {dateFmt(record.playedAt)}</small></div>
        <MatchScore record={record} compact onClub={onClub}/>
        <button className="archive-details" onClick={()=>onOpenMatch(record.id)}>Full stats ↗</button>
      </div>)}</div> : <EmptyState title="No results yet" text="Completed matches involving these teams will appear here. Results from every world are included."/>}
      {results.length>0 && <div className="table-footer"><span>{results.length} matching results</span><span>Current and archived worlds</span></div>}
    </section>}
  </div>;
}

function BiggestWinsPage({ records, onClub, onOpenMatch }) {
  const [query,setQuery] = useState("");
  const [limit,setLimit] = useState(50);
  const sorted = useMemo(() => records.filter(record => record.homeScore !== record.awayScore).sort((a,b) =>
    (Math.abs(b.homeScore-b.awayScore)-Math.abs(a.homeScore-a.awayScore)) ||
    ((b.homeScore+b.awayScore)-(a.homeScore+a.awayScore)) ||
    (new Date(b.playedAt)-new Date(a.playedAt))
  ),[records]);
  const filtered = sorted.filter(record => {
    const q=query.trim().toLowerCase();
    return !q || [clubName(record.homeId),clubName(record.awayId),record.roundName,String(record.worldNo??""),String(record.tournamentNo??"")].join(" ").toLowerCase().includes(q);
  });
  const largest=filtered[0];
  const largestAway=filtered.find(record=>record.awayScore>record.homeScore);
  const largestHome=filtered.find(record=>record.homeScore>record.awayScore);
  return <div className="page-stack">
    <div className="page-heading"><div><div className="eyebrow">HISTORIC SCORELINES</div><h1>Biggest <em>wins</em></h1><p>Every completed match ranked by winning margin, including heavy away victories.</p></div><div className="rank-total"><strong>{fmt(filtered.length)}</strong><span>RESULTS MATCHED</span></div></div>
    <div className="biggest-wins-summary">
      <Metric label="Largest margin" value={largest?Math.abs(largest.homeScore-largest.awayScore)+" goals":"—"} detail={largest?clubName(largest.winnerId)+" · "+largest.homeScore+"–"+largest.awayScore:"No matches yet"} accent="metric-leader"/>
      <Metric label="Largest home win" value={largestHome?Math.abs(largestHome.homeScore-largestHome.awayScore)+" goals":"—"} detail={largestHome?clubName(largestHome.homeId)+" at home":"No home wins yet"}/>
      <Metric label="Largest away win" value={largestAway?Math.abs(largestAway.homeScore-largestAway.awayScore)+" goals":"—"} detail={largestAway?clubName(largestAway.awayId)+" away":"No away wins yet"}/>
    </div>
    <section className="panel biggest-wins-panel">
      <div className="ranking-toolbar"><div><div className="eyebrow">ALL-WORLD MATCH ARCHIVE</div><h2>Largest winning margins</h2></div><div className="search-box"><span>⌕</span><input value={query} onChange={e=>{setQuery(e.target.value);setLimit(50);}} placeholder="Search clubs, round, world or cup…"/></div></div>
      {filtered.length?<div className="biggest-wins-list">{filtered.slice(0,limit).map((record,index)=>{
        const margin=Math.abs(record.homeScore-record.awayScore);
        const total=record.homeScore+record.awayScore;
        return <article className="biggest-win-row" key={(record.worldId??record.worldNo)+"-"+record.id}>
          <span className={"biggest-win-rank "+(index<3?"top-three":"")}>{String(index+1).padStart(2,"0")}</span>
          <div className="biggest-win-main"><span className="eyebrow">WORLD {record.worldNo??"—"} · CUP {record.tournamentNo??"—"} · {record.roundName}</span><MatchScore record={record} compact onClub={onClub}/><small>{dateFmt(record.playedAt)} · {total} total goals</small></div>
          <div className="biggest-win-margin"><strong>+{margin}</strong><span>GOAL MARGIN</span></div>
          <button className="archive-details" onClick={()=>onOpenMatch(record.id)}>Full stats ↗</button>
        </article>;
      })}</div>:<EmptyState title="No matches found" text="Complete matches in a tournament to build the biggest-wins table."/>}
      {filtered.length>limit&&<button className="load-more" onClick={()=>setLimit(n=>Math.min(n+50,filtered.length))}>Show {Math.min(50,filtered.length-limit)} more wins ↓</button>}
    </section>
  </div>;
}

function SettingsPage({ world, onDynamicElo, onCupFormat }) {
  const enabled = world.settings?.dynamicElo !== false;
  const leagueDefault = normalizeCupFormat(world.settings?.cupFormat) === "league";
  return <div className="page-stack">
    <div className="page-heading"><div><div className="eyebrow">SIMULATOR PREFERENCES</div><h1>Game <em>settings</em></h1><p>Choose how club strength evolves and the default format for cup draws.</p></div></div>
    <section className="panel settings-panel">
      <SectionTitle eyebrow="RATING SYSTEM" title="Dynamic Elo"/>
      <div className="settings-row">
        <div className="settings-copy"><strong>Update club Elo after every match</strong><p>When enabled, tournament results move each club's rating and change future global rankings. When disabled, match scores, statistics, knockout progression and winners still work normally, but club Elo stays at its current value.</p><small>This choice is saved with this world and included in backups.</small></div>
        <label className="settings-toggle"><input type="checkbox" checked={enabled} onChange={event=>onDynamicElo(event.target.checked)}/><span>{enabled?"ON":"OFF"}</span></label>
      </div>
      <div className="settings-status"><span className={enabled?"settings-status-dot on":"settings-status-dot"}></span>{enabled?"Dynamic Elo is active for new completed matches.":"Dynamic Elo is disabled. Existing ratings are preserved."}</div>
    </section>
    <section className="panel settings-panel">
      <SectionTitle eyebrow="CUP FORMAT" title="Default draw format"/>
      <div className="settings-row">
        <div className="settings-copy"><strong>Use league phase as the default format</strong><p>When ON, each new cup starts with a qualifying round for the lowest-ranked clubs to cut the field to {fmt(LEAGUE_PHASE_TEAMS)}. Those clubs enter one league table in 12 Elo pots of {fmt(LEAGUE_PHASE_TEAMS / 12)}: 12 matches each, 6 home and 6 away, with one opponent from each pot. The top 512 then advance to the Round of 512. When OFF, the current knockout preliminary and qualifying format is used.</p><small>You can still choose a format for any draw or redraw. This choice is saved with this world and included in backups.</small></div>
        <label className="settings-toggle"><input type="checkbox" checked={leagueDefault} onChange={event=>onCupFormat(event.target.checked?"league":"knockout")}/><span>{leagueDefault?"LEAGUE":"KNOCKOUT"}</span></label>
      </div>
      <div className="settings-status"><span className={leagueDefault?"settings-status-dot on":"settings-status-dot"}></span>{leagueDefault?"New cups will draw a league phase by default.":"New cups will use the knockout format by default."}</div>
    </section>
  </div>;
}

function ClubDirectory({ clubs, search, setSearch, bestRuns, onClub }) {
  const [sortBy, setSortBy] = useState("league");
  const groups = useMemo(() => [...clubs].sort(sortBy === "az"
    ? (a, b) => a.name.localeCompare(b.name) || a.association.localeCompare(b.association)
    : (a, b) => a.competition.localeCompare(b.competition) || a.association.localeCompare(b.association) ||
      a.tier - b.tier || a.name.localeCompare(b.name)
  ), [clubs, sortBy]);
  return <div className="page-stack">
    <div className="page-heading"><div><div className="eyebrow">THE CLUB ENCYCLOPEDIA</div><h1>Club <em>directory</em></h1><p>Explore all {fmt(clubs.length)} clubs across the {new Set(clubs.map(club=>club.association)).size} represented associations in the Madness field.</p></div><div className="rank-total"><strong>{fmt(clubs.length)}</strong><span>RESULTS</span></div></div>
    <div className="directory-toolbar">
      <div className="search-box"><span>⌕</span><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search every club, country or competition…" /></div>
      <label className="directory-sort-control"><span>SORT CLUBS</span><select value={sortBy} onChange={event=>setSortBy(event.target.value)}><option value="league">By league</option><option value="az">A–Z</option></select></label>
    </div>
    <div className="directory-grid">{groups.map((club)=> {
      const bestRun = bestRuns?.[club.id];
      return <button className="directory-card" key={club.id} onClick={()=>onClub(club.id)}>
        <ClubMark club={club} size="lg"/><span className="directory-main"><strong>{club.name}</strong><small>{countryName(club)} · {club.competition}</small><small className="directory-best-run">FURTHEST RUN · {bestRunLabel(bestRun)}</small></span>
        <span className="tier-tag">T{club.tier}</span><span className="directory-arrow">↗</span>
      </button>;
    })}</div>
    {!groups.length&&<EmptyState title="No clubs found" text="Try a different search."/>}
  </div>;
}

function NewsPage({ stories, onClub, onOpenMatch }) {
  const [filter, setFilter] = useState("all");
  const filters = [
    ["all", "All news"],
    ["upsets", "Giant-killings"],
    ["big-wins", "Big results"],
    ["results", "Match reports"],
    ["tournaments", "Tournament desk"]
  ];
  const visible = filter === "all" ? stories : stories.filter(story => story.category === filter);
  return <div className="page-stack madness-news-page">
    <div className="page-heading">
      <div><div className="eyebrow">THE STORY OF YOUR SIMULATED FOOTBALL WORLD</div><h1>Madness <em>news</em></h1><p>Every headline is generated from your actual tournament draws, results, upsets and champions. No unrelated real-world news.</p></div>
      <div className="rank-total"><strong>{fmt(stories.length)}</strong><span>IN-GAME STORIES</span></div>
    </div>
    <section className="panel news-feed-panel">
      <div className="news-feed-heading">
        <div><span className="eyebrow">THE MADNESS PRESS</span><h2>Latest from the tournament</h2></div>
        <span className="news-live-indicator"><i /> SIMULATOR FEED</span>
      </div>
      <div className="news-filters" role="group" aria-label="Filter news stories">
        {filters.map(([id, label]) => <button key={id} className={filter === id ? "active" : ""} onClick={() => setFilter(id)}>{label}<small>{id === "all" ? stories.length : stories.filter(story => story.category === id).length}</small></button>)}
      </div>
      {visible.length ? <div className="news-story-list">
        {visible.map((story, index) => <article className={"news-story " + (index === 0 ? "featured" : "")} key={story.id}>
          <div className="news-story-copy">
            <div className="news-story-meta"><span className={"news-category " + story.category}>{story.label}</span><time>{dateFmt(story.date)}</time></div>
            <h2>{story.headline}</h2>
            <p>{story.summary}</p>
            <div className="news-story-actions">
              {story.winnerId && <button className="text-link" onClick={() => onClub(story.winnerId)}>View club ↗</button>}
              {story.recordId && <button className="text-link" onClick={() => onOpenMatch(story.recordId)}>Read match report ↗</button>}
            </div>
          </div>
          <div className="news-story-index"><span>{String(index + 1).padStart(2, "0")}</span><small>{story.category === "upsets" ? "UPSET WATCH" : story.category === "big-wins" ? "BIG RESULT" : story.category === "tournaments" ? "CUP NEWS" : "MATCHDAY"}</small></div>
        </article>)}
      </div> : <EmptyState title="No stories in this section yet" text="As your tournament produces results, this feed will publish match reports, giant-killings, big wins and trophy news automatically." />}
    </section>
  </div>;
}

function UpsetsPage({ upsets, onClub, onOpenMatch }) {
  const [includeMinor, setIncludeMinor] = useState(false);
  const visibleUpsets = filterUpsetsByWinChance(upsets, includeMinor);
  const leading = visibleUpsets[0];
  const averageOdds = visibleUpsets.length
    ? visibleUpsets.reduce((sum, record) => sum + winnerWinChance(record), 0) / visibleUpsets.length
    : null;
  return <div className="page-stack">
    <div className="page-heading">
      <div>
        <div className="eyebrow">THE UNLIKELIEST RESULTS</div>
        <h1>The <em>upsets</em></h1>
        <p>Major giant-killings only: the winning underdog had a 33.3% pre-match chance or less. Turn on minor upsets to widen the list.</p>
      </div>
      <div className="rank-total"><strong>{fmt(visibleUpsets.length)}</strong><span>{includeMinor ? "UNDERDOG WINS" : "MAJOR UPSETS"}</span></div>
    </div>
    <section className="upset-summary-grid">
      <Metric label="Craziest winner" value={leading ? winnerWinChance(leading).toFixed(1) + "%" : "—"} detail={leading ? clubName(leading.winnerId) + " pre-match win chance" : "No upsets recorded yet"} accent="metric-leader" />
      <Metric label="Average winner odds" value={averageOdds === null ? "—" : averageOdds.toFixed(1) + "%"} detail="Across all recorded upsets" />
      <Metric label="Worlds represented" value={fmt(new Set(visibleUpsets.map(record => record.worldNo)).size)} detail="Archived and current worlds" />
    </section>
    <section className="panel upset-list-panel">
      <div className="upset-toolbar">
        <div><SectionTitle eyebrow="RANKED BY SURPRISE" title={includeMinor ? "Major and minor upsets" : "Major upsets only"} aside={<span className="muted-counter">Lowest winner probability first</span>} />
          <p className="upset-threshold-note">{includeMinor ? "Showing all underdog wins below 50% pre-match win chance." : "Showing only wins with 33.3% pre-match win chance or lower."}</p></div>
        <label className="upset-minor-toggle"><input type="checkbox" checked={includeMinor} onChange={event=>setIncludeMinor(event.target.checked)}/><span className="upset-toggle-track"/><span className="upset-toggle-copy"><strong>Include minor upsets</strong><small>Include underdogs with 33.4–49.9% odds</small></span></label>
      </div>
      {visibleUpsets.length ? <div className="upset-list">
        {visibleUpsets.map((record, index) => {
          const winnerOdds = winnerWinChance(record);
          const winner = record.winnerId;
          return <article className="upset-row" key={(record.worldId ?? record.worldNo ?? "world") + "-" + record.id}>
            <div className={"upset-rank " + (index < 3 ? "top-three" : "")}>{String(index + 1).padStart(2, "0")}</div>
            <div className="upset-severity"><strong>{winnerOdds.toFixed(1)}%</strong><span>WIN CHANCE</span><small>{(100 - winnerOdds).toFixed(1)}% upset</small></div>
            <div className="upset-main">
              <div className="upset-winner-line"><span className="eyebrow">UNDERDOG WINNER</span><button onClick={() => onClub(winner)}>{clubName(winner)} <span>↗</span></button></div>
              <MatchScore record={record} compact onClub={onClub} />
              <div className="upset-meta"><span>WORLD {record.worldNo ?? "—"} · CUP {record.tournamentNo ?? "—"}</span><span>{record.roundName}</span><span>{dateFmt(record.playedAt)}</span></div>
            </div>
            <button className="upset-details" onClick={() => onOpenMatch(record.id)}>Full stats ↗</button>
          </article>;
        })}
      </div> : <EmptyState title={includeMinor ? "No underdog wins yet" : "No major upsets yet"} text={includeMinor ? "No saved match has been won by a team with a pre-match chance below 50%." : "No saved match has been won by a team with a pre-match chance of 33.3% or less. Enable minor upsets to include closer underdog victories."} />}
    </section>
  </div>;
}

function HistoryPage({ world, allRecords, highlights, clubRecords, onClub, onOpenMatch, showAll, setShowAll }) {
  const recent = useMemo(() => [...allRecords]
    .sort((a, b) => String(b.playedAt ?? "").localeCompare(String(a.playedAt ?? "")))
    .slice(0, showAll ? allRecords.length : 30), [allRecords, showAll]);
  const currentWorldCount = world.matchHistory.length;
  return <div className="page-stack">
    <div className="page-heading"><div><div className="eyebrow">NOTHING EVER DISAPPEARS</div><h1>History & <em>records</em></h1><p>Match records, club milestones and statistical history preserved across worlds. Tournament honours have their own page.</p></div><div className="rank-total"><strong>{fmt(allRecords.length)}</strong><span>HISTORICAL MATCHES</span></div></div>
    <section className="record-grid expanded-record-grid">
      <RecordCard title="BIGGEST UPSET" subtitle="Most unlikely winner" record={highlights.biggestUpset} type="upset" onClub={onClub}/>
      <RecordCard title="BIGGEST WIN" subtitle="Largest goal difference" record={highlights.biggestWin} type="win" onClub={onClub}/>
      <RecordCard title="BIGGEST HOME WIN" subtitle="Largest home winning margin" record={highlights.biggestHomeWin} type="homeWin" onClub={onClub}/>
      <RecordCard title="BIGGEST AWAY WIN" subtitle="Largest away winning margin" record={highlights.biggestAwayWin} type="awayWin" onClub={onClub}/>
      <RecordCard title="MOST GOALS" subtitle="Highest-scoring match" record={highlights.mostGoals} type="goals" onClub={onClub}/>
      <RecordCard title="MOST GOALS BY ONE CLUB" subtitle="Most goals by a single side" record={highlights.mostTeamGoals} type="teamGoals" onClub={onClub}/>
      <RecordCard title="MOST SHOTS" subtitle="Combined attempts" record={highlights.mostShots} type="shots" onClub={onClub}/>
      <RecordCard title="HIGHEST COMBINED xG" subtitle="Expected goals in one match" record={highlights.highestXg} type="xg" onClub={onClub}/>
      <RecordCard title="MOST CARDS" subtitle="Yellow and red cards" record={highlights.mostCards} type="cards" onClub={onClub}/>
      <RecordCard title="MOST CORNERS" subtitle="Combined corners" record={highlights.mostCorners} type="corners" onClub={onClub}/>
      <RecordCard title="SHOOT-OUT RECORD" subtitle="Highest combined penalty score" record={highlights.mostPenalties} type="penalties" onClub={onClub}/>
    </section>
    <section className="panel all-time-club-records">
      <SectionTitle eyebrow="CLUB MILESTONES · ALL WORLDS" title="All-time club leaderboards" aside={<span className="muted-counter">Across current and archived worlds</span>}/>
      <div className="club-record-grid">
        <AllTimeClubLeaderboard title="Most tournament titles" rows={clubRecords.mostTitles} value={item=>fmt(item.titles)+" titles"} onClub={onClub}/>
        <AllTimeClubLeaderboard title="Most match wins" rows={clubRecords.mostWins} value={item=>fmt(item.wins)+" wins"} onClub={onClub}/>
        <AllTimeClubLeaderboard title="Most goals scored" rows={clubRecords.mostGoals} value={item=>fmt(item.goalsFor)+" goals"} onClub={onClub}/>
        <AllTimeClubLeaderboard title="Best win rate (10+ matches)" rows={clubRecords.bestWinRate} value={item=>item.winRate.toFixed(1)+"%"} onClub={onClub}/>
        <AllTimeClubLeaderboard title="Most appearances" rows={clubRecords.mostMatches} value={item=>fmt(item.matches)+" matches"} onClub={onClub}/>
        <AllTimeClubLeaderboard title="Most clean sheets" rows={clubRecords.mostCleanSheets} value={item=>fmt(item.cleanSheets)+" clean sheets"} onClub={onClub}/>
      </div>
    </section>
    <section className="panel archive-panel"><SectionTitle eyebrow="THE COMPLETE RECORD" title="Match archive" aside={<span className="muted-counter">{fmt(allRecords.length)} matches · {fmt(currentWorldCount)} in current world</span>}/>
      {recent.length?<div className="archive-list">{recent.map((record)=><div className="archive-row" key={(record.worldId??record.worldNo)+"-"+record.id}><span className="archive-world">W{record.worldNo}<small>CUP {record.tournamentNo}</small></span><MatchScore record={record} compact onClub={onClub}/><span className="archive-round">{record.roundName}</span><span className="archive-upset">{record.upsetProbability>=50?<b>{winnerWinChance(record)}% WIN ODDS</b>:""}</span><span className="archive-date">{dateFmt(record.playedAt)}</span><button className="archive-details" onClick={()=>onOpenMatch(record.id)}>Stats ↗</button></div>)}</div>
      :<EmptyState title="No historical matches yet" text="Every completed match will appear here."/>}
      {allRecords.length>30&&<button className="load-more" onClick={()=>setShowAll(!showAll)}>{showAll?"Show less ↑":"Load full archive ↓"}</button>}
    </section>
  </div>;
}
function TournamentHonoursPage({ tournaments, records, onClub, onOpenMatch }) {
  const [limit, setLimit] = useState(30);
  const uniqueChampions = new Set(tournaments.map(item => item.championId).filter(Boolean)).size;
  const uniqueFinalists = new Set(tournaments.flatMap(item => [item.championId, item.runnerUpId]).filter(Boolean)).size;
  return <div className="page-stack tournament-honours-page">
    <div className="page-heading">
      <div><div className="eyebrow">THE MADNESS TROPHY CABINET</div><h1>Tournament <em>honours</em></h1><p>Every champion and runner-up from every completed cup, across all saved worlds.</p></div>
      <div className="rank-total"><strong>{fmt(tournaments.length)}</strong><span>COMPLETED CUPS</span></div>
    </div>
    <section className="honours-summary-grid">
      <Metric label="Completed tournaments" value={fmt(tournaments.length)} detail="Across current and archived worlds"/>
      <Metric label="Different champions" value={fmt(uniqueChampions)} detail="Clubs that have lifted the trophy"/>
      <Metric label="Clubs reaching a final" value={fmt(uniqueFinalists)} detail="Champions and runners-up combined"/>
    </section>
    <section className="panel honours-panel">
      <SectionTitle eyebrow="THE COMPLETE ROLL OF HONOUR" title="Champions & runners-up" aside={<span className="muted-counter">Newest editions first</span>}/>
      {tournaments.length ? <div className="honours-list">
        {tournaments.slice(0, limit).map(item => {
          const finalRecord = records.find(record =>
            Number(record.worldNo) === Number(item.worldNo) &&
            Number(record.tournamentNo) === Number(item.number) &&
            record.roundName === "Final"
          );
          return <article className="honours-row" key={(item.worldId ?? item.worldNo) + "-" + item.id}>
            <div className="honours-edition">
              <span className="honours-trophy">♛</span>
              <div><strong>WORLD {item.worldNo ?? "—"} · CUP {item.number}</strong><small>{dateFmt(item.completedAt)} · {fmt(item.teamCount)} clubs</small></div>
            </div>
            <div className="honours-club champion">
              <span>CHAMPIONS</span>
              <button onClick={() => onClub(item.championId)}><ClubMark club={CLUB_BY_ID[item.championId]} size="sm"/><strong>{clubName(item.championId)}</strong></button>
            </div>
            <div className="honours-final">
              <span>FINAL</span>
              {finalRecord ? <><strong>{finalRecord.homeScore}–{finalRecord.awayScore}</strong><small>{finalRecord.penaltyScore ? "Pens "+finalRecord.penaltyScore.home+"–"+finalRecord.penaltyScore.away : "Full time"}</small><button onClick={() => onOpenMatch(finalRecord.id)}>Match stats ↗</button></> : <small>Final score not archived</small>}
            </div>
            <div className="honours-club runner-up">
              <span>RUNNERS-UP</span>
              <button onClick={() => onClub(item.runnerUpId)}><ClubMark club={CLUB_BY_ID[item.runnerUpId]} size="sm"/><strong>{clubName(item.runnerUpId)}</strong></button>
            </div>
          </article>;
        })}
      </div> : <EmptyState title="The trophy cabinet is empty" text="Complete the first Madness tournament to record its champions and runners-up here."/>}
      {tournaments.length > limit && <button className="load-more" onClick={() => setLimit(value => Math.min(value + 30, tournaments.length))}>Show {Math.min(30, tournaments.length-limit)} more tournaments ↓</button>}
    </section>
  </div>;
}

function AllTimeClubLeaderboard({ title, rows, value, onClub }) {
  return <div className="club-record-board">
    <h3>{title}</h3>
    {rows.length ? <ol>{rows.slice(0,8).map((row,index)=><li key={row.clubId}>
      <span>{index+1}.</span><button onClick={()=>onClub(row.clubId)}>{clubName(row.clubId)}</button><strong>{value(row)}</strong>
    </li>)}</ol> : <p className="profile-empty">No results recorded yet.</p>}
  </div>;
}
function RecordCard({title,subtitle,record,type,onClub}) {
  if(!record) return <div className="record-card"><span className="eyebrow">{title}</span><h3>—</h3><p>{subtitle}. Waiting for the first match.</p></div>;
  const total=(key)=>Number(record.homeStats?.[key]??0)+Number(record.awayStats?.[key]??0);
  const winnerId=record.winnerId;
  const detail=type==="upset"?winnerWinChance(record)+"% pre-match winner odds"
    :type==="win"||type==="homeWin"||type==="awayWin"?Math.abs(record.homeScore-record.awayScore)+"-goal margin"
    :type==="goals"?(record.homeScore+record.awayScore)+" goals in one match"
    :type==="teamGoals"?Math.max(record.homeScore,record.awayScore)+" goals by "+clubName(winnerId)
    :type==="shots"?total("shots")+" total shots"
    :type==="xg"?total("xg").toFixed(2)+" combined xG"
    :type==="cards"?(total("yellowCards")+total("redCards"))+" total cards"
    :type==="corners"?total("corners")+" combined corners"
    :type==="penalties"?(Number(record.penaltyScore?.home??0)+Number(record.penaltyScore?.away??0))+" shoot-out goals"
    :subtitle;
  return <div className="record-card"><span className="eyebrow">{title}</span>{winnerId && <button className="record-team" onClick={()=>onClub(winnerId)}>{clubName(winnerId)}</button>}<MatchScore record={record} compact onClub={onClub}/><p>{detail} · World {record.worldNo??"—"} · Cup {record.tournamentNo??"—"}</p></div>;
}
function MatchDetailsModal({ record, onClose, onClub }) {
  const home=CLUB_BY_ID[record.homeId], away=CLUB_BY_ID[record.awayId];
  const h=record.homeStats??{}, a=record.awayStats??{};
  const total=(h.possessionTicks??0)+(a.possessionTicks??0)||1;
  const hp=Math.round((h.possessionTicks??0)/total*100), ap=100-hp;
  const rows=[
    ["Possession",hp+"%",ap+"%"],["Shots",fmt(h.shots),fmt(a.shots)],
    ["Shots on target",fmt(h.shotsOnTarget),fmt(a.shotsOnTarget)],
    ["Expected goals",Number(h.xg??0).toFixed(2),Number(a.xg??0).toFixed(2)],
    ["Passes",fmt(h.passes),fmt(a.passes)],["Accurate passes",fmt(h.accuratePasses),fmt(a.accuratePasses)],
    ["Pass accuracy",((h.passes??0)?Math.round(h.accuratePasses/h.passes*100):0)+"%",((a.passes??0)?Math.round(a.accuratePasses/a.passes*100):0)+"%"],
    ["Tackles",fmt(h.tackles),fmt(a.tackles)],["Corners",fmt(h.corners),fmt(a.corners)],
    ["Fouls",fmt(h.fouls),fmt(a.fouls)],["Yellow cards",fmt(h.yellowCards),fmt(a.yellowCards)],
    ["Red cards",fmt(h.redCards),fmt(a.redCards)]
  ];
  return <div className="modal-backdrop match-modal-backdrop" onClick={onClose}>
    <section className="match-detail-modal" onClick={event=>event.stopPropagation()}>
      <button className="modal-close" onClick={onClose} aria-label="Close match statistics">×</button>
      <div className="match-detail-head">
        <span className="eyebrow">COMPLETED MATCH · WORLD #{record.worldNo??"—"} · CUP #{record.tournamentNo}</span>
        <h2>{record.roundName}</h2>
        <div className="match-detail-score">
          <button onClick={()=>onClub(record.homeId)}><ClubMark club={home} size="lg"/><strong>{home?.name}</strong></button>
          <strong className="match-detail-result">{record.homeScore} – {record.awayScore}</strong>
          <button onClick={()=>onClub(record.awayId)}><ClubMark club={away} size="lg"/><strong>{away?.name}</strong></button>
        </div>
        {record.penaltyScore&&<p className="match-detail-penalties">Penalty shoot-out: {record.penaltyScore.home}–{record.penaltyScore.away}</p>}
        <p className="match-detail-meta">Played {dateFmt(record.playedAt)} · {record.winnerId ? "Winner: " + clubName(record.winnerId) : "Draw"} · {record.winnerBy==="penalties"?"on penalties":record.winnerBy==="draw"?"after 90 minutes":"after "+(record.events?.at(-1)?.minute??90)+" minutes"}</p>
      </div>
      <div className="match-detail-grid">
        <div className="panel"><SectionTitle eyebrow="FINAL NUMBERS" title="Full match statistics"/>
          <div className="detail-stat-head"><span>{home?.name}</span><span>STAT</span><span>{away?.name}</span></div>
          <div className="detail-stat-list">{rows.map(([label,hv,av])=><div className="detail-stat-row" key={label}><span>{hv}</span><label>{label}</label><span>{av}</span></div>)}</div>
        </div>
        <div className="panel match-detail-elo"><SectionTitle eyebrow="RATING MOVEMENT" title="Elo changes"/>
          <div><span>{home?.name}</span><strong>{fmt(record.eloBefore?.home)} → {fmt(record.eloAfter?.home)}</strong><small>{signed(record.eloDeltaHome)} Elo</small></div>
          <div><span>{away?.name}</span><strong>{fmt(record.eloBefore?.away)} → {fmt(record.eloAfter?.away)}</strong><small>{signed(record.eloDeltaAway)} Elo</small></div>
          <p>Winner's pre-match win chance: <b>{winnerWinChance(record)}%</b></p>
          <p>Upset severity: <b>{Math.round(record.upsetProbability??(100-winnerWinChance(record)))}%</b></p>
        </div>
      </div>
      <div className="panel match-detail-events"><SectionTitle eyebrow="THE FULL REPORT" title="Match events"/>
        {(record.events??[]).length?<div className="detail-event-list">{record.events.map((event,index)=><div className={"event-row event-"+event.kind} key={event.id??index}><span className="event-minute">{event.minute}'</span><span className="event-marker">{event.kind==="goal"?"⚽":event.kind==="card"?"▰":event.kind==="penalty"?"●":event.kind==="kickoff"?"◉":"·"}</span><p>{event.text}</p></div>)}</div>:<p className="profile-empty">No event log was saved for this match.</p>}
      </div>
    </section>
  </div>;
}

function ClubProfile({ club, world, archives, ranking, allRecords, allCompleted, bestRun, tab, setTab, onOpenMatch, onLeague, onBack }) {
  const [historyLimit,setHistoryLimit] = useState(30);
  const [matchLimit,setMatchLimit] = useState(30);
  const [matchSearch,setMatchSearch] = useState("");
  const row=ranking.find(item=>item.club.id===club.id);
  const state=world.teams[club.id];
  const history=(world.teamTournamentHistory[club.id]??[]);
  const archivedHistory=archives.flatMap((item)=>item.teamTournamentHistory?.[club.id]??[]);
  const combined=[...history,...archivedHistory].sort((a,b)=>(b.worldNo-a.worldNo)||(b.tournamentNo-a.tournamentNo));
  const leagueSeasons=useMemo(() => getClubLeaguePhaseSeasons(club.id, world, allCompleted), [
    club.id, world.number, world.id, world.currentTournament?.number,
    world.currentTournament?.format, world.currentTournament?.championId,
    world.currentTournament?.completedAt, world.currentTournament?.leagueStandings,
    allCompleted
  ]);
  const archivedRankings=archives.map((item)=>item.teams?.[club.id]).filter(Boolean);
  const allTimeBestRank=Math.min(state?.bestRank||TOTAL_CLUBS,...archivedRankings.map((team)=>team.bestRank||TOTAL_CLUBS));
  const rankingTimeline=[
    ...(state?.rankHistory??[]),
    ...archives.flatMap((item)=>item.teams?.[club.id]?.rankHistory??[])
  ].sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,12);
  const matches=useMemo(() => allRecords
    .filter(record=>record.homeId===club.id||record.awayId===club.id)
    .sort((a,b)=>String(b.playedAt ?? "").localeCompare(String(a.playedAt ?? ""))), [allRecords, club.id]);
  const query=matchSearch.trim().toLowerCase();
  const filteredMatches=matches.filter(record=>!query||[
    clubName(record.homeId),clubName(record.awayId),record.roundName,
    String(record.worldNo??""),String(record.tournamentNo??"")
  ].join(" ").toLowerCase().includes(query));
  const winRate=state?.stats.matches?Math.round(state.stats.wins/state.stats.matches*100):0;
  const goalDifference=(state?.stats.goalsFor??0)-(state?.stats.goalsAgainst??0);
  const tabs=[
    ["overview","Overview"],
    ["rankings","Rankings"],
    ["statistics","Statistics"],
    ["season-history","Season history"],
    ["tournament-history","Tournament history"],
    ["match-history","Match history"],
    ["about","About"]
  ];
  return <div className="page-stack club-profile-page">
    <div className="page-heading">
      <div><div className="eyebrow">CLUB PROFILE · {club.association}</div><h1>{club.name}</h1><p>{club.competition} · {club.season} · {club.ratingConfidence==="individual"?"Individually rated club":club.ratingConfidence==="competition-tier-estimate"?"Competition-tier estimate":"Division-average estimate"}</p></div>
      <div className="heading-actions"><button className="button-outline" onClick={onBack}>← Back</button><button className="button-primary" onClick={onLeague}>View {club.association} league ↗</button></div>
    </div>
    <section className="club-profile panel">
      <div className="profile-hero">
        <div className="profile-mark-wrap"><ClubMark club={club} size="xxl"/></div>
        <div className="profile-intro"><span className="eyebrow">{club.association} · {club.competition}</span><h2>{club.name}</h2><p>{club.tier===1?"Top flight":"Tier "+club.tier} · {club.season} · {club.status.replaceAll("-"," ")}</p></div>
        <div className="profile-rank"><span>WORLD RANK</span><strong>#{row?.rank??"—"}</strong><small>{fmt(state?.elo)} ELO</small></div>
      </div>
    </section>
    <nav className="league-page-tabs club-page-tabs" aria-label={club.name+" profile sections"}>
      {tabs.map(([id,label])=><button key={id} className={tab===id?"active":""} aria-current={tab===id?"page":undefined} onClick={()=>setTab(id)}>{label}</button>)}
    </nav>

    {tab==="overview" && <section className="panel league-section-panel club-tab-panel">
      <SectionTitle eyebrow="CLUB SNAPSHOT" title="Current standing"/>
      <div className="club-overview-metrics">
        <Metric label="World ranking" value={"#"+(row?.rank??"—")} detail={"World #"+world.number}/>
        <Metric label="Current Elo" value={fmt(state?.elo)} detail={"Base "+fmt(state?.baseElo??club.baseElo)}/>
        <Metric label="Tournament titles" value={fmt(state?.stats.titles??0)} detail="Current world"/>
        <Metric label="Matches played" value={fmt(state?.stats.matches??0)} detail="Current world"/>
      </div>
      <div className="club-best-run"><span className="eyebrow">FURTHEST-EVER TOURNAMENT RUN</span><strong>{bestRunLabel(bestRun)}</strong><small>{bestRun ? "World "+bestRun.worldNo+" · Cup "+bestRun.tournamentNo+" · "+dateFmt(bestRun.completedAt) : "No completed Madness cup appearance yet."}</small></div>
      <div className="club-overview-note">
        <div><span className="eyebrow">ASSOCIATION</span><strong>{club.association}</strong><small>{club.competition}</small></div>
        <div><span className="eyebrow">RATING STATUS</span><strong>{club.ratingConfidence==="individual"?"Individual rating":club.ratingConfidence==="competition-tier-estimate"?"Competition-tier estimate":"Division-average estimate"}</strong><small>{club.ratingSource??"Seed estimate"}</small></div>
        <button className="button-outline" onClick={onLeague}>Explore {club.association} league ↗</button>
      </div>
    </section>}

    {tab==="rankings" && <section className="panel league-section-panel club-tab-panel">
      <SectionTitle eyebrow="GLOBAL ELO LADDER" title="Club rankings" aside={<span className="muted-counter">Current and archived worlds</span>}/>
      <div className="profile-grid">
        <Metric label="Current world rank" value={"#"+(row?.rank??"—")} detail={"World #"+world.number}/>
        <Metric label="Starting rank" value={"#"+(state?.startRank??"—")} detail="At world creation"/>
        <Metric label="Best-ever rank" value={"#"+(allTimeBestRank===TOTAL_CLUBS?"—":allTimeBestRank)} detail="Across archived worlds too"/>
        <Metric label="Base Elo" value={fmt(state?.baseElo)} detail={"Base rating "+club.baseRating+"/100"}/>
      </div>
      <div className="profile-section"><SectionTitle eyebrow="RANK HISTORY" title="Ranking timeline" aside={<span className="muted-counter">Latest 12 saved snapshots</span>}/>
        {rankingTimeline.length?<div className="rank-history-list">{rankingTimeline.map((snapshot,index)=><div key={index}><span>{snapshot.label||"Rating update"}</span><strong>#{snapshot.rank}</strong><small>{fmt(snapshot.elo)} Elo · {dateFmt(snapshot.date)}</small></div>)}</div>:<p className="profile-empty">Ranking snapshots will be recorded when this club plays.</p>}
      </div>
    </section>}

    {tab==="statistics" && <section className="panel league-section-panel club-tab-panel">
      <SectionTitle eyebrow="CURRENT WORLD RECORD" title="Tournament statistics"/>
      <div className="profile-stats"><div><strong>{fmt(state?.stats.titles??0)}</strong><small>TITLES</small></div><div><strong>{fmt(state?.stats.finals??0)}</strong><small>FINALS</small></div><div><strong>{fmt(state?.stats.matches??0)}</strong><small>MATCHES</small></div><div><strong>{fmt(state?.stats.wins??0)}</strong><small>WINS</small></div><div><strong>{fmt(state?.stats.losses??0)}</strong><small>LOSSES</small></div><div><strong>{winRate}%</strong><small>WIN RATE</small></div></div>
      <div className="club-stat-summary">
        <Metric label="Goals scored" value={fmt(state?.stats.goalsFor??0)} detail="Current world"/>
        <Metric label="Goals conceded" value={fmt(state?.stats.goalsAgainst??0)} detail="Current world"/>
        <Metric label="Goal difference" value={(goalDifference>0?"+":"")+fmt(goalDifference)} detail="Current world"/>
        <Metric label="Finals reached" value={fmt(state?.stats.finals??0)} detail="Current world"/>
      </div>
    </section>}

    {tab==="season-history" && <section className="panel league-section-panel club-tab-panel">
      <SectionTitle eyebrow="ALL WORLDS · LEAGUE PHASE" title="Season history" aside={<span className="muted-counter">{leagueSeasons.length} {leagueSeasons.length===1?"season":"seasons"}</span>}/>
      <p className="league-phase-tiebreak-note club-season-note">One row per league phase season. A new row appears as soon as Matchday 12 finishes, before the knockout rounds end.</p>
      {leagueSeasons.length
        ? <div className="league-phase-full-table-wrap"><table className="ranking-table league-phase-table club-season-table"><thead><tr><th>SEASON</th><th>POS</th><th>POT</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>PTS</th><th>STATUS</th></tr></thead><tbody>
          {leagueSeasons.map(season=><tr key={season.key}>
            <td><div className="league-record-season"><span>World {season.worldNo??"—"} · Cup {season.tournamentNo??"—"}</span>{season.completedAt?<small>{dateFmt(season.completedAt)}</small>:<small>League phase complete · knockout underway</small>}</div></td>
            <td>{season.position??"—"}</td>
            <td><span className="pot-chip">POT {season.pot??"—"}</span></td>
            <td>{season.played}</td><td>{season.won}</td><td>{season.drawn}</td><td>{season.lost}</td>
            <td>{season.goalsFor}</td><td>{season.goalsAgainst}</td>
            <td>{season.goalDifference>0?"+"+season.goalDifference:season.goalDifference}</td>
            <td className="elo-cell">{season.points}</td>
            <td><span className={"league-status "+(season.cupChampion?"qualified":season.qualified?"qualified":"eliminated")}>{season.cupChampion?"Champion":season.qualified?"Round of 512":"Eliminated"}</span></td>
          </tr>)}
        </tbody></table></div>
        : <p className="profile-empty">No completed league phase season yet. This list fills as soon as the club finishes Matchday 12 of a league phase cup.</p>}
    </section>}

    {tab==="tournament-history" && <section className="panel league-section-panel club-tab-panel">
      <SectionTitle eyebrow="ALL WORLDS" title="Tournament history" aside={<span className="muted-counter">{combined.length} entries</span>}/>
      {combined.length?<div className="profile-history">{combined.slice(0,historyLimit).map((item,i)=><div key={i}><span>W{item.worldNo} · CUP {item.tournamentNo}</span><strong>{item.result}</strong><small>{item.place===1?"Champion":item.place===2?"Finalist":item.roundName}{item.leaguePhase ? " · League phase #" + item.leaguePhase.position + " · " + item.leaguePhase.points + " pts (" + item.leaguePhase.played + " P)" : ""}</small></div>)}</div>:<p className="profile-empty">No completed tournaments for this club yet. Its record starts with the first draw.</p>}
      {combined.length>historyLimit&&<button className="load-more" onClick={()=>setHistoryLimit(n=>Math.min(n+30,combined.length))}>Show {Math.min(30,combined.length-historyLimit)} more tournaments ↓</button>}
    </section>}

    {tab==="match-history" && <section className="panel league-section-panel club-tab-panel">
      <div className="ranking-toolbar"><div><div className="eyebrow">ALL WORLDS · ALL COMPETITIONS</div><h2>Match history</h2></div>
        <div className="search-box"><span>⌕</span><input value={matchSearch} onChange={event=>{setMatchSearch(event.target.value);setMatchLimit(30);}} placeholder="Search opponent, world or round…"/></div>
      </div>
      {filteredMatches.length?<div className="profile-matches">{filteredMatches.slice(0,matchLimit).map(record=><div key={(record.worldId??record.worldNo)+"-"+record.id}><span>{record.roundName}<small>W{record.worldNo??"—"} · CUP {record.tournamentNo??"—"} · {dateFmt(record.playedAt)}</small></span><MatchScore record={record} compact/><button className="archive-details" onClick={()=>onOpenMatch(record.id)}>Stats ↗</button></div>)}</div>:<p className="profile-empty">{matches.length?"No matches match that search.":"No completed matches yet."}</p>}
      {filteredMatches.length>matchLimit&&<button className="load-more" onClick={()=>setMatchLimit(n=>Math.min(n+30,filteredMatches.length))}>Show {Math.min(30,filteredMatches.length-matchLimit)} more matches ({fmt(filteredMatches.length-matchLimit)} remaining) ↓</button>}
      <div className="table-footer"><span>{fmt(filteredMatches.length)} matching results</span><span>Current and archived worlds</span></div>
    </section>}

    {tab==="about" && <section className="panel league-section-panel club-tab-panel">
      <SectionTitle eyebrow="RATING CONTEXT" title="About this club"/>
      <div className="rating-context">
        <div><span>Initial ClubElo / seed</span><strong>{fmt(state?.baseElo)} ELO</strong></div>
        <div><span>Peak current-world Elo</span><strong>{fmt(state?.peakElo)} ELO</strong></div>
        <div><span>Power position within division</span><strong>#{club.powerRankInDivision??"—"} / {club.powerTeamsInDivision??"—"}</strong></div>
        <div><span>Official table position</span><strong>{club.leaguePosition?"#"+club.leaguePosition:"Not imported"}</strong></div>
        <div><span>Base rating method</span><strong>{club.ratingMethod??"Seed estimate"}</strong></div>
        <div><span>Rating confidence</span><strong>{club.ratingConfidence==="individual"?"Individual club rating":club.ratingConfidence==="official-table-position"?"Domestic-table-position estimate":club.ratingConfidence==="competition-tier-estimate"?"Competition-tier estimate":"Division-average estimate"}</strong></div>
      </div>
      <div className="profile-source"><span>DATA SOURCES</span><a href={club.verificationSourceUrl||club.sourceUrl} target="_blank" rel="noreferrer">Club roster / rating source ↗</a>{club.logoSourceUrl&&<a href={club.logoSourceUrl} target="_blank" rel="noreferrer">Crest source ↗</a>}<small>{club.logoSource ? "Crest attribution: "+club.logoSource+". " : ""}Verified crests use exact club matches; where no exact crest was found, a monogram is shown instead.</small></div>
    </section>}
  </div>;
}
