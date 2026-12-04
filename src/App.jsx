import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CLUBS, CLUB_BY_ID, TOTAL_CLUBS, createWorld, startTournament, startMatch,
  nextScheduledFixture, stepMatch, simulateRest, simulateRound, rankTeams, getHistoryHighlights,
  createNewWorldFrom, serializeSave, hydrateSave
} from "./engine";
import { loadSave, saveSave } from "./storage";
import "./styles.css";

const NAV = [
  { id: "overview", label: "Overview", icon: "◫" },
  { id: "tournament", label: "Tournament", icon: "⚽" },
  { id: "rankings", label: "World rankings", icon: "↗" },
  { id: "clubs", label: "Club directory", icon: "♜" },
  { id: "history", label: "History & records", icon: "◷" }
];
const fmt = (value) => Math.round(Number(value) || 0).toLocaleString("en-US");
const dateFmt = (value) => value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";
const signed = (value) => (value > 0 ? "+" : "") + fmt(value);
const clubName = (id) => CLUB_BY_ID[id]?.name ?? "Unknown club";
const countryName = (club) => club?.association ?? club?.associationId ?? "—";
const roundShort = (value) => value === "Preliminary Round" ? "PRELIM" : value ?? "—";

function ClubMark({ club, size = "md" }) {
  if (club?.logoUrl) return <img className={"club-mark " + size} src={club.logoUrl} alt={club.name + " crest"} loading="lazy" />;
  const initials = (club?.name ?? "FC").replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "FC";
  const colors = ["#203b33", "#26364b", "#43324d", "#55412c", "#26424a", "#473b2e"];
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
  const [rankSearch, setRankSearch] = useState("");
  const [clubSearch, setClubSearch] = useState("");
  const [matchSearch, setMatchSearch] = useState("");
  const [matchLimit, setMatchLimit] = useState(48);
  const [autoPlay, setAutoPlay] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);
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
    if (!loaded) return;
    if (skipFirstSave.current) {
      skipFirstSave.current = false;
      return;
    }
    setSaveStatus("saving");
    const handle = window.setTimeout(async () => {
      const status = await saveSave(serializeSave(world, archives));
      setSaveStatus(status === "failed" ? "failed" : "saved");
    }, 450);
    return () => window.clearTimeout(handle);
  }, [world, archives, loaded]);

  useEffect(() => {
    if (!autoPlay || !world.liveMatch) return;
    const handle = window.setInterval(() => {
      setWorld((current) => stepMatch(current).world);
    }, 650);
    return () => window.clearInterval(handle);
  }, [autoPlay, world.liveMatch?.fixtureId]);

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
  const allWorlds = [...archives, world];
  const allRecords = useMemo(() => allWorlds.flatMap((item) => (item.matchHistory ?? []).map((record) => ({ ...record, worldNo: item.number, worldId: item.id }))), [archives, world]);
  const allCompleted = useMemo(() => allWorlds.flatMap((item) => (item.completedTournaments ?? []).map((tournament) => ({ ...tournament, worldNo: item.number }))).sort((a, b) => (b.worldNo - a.worldNo) || (b.number - a.number)), [archives, world]);
  const highlights = useMemo(() => {
    const emptyWorld = { matchHistory: allRecords };
    return getHistoryHighlights(emptyWorld);
  }, [allRecords]);
  const currentLeader = ranking[0];
  const selectedClub = selectedClubId ? CLUB_BY_ID[selectedClubId] : null;
  const tournamentMatches = useMemo(() => {
    const q = matchSearch.trim().toLowerCase();
    if (!q) return fixtures;
    return fixtures.filter((fixture) => {
      const h = clubName(fixture.homeId).toLowerCase();
      const a = clubName(fixture.awayId).toLowerCase();
      return h.includes(q) || a.includes(q) || fixture.status.includes(q);
    });
  }, [fixtures, matchSearch]);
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

  const openClub = (id) => setSelectedClubId(id);
  const playFixture = (fixtureId) => {
    setWorld((current) => startMatch(current, fixtureId));
    setAutoPlay(false);
    setActiveTab("tournament");
  };
  const advanceMinute = () => setWorld((current) => stepMatch(current).world);
  const simulateMatchRest = () => {
    setAutoPlay(false);
    setWorld((current) => simulateRest(current).world);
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
    setWorld((current) => startTournament(current));
    setMatchLimit(48);
    setMatchSearch("");
    setActiveTab("tournament");
    setToast("The draw is ready. The lowest-ranked clubs enter the preliminary round.");
  };
  const beginNewWorld = () => {
    if (!window.confirm("Start a new world? This archives the current world's results and resets every club to its original base Elo.")) return;
    const result = createNewWorldFrom({ ...world, archives });
    setWorld(result.active);
    setArchives(result.archives);
    setAutoPlay(false);
    setSelectedClubId(null);
    setActiveTab("overview");
    setToast("New world created. Previous rankings and tournament history are archived.");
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
      <button className="brand" onClick={() => setActiveTab("overview")} aria-label="Madness Soccer Simulator home">
        <span className="brand-mark">M<span>⚽</span></span>
        <span className="brand-copy"><strong>THE MADNESS</strong><small>SOCCER SIMULATOR</small></span>
      </button>
      <nav className="main-nav" aria-label="Main navigation">
        {NAV.map((item) => <button key={item.id} className={activeTab === item.id ? "active" : ""} onClick={() => setActiveTab(item.id)}>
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
      {activeTab === "overview" && <Overview
        world={world} ranking={ranking} currentLeader={currentLeader} allCompleted={allCompleted}
        highlights={highlights} onTab={setActiveTab} onClub={openClub} onStart={beginTournament}
      />}
      {activeTab === "tournament" && <TournamentPage
        world={world} fixtures={tournamentMatches} allFixtureCount={fixtures.length}
        playedFixtures={playedFixtures} scheduledFixture={scheduledFixture}
        matchSearch={matchSearch} setMatchSearch={setMatchSearch}
        matchLimit={matchLimit} setMatchLimit={setMatchLimit}
        autoPlay={autoPlay} setAutoPlay={setAutoPlay}
        onStart={beginTournament} onPlay={playFixture}
        onStep={advanceMinute} onSimulate={simulateMatchRest}
        onSimulateRound={simulateCurrentRound} onClub={openClub}
      />}
      {activeTab === "rankings" && <RankingsPage ranking={filteredRanking} search={rankSearch} setSearch={setRankSearch} onClub={openClub} />}
      {activeTab === "clubs" && <ClubDirectory clubs={filteredClubs} search={clubSearch} setSearch={setClubSearch} onClub={openClub} />}
      {activeTab === "history" && <HistoryPage world={world} allRecords={allRecords} allCompleted={allCompleted} highlights={highlights} onClub={openClub} showAll={showAllHistory} setShowAll={setShowAllHistory} />}
    </main>

    <footer className="footer">
      <div><span className="footer-emblem">M</span><span>THE MADNESS SOCCER SIMULATOR</span></div>
      <span>{TOTAL_CLUBS.toLocaleString()} CLUBS · ONE TROPHY · INFINITE POSSIBILITIES</span>
      <button onClick={beginNewWorld}>Start a new world ↗</button>
    </footer>

    {selectedClub && <ClubProfile club={selectedClub} world={world} archives={archives} ranking={ranking} allRecords={allRecords} onClose={() => setSelectedClubId(null)} />}
    {toast && <div className="toast"><span>✳</span>{toast}</div>}
  </div>;
}

function Overview({ world, ranking, currentLeader, allCompleted, highlights, onTab, onClub, onStart }) {
  const tournament = world.currentTournament;
  const latest = [...world.matchHistory].slice(-5).reverse();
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
      </div> : <div className="empty-inline"><span className="empty-symbol">✳</span><div><strong>The bracket is waiting.</strong><p>Start the first tournament to draw the lowest seeds into the preliminary round.</p></div><button className="button-primary" onClick={onStart}>Create first draw →</button></div>}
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
  const detail = mode === "upset" ? Math.round(record.upsetProbability) + "% underdog win"
    : mode === "win" ? Math.abs(record.homeScore-record.awayScore) + " goal margin"
    : (record.homeScore + record.awayScore) + " total goals";
  return <div className="record-feature"><span>{label}</span><button onClick={()=>onClub(winner)}><strong>{clubName(winner)}</strong></button><small>{clubName(record.homeId)} {record.homeScore}–{record.awayScore} {clubName(record.awayId)} · {detail}</small></div>;
}

function TournamentPage({ world, fixtures, allFixtureCount, playedFixtures, scheduledFixture, matchSearch, setMatchSearch, matchLimit, setMatchLimit, autoPlay, setAutoPlay, onStart, onPlay, onStep, onSimulate, onSimulateRound, onClub }) {
  const tournament = world.currentTournament;
  const live = world.liveMatch;
  const champion = tournament?.championId ? CLUB_BY_ID[tournament.championId] : null;
  const remaining = fixtures.filter((fixture) => fixture.status === "scheduled").length;
  return <div className="page-stack">
    <div className="page-heading">
      <div><div className="eyebrow">THE BRACKET IS UNFORGIVING</div><h1>Tournament <em>centre</em></h1><p>One match. One winner. Every club starts with a chance.</p></div>
      <div className="heading-actions">{tournament && <span className="world-chip">WORLD #{world.number} · CUP #{tournament.number}</span>}{(!tournament || champion) && <button className="button-primary" onClick={onStart}>{champion ? "Start next tournament" : "Draw tournament"} →</button>}</div>
    </div>
    {!tournament ? <EmptyState title="The first draw has not been made" text="976 clubs are waiting. The top seeds will receive preliminary byes, while the lowest-ranked clubs fight for their place in the main bracket." /> :
      <>
        <div className="round-header panel"><div className="round-burst">R{tournament.roundNo}</div><div className="round-head-copy"><span className="eyebrow">TOURNAMENT #{tournament.number}</span><h2>{champion ? "The crown has been claimed" : tournament.roundName}</h2><p>{champion ? champion.name + " are the champions." : fmt(remaining)+" fixtures still to play in this round."}</p></div><div className="round-counter"><strong>{fmt(playedFixtures)}<i>/</i>{fmt(allFixtureCount)}</strong><span>MATCHES COMPLETE</span><div className="mini-progress"><span style={{width:(allFixtureCount?playedFixtures/allFixtureCount*100:0)+"%"}} /></div></div></div>
        {tournament.roundName === "Preliminary Round" && !champion && <div className="prelim-note"><span>✳</span><div><strong>PRELIMINARY ROUND · OPENING CUT</strong><p>{fmt(tournament.byes.length)} highest-rated clubs received a bye. The remaining {fmt(tournament.entrants.length-tournament.byes.length)} clubs are drawn into {fmt(tournament.roundMatches.length)} knockout matches. The winners join the bye teams in the Round of {fmt(tournament.targetNextRound)}.</p></div></div>}
        {champion && <div className="winner-panel"><div className="winner-star">♛</div><div><span className="eyebrow">WINNERS · TOURNAMENT #{tournament.number}</span><h2>{champion.name}</h2><p>The next tournament will begin with every team restored to its original base Elo only in a new world. In this world, the champions' history and ratings remain.</p></div></div>}
        {live && <LiveMatchPanel world={world} autoPlay={autoPlay} setAutoPlay={setAutoPlay} onStep={onStep} onSimulate={onSimulate} />}
        {!champion && <section className="panel fixture-panel">
          <SectionTitle eyebrow="OFFICIAL DRAW" title="Match list" aside={<span className="muted-counter">{fmt(allFixtureCount)} total ties · {fmt(remaining)} yet to play</span>} />
          <div className="fixture-toolbar"><div className="search-box"><span>⌕</span><input value={matchSearch} onChange={(e)=>{setMatchSearch(e.target.value);setMatchLimit(48);}} placeholder="Find a club or filter by status…" /></div><div className="fixture-actions"><button className="button-outline" disabled={!scheduledFixture || !!live} onClick={()=>onPlay(scheduledFixture?.id)}>Play next fixture →</button><button className="button-primary" disabled={!scheduledFixture || !!live} onClick={onSimulateRound}>Simulate entire round ↗</button></div></div>
          {tournament.byes.length>0 && <div className="bye-list"><span>SEEDED BYES</span><p>{tournament.byes.slice(0,12).map(id=>clubName(id)).join(" · ")}{tournament.byes.length>12 ? " · +" + (tournament.byes.length-12) + " more" : ""}</p></div>}
          <div className="fixture-list">{fixtures.slice(0,0).length ? null : tournament.roundMatches.filter((fixture)=>fixtures.includes(fixture)).slice(0,matchLimit).map((fixture,index)=><FixtureRow key={fixture.id} fixture={fixture} index={index} roundName={tournament.roundName} onPlay={()=>onPlay(fixture.id)} onClub={onClub} />)}</div>
          {tournament.roundMatches.length>matchLimit && <button className="load-more" onClick={()=>setMatchLimit((n)=>Math.min(n+60,tournament.roundMatches.length))}>Show {Math.min(60,tournament.roundMatches.length-matchLimit)} more fixtures ({fmt(tournament.roundMatches.length-matchLimit)} remaining) ↓</button>}
          {fixtures.length===0 && <EmptyState title="No fixtures found" text="Try another club name." />}
        </section>}
      </>}
  </div>;
}
function FixtureRow({ fixture, index, roundName, onPlay, onClub }) {
  const home = CLUB_BY_ID[fixture.homeId];
  const away = CLUB_BY_ID[fixture.awayId];
  const played = fixture.status === "played";
  return <div className={"fixture-row " + (played?"played":"")}>
    <span className="fixture-number">{String(index+1).padStart(3,"0")}</span>
    <button className="fixture-club home" onClick={()=>onClub(fixture.homeId)}><ClubMark club={home} size="sm" /><span>{home?.name}</span></button>
    <div className="fixture-result">{played ? <><strong>{fixture.homeScore} – {fixture.awayScore}</strong><small>{fixture.winnerBy==="penalties"?"PENALTIES":"FULL-TIME"}</small></> : <><strong>VS</strong><small>{roundShort(roundName)}</small></>}</div>
    <button className="fixture-club away" onClick={()=>onClub(fixture.awayId)}><span>{away?.name}</span><ClubMark club={away} size="sm" /></button>
    {played ? <span className="fixture-status completed">COMPLETE</span> : <button className="fixture-play" onClick={onPlay}>Play match ↗</button>}
  </div>;
}
function LiveMatchPanel({ world, autoPlay, setAutoPlay, onStep, onSimulate }) {
  const match = world.liveMatch;
  const home = CLUB_BY_ID[match.homeId], away = CLUB_BY_ID[match.awayId];
  const possessionTotal = match.homeStats.possessionTicks + match.awayStats.possessionTicks || 1;
  const hp = Math.round(match.homeStats.possessionTicks / possessionTotal * 100);
  const ap = 100 - hp;
  const currentMinute = match.minute > 90 ? (match.minute <= 105 ? "ET " + match.minute : "ET " + match.minute) : match.minute;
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
  return <section className="live-centre">
    <div className="live-scoreboard">
      <div className="live-head"><span className="live-label"><i /> LIVE MATCH CENTRE</span><span>{match.roundName.toUpperCase()} · WORLD #{world.number}</span></div>
      <div className="scoreboard-teams">
        <button onClick={()=>{}} className="scoreboard-team"><ClubMark club={home} size="xl" /><strong>{home.name}</strong><small>{fmt(world.teams[home.id].elo)} ELO</small></button>
        <div className="big-score"><div className="minute-tag">{match.minute>=90?currentMinute+"'":match.minute+"'"}</div><strong>{match.homeScore}<i>:</i>{match.awayScore}</strong><span>{match.phase.replaceAll("-"," ").toUpperCase()}</span></div>
        <button onClick={()=>{}} className="scoreboard-team"><ClubMark club={away} size="xl" /><strong>{away.name}</strong><small>{fmt(world.teams[away.id].elo)} ELO</small></button>
      </div>
      <div className="live-controls">
        <button className={autoPlay?"button-live active":"button-live"} onClick={()=>setAutoPlay(!autoPlay)}>{autoPlay?"Ⅱ Pause live feed":"▶ Auto-play live"}</button>
        <button className="button-outline" onClick={onStep} disabled={autoPlay}>Advance 1 minute</button>
        <button className="button-outline" onClick={onSimulate}>Simulate rest ↗</button>
      </div>
    </div>
    <div className="live-lower">
      <div className="panel match-stats"><SectionTitle eyebrow="MATCH NUMBERS" title="Live statistics" />
        <div className="stat-team-head"><span>{home.name}</span><span>{away.name}</span></div>
        <div className="stat-list">{statRows.map(([label,h,a,hv,av])=><div className="stat-row" key={label}>
          <span>{h}</span><div className="stat-centre"><label>{label}</label>{label==="Possession"&&<div className="possession-bar"><i style={{width:hp+"%"}}/><i style={{width:ap+"%"}}/></div>}</div><span>{a}</span>
        </div>)}</div>
      </div>
      <div className="panel commentary-panel"><SectionTitle eyebrow="THE LIVE FEED" title="Play-by-play" aside={<span className="live-small-dot">LIVE</span>} />
        <div className="commentary-feed">{[...match.events].reverse().slice(0,45).map((event)=><div className={"event-row event-"+event.kind} key={event.id}>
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
          return <tr key={club.id} onClick={()=>onClub(club.id)}><td className="rank-cell"><strong>#{rank}</strong></td><td><div className="club-cell"><ClubMark club={club} size="sm"/><strong>{club.name}</strong></div></td><td><span>{countryName(club)}</span><small className="table-sub">{club.competition}</small></td><td className="elo-cell">{fmt(state.elo)}</td><td className="base-cell">{fmt(state.baseElo)}</td><td>{movement===0?<span className="movement neutral">—</span>:<span className={"movement "+(movement>0?"up":"down")}>{movement>0?"↑":"↓"} {Math.abs(movement)} places</span>}</td></tr>;
        })}
        {!ranking.length&&<tr><td colSpan="6" className="table-empty">No clubs matched that search.</td></tr>}
      </tbody></table></div>
      <div className="table-footer"><span>Showing {fmt(ranking.length)} of {fmt(TOTAL_CLUBS)} clubs · ranks are numerical and global</span><span>Sorted by current Elo ↓</span></div>
    </section>
    <p className="quiet-note">Base Elo is the starting point for a new world. Current Elo changes after every tournament match and is never recalculated from a club's division or reputation.</p>
  </div>;
}

function ClubDirectory({ clubs, search, setSearch, onClub }) {
  const groups = useMemo(() => {
    const sorted=[...clubs].sort((a,b)=>a.association.localeCompare(b.association)||a.tier-b.tier||a.name.localeCompare(b.name));
    return sorted;
  },[clubs]);
  return <div className="page-stack">
    <div className="page-heading"><div><div className="eyebrow">THE CLUB ENCYCLOPEDIA</div><h1>Club <em>directory</em></h1><p>Explore the 976 clubs that make up the Madness field.</p></div><div className="rank-total"><strong>{fmt(clubs.length)}</strong><span>RESULTS</span></div></div>
    <div className="directory-toolbar"><div className="search-box"><span>⌕</span><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search every club, country or competition…" /></div><span className="muted-counter">Profiles include ranking, Elo and tournament history</span></div>
    <div className="directory-grid">{groups.map((club)=> {
      const rank = undefined;
      return <button className="directory-card" key={club.id} onClick={()=>onClub(club.id)}>
        <ClubMark club={club} size="lg"/><span className="directory-main"><strong>{club.name}</strong><small>{countryName(club)} · {club.competition}</small></span>
        <span className="tier-tag">T{club.tier}</span><span className="directory-arrow">↗</span>
      </button>;
    })}</div>
    {!groups.length&&<EmptyState title="No clubs found" text="Try a different search."/>}
  </div>;
}

function HistoryPage({ world, allRecords, allCompleted, highlights, onClub, showAll, setShowAll }) {
  const winners = allCompleted.slice(0,showAll?allCompleted.length:18);
  const recent = [...allRecords].sort((a,b)=>new Date(b.playedAt)-new Date(a.playedAt)).slice(0,showAll?allRecords.length:30);
  const currentWorldCount = world.matchHistory.length;
  return <div className="page-stack">
    <div className="page-heading"><div><div className="eyebrow">NOTHING EVER DISAPPEARS</div><h1>History & <em>records</em></h1><p>Every cup winner, scoreline and upset preserved across worlds.</p></div><div className="rank-total"><strong>{fmt(allRecords.length)}</strong><span>HISTORICAL MATCHES</span></div></div>
    <section className="record-grid">
      <RecordCard title="BIGGEST UPSET" subtitle="Most unlikely winner" record={highlights.biggestUpset} type="upset" onClub={onClub}/>
      <RecordCard title="BIGGEST WIN" subtitle="Largest goal difference" record={highlights.biggestWin} type="win" onClub={onClub}/>
      <RecordCard title="GOAL FEST" subtitle="Most combined goals" record={highlights.mostGoals} type="goals" onClub={onClub}/>
    </section>
    <section className="panel winners-panel"><SectionTitle eyebrow="THE HONOUR ROLL" title="Tournament winners" aside={<span className="muted-counter">{fmt(allCompleted.length)} editions completed</span>}/>
      {winners.length?<div className="winners-list">{winners.map((item)=><div className="winner-row" key={item.id}><span className="winner-trophy">♛</span><span className="winner-edition"><strong>World {item.worldNo} · Cup {item.number}</strong><small>{dateFmt(item.completedAt)}</small></span><button className="winner-club" onClick={()=>onClub(item.championId)}><ClubMark club={CLUB_BY_ID[item.championId]} size="sm"/><strong>{clubName(item.championId)}</strong></button><span className="runner-up"><small>RUNNER-UP</small>{clubName(item.runnerUpId)}</span><span className="winner-teams">{fmt(item.teamCount)} teams</span></div>)}</div>
        :<EmptyState title="The trophy cabinet is empty" text="Complete the first tournament to crown a champion."/>}
    </section>
    <section className="panel archive-panel"><SectionTitle eyebrow="THE COMPLETE RECORD" title="Match archive" aside={<span className="muted-counter">{fmt(allRecords.length)} matches · {fmt(currentWorldCount)} in current world</span>}/>
      {recent.length?<div className="archive-list">{recent.map((record)=><div className="archive-row" key={record.id}><span className="archive-world">W{record.worldNo}<small>CUP {record.tournamentNo}</small></span><MatchScore record={record} compact onClub={onClub}/><span className="archive-round">{record.roundName}</span><span className="archive-upset">{record.upsetProbability>=50?<b>{Math.round(record.upsetProbability)}% UPSET</b>:""}</span><span className="archive-date">{dateFmt(record.playedAt)}</span></div>)}</div>
      :<EmptyState title="No historical matches yet" text="Every completed match will appear here."/>}
      {(allRecords.length>30||allCompleted.length>18)&&<button className="load-more" onClick={()=>setShowAll(!showAll)}>{showAll?"Show less ↑":"Load full archive ↓"}</button>}
    </section>
  </div>;
}
function RecordCard({title,subtitle,record,type,onClub}) {
  if(!record) return <div className="record-card"><span className="eyebrow">{title}</span><h3>—</h3><p>{subtitle}. Waiting for the first match.</p></div>;
  const detail=type==="upset"?Math.round(record.upsetProbability)+"% upset probability"
    :type==="win"?Math.abs(record.homeScore-record.awayScore)+"-goal margin"
    :(record.homeScore+record.awayScore)+" goals in one match";
  return <div className="record-card"><span className="eyebrow">{title}</span><button className="record-team" onClick={()=>onClub(record.winnerId)}>{clubName(record.winnerId)}</button><MatchScore record={record} compact onClub={onClub}/><p>{detail} · Tournament {record.tournamentNo}</p></div>;
}

function ClubProfile({ club, world, archives, ranking, allRecords, onClose }) {
  const row=ranking.find(item=>item.club.id===club.id);
  const state=world.teams[club.id];
  const history=(world.teamTournamentHistory[club.id]??[]);
  const archivedHistory=archives.flatMap((item)=>item.teamTournamentHistory?.[club.id]??[]);
  const combined=[...history,...archivedHistory].sort((a,b)=>(b.worldNo-a.worldNo)||(b.tournamentNo-a.tournamentNo));
  const archivedRankings=archives.map((item)=>item.teams?.[club.id]).filter(Boolean);
  const allTimeBestRank=Math.min(state?.bestRank||TOTAL_CLUBS,...archivedRankings.map((team)=>team.bestRank||TOTAL_CLUBS));
  const rankingTimeline=[
    ...(state?.rankHistory??[]),
    ...archives.flatMap((item)=>item.teams?.[club.id]?.rankHistory??[])
  ].sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,12);
  const matches=allRecords.filter(record=>record.homeId===club.id||record.awayId===club.id).sort((a,b)=>new Date(b.playedAt)-new Date(a.playedAt)).slice(0,12);
  const winRate=state?.stats.matches?Math.round(state.stats.wins/state.stats.matches*100):0;
  return <div className="modal-backdrop" onClick={onClose}>
    <section className="club-profile" onClick={(event)=>event.stopPropagation()}>
      <button className="modal-close" onClick={onClose} aria-label="Close club profile">×</button>
      <div className="profile-hero"><div className="profile-mark-wrap"><ClubMark club={club} size="xxl"/></div><div className="profile-intro"><span className="eyebrow">{club.association} · {club.competition}</span><h2>{club.name}</h2><p>{club.tier===1?"Top flight":"Tier "+club.tier} · {club.season} · {club.status.replaceAll("-"," ")}</p></div><div className="profile-rank"><span>WORLD RANK</span><strong>#{row?.rank??"—"}</strong><small>{fmt(state?.elo)} ELO</small></div></div>
      <div className="profile-grid">
        <Metric label="Current world rank" value={"#"+(row?.rank??"—")} detail={"World #"+world.number}/>
        <Metric label="Starting rank" value={"#"+(state?.startRank??"—")} detail="At world creation"/>
        <Metric label="Best-ever rank" value={"#"+(allTimeBestRank===TOTAL_CLUBS?"—":allTimeBestRank)} detail="Across archived worlds too"/>
        <Metric label="Base Elo" value={fmt(state?.baseElo)} detail={"Base rating "+club.baseRating+"/100"}/>
      </div>
      <div className="profile-section"><SectionTitle eyebrow="CURRENT WORLD RECORD" title="Tournament statistics"/>
        <div className="profile-stats"><div><strong>{fmt(state?.stats.titles??0)}</strong><small>TITLES</small></div><div><strong>{fmt(state?.stats.finals??0)}</strong><small>FINALS</small></div><div><strong>{fmt(state?.stats.matches??0)}</strong><small>MATCHES</small></div><div><strong>{fmt(state?.stats.wins??0)}</strong><small>WINS</small></div><div><strong>{fmt(state?.stats.losses??0)}</strong><small>LOSSES</small></div><div><strong>{winRate}%</strong><small>WIN RATE</small></div></div>
      </div>
      <div className="profile-section"><SectionTitle eyebrow="RANK HISTORY" title="Ranking timeline" aside={<span className="muted-counter">Latest 12 saved snapshots</span>}/>
        {rankingTimeline.length?<div className="rank-history-list">{rankingTimeline.map((snapshot,index)=><div key={index}><span>{snapshot.label||"Rating update"}</span><strong>#{snapshot.rank}</strong><small>{fmt(snapshot.elo)} Elo · {dateFmt(snapshot.date)}</small></div>)}</div>:<p className="profile-empty">Ranking snapshots will be recorded when this club plays.</p>}
      </div>
      <div className="profile-section"><SectionTitle eyebrow="RATING CONTEXT" title="Where the rating comes from"/>
        <div className="rating-context"><div><span>Initial ClubElo / seed</span><strong>{fmt(state?.baseElo)} ELO</strong></div><div><span>Peak current-world Elo</span><strong>{fmt(state?.peakElo)} ELO</strong></div><div><span>Power position within division</span><strong>#{club.powerRankInDivision??"—"} / {club.powerTeamsInDivision??"—"}</strong></div><div><span>Official table position</span><strong>{club.leaguePosition?"#"+club.leaguePosition:"Not imported"}</strong></div>
        <div><span>Base rating source</span><strong>{club.ratingSource??"Seed estimate"}</strong></div><div><span>Rating confidence</span><strong>{club.ratingConfidence==="individual"?"Individual club rating":"Division-average estimate"}</strong></div><div><span>Rating source</span><strong>{club.ratingSource??"Seed estimate"}</strong></div></div>
      </div>
      <div className="profile-section"><SectionTitle eyebrow="ALL WORLDS" title="Tournament history" aside={<span className="muted-counter">{combined.length} entries</span>}/>
        {combined.length?<div className="profile-history">{combined.slice(0,20).map((item,i)=><div key={i}><span>W{item.worldNo} · CUP {item.tournamentNo}</span><strong>{item.result}</strong><small>{item.place===1?"Champion":item.place===2?"Finalist":item.roundName}</small></div>)}</div>:<p className="profile-empty">No completed tournaments for this club yet. Its record starts with the first draw.</p>}
      </div>
      <div className="profile-section"><SectionTitle eyebrow="LATEST RESULTS" title="Match history"/>
        {matches.length?<div className="profile-matches">{matches.map(record=><div key={record.id}><span>{record.roundName}<small>W{record.worldNo} · CUP {record.tournamentNo}</small></span><MatchScore record={record} compact/></div>)}</div>:<p className="profile-empty">No completed matches yet.</p>}
      </div>
      <div className="profile-source"><span>DATA SOURCE</span><a href={club.verificationSourceUrl||club.sourceUrl} target="_blank" rel="noreferrer">Club roster source ↗</a><small>Club crests can be added by supplying a verified logo URL. A monogram is shown until then.</small></div>
    </section>
  </div>;
}
