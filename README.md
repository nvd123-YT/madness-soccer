# THE MADNESS SOCCER SIMULATOR

A giant European club cup simulator. Every team in the loaded field enters the same tournament. Each cup can use the current knockout format or a league phase followed by a knockout Round of 512. Live match reports and statistics are generated, and an Elo ladder evolves permanently within each world.

## Competition format

- Each cup uses either the knockout format or the league phase format. **Settings → Default draw format** changes the default between knockout and league phase. The Tournament page also lets you choose the format for the next draw, and **Redraw cup** lets you pick a new format when re-drawing a cup.
- **League phase format:** the lowest-ranked clubs first play a single-leg **qualifying round** to cut the field to **936 clubs**. With 982 clubs, the 92 lowest-Elo clubs play 46 ties; the 46 winners join the 890 highest-ranked clubs.
- The 936 league clubs are ranked by current world Elo into **12 pots of 78** (pot 1 strongest, pot 12 weakest). Every club plays **12 matches: 6 home and 6 away**, with one opponent from each pot. Draws are allowed; league phase matches end at 90 minutes with no extra time. No club can play the same opponent twice in the league phase; clubs can meet again in the knockout rounds.
- Draw pairings are reciprocal: a fixture between a pot 1 club and a pot 6 club is both clubs' pot 1 / pot 6 opponent.
- League table order: points, goal difference, goals scored, fewest goals conceded, head-to-head points, head-to-head goal difference, head-to-head goals scored, wins, then club name. The top **512 clubs** advance to the **Round of 512**. All clubs below 512th are eliminated after the league phase.
- The initial field contains **982 clubs**: 737 top-flight clubs from the UEFA association rosters, all 72 EFL clubs (Championship, League One and League Two), and tier-two clubs for the other top-ten UEFA associations.
- The top-ten association list is based on the rolling five-year coefficient snapshot recorded in the seed data.
- The opening **preliminary round takes the 555 lowest-ranked clubs on the current global Elo ladder**. The strongest club in that bottom group receives the one mathematical bye; the other 554 are shuffled into 277 random ties.
- The 427 highest-ranked clubs enter at the **qualifying round**. The 278 preliminary survivors join them (705 clubs total); 319 randomly selected clubs receive byes and the other 386 are shuffled into 193 ties. That produces the 512-club main draw.
- From the qualifying round onward, byes and pairings are assigned by a full random draw, not by Elo. From the Round of 512 onward, every draw is completely open and randomized: no Elo seeding, country protection, or pots.
- Draws use seeded Fisher–Yates shuffles so a world's results can be replayed from its seed and tournament attempt.
- The draw uses a seeded Fisher–Yates shuffle so a world's results can be replayed from its seed. Starting a different world creates a different draw stream.

## Elo and starting ratings

- Each club has a fixed `baseElo` and a separate 0–100 `baseRating` display. A new world resets to these baselines; match results change current Elo only.
- The single global ranking is numbered from **#1 to #982**. Current rank, starting rank, best rank and Elo are shown on club profiles. A complete ranking snapshot is stored for every club after each completed tournament round.
- Starting seeds use dated **ClubElo country tables**, with the snapshot date stored per club. As of this data refresh, **780 of 982 clubs have individually published ClubElo ratings**, 183 retain division-average estimates, six Liechtenstein senior clubs use clearly labelled competition-tier estimates, and 13 retain domestic-table-position estimates. The remaining estimates are not presented as individually verified ClubElo values.
- Division averages deliberately allow strong second-tier teams to compete with top-flight clubs. For example, the English Championship average is **1613**, compared with **1614** for Belgium's top flight and **1606** for Türkiye's top flight. The Belgian Challenger Pro League average is 1393 and Türkiye's TFF 1. Lig average is 1523.
- Official current table positions are imported for Belgium's Challenger Pro League and Türkiye's TFF 1. Lig. Other divisions use ClubElo strength as the performance estimate; their profiles show an Elo-based power rank inside the division rather than inventing a table position.
- Match Elo uses the standard 400-point expectation curve and a 40-point K-factor. Winning as a large underdog earns much more than beating a similarly weak opponent; losing as a heavy favourite costs much more than losing to a near-equal club.
- San Marino clubs use individual ClubElo ratings where listed; the other Sammarinese clubs retain estimates ordered from the completed 2025/26 domestic table, with those table-derived estimates capped at 1,010 Elo. Individually listed clubs can sit above that estimate ceiling.
- Example baseline values: Real Madrid 1998, Bayern Munich 2027, Brøndby IF 1575, Lincoln Red Imps 1349, Tre Fiori 964 and SS Virtus 1131. These are club-strength ratings, not official FIFA ratings.



Liechtenstein is represented by its **seven senior member clubs only**: FC Vaduz, USV Eschen/Mauren, FC Balzers, FC Ruggell, FC Schaan, FC Triesenberg and FC Triesen. There is no Liechtenstein national league; the clubs play in the Swiss league system. The data therefore records each club's actual 2026/27 Swiss competition instead of inventing a domestic division. FC Vaduz is assigned to the Liechtenstein association (rather than Switzerland) for UEFA association coefficients; the Liechtenstein Cup winner is the country's UEFA representative. Six lower-level starting ratings are clearly marked as competition-tier estimates because no individual ClubElo rating is published for those clubs.

The association coefficient table includes all **55 UEFA associations**, including Liechtenstein's official 11.000 five-year baseline and its seven modeled senior clubs. The combined in-app coefficient is a Madness simulator overlay and is labelled separately from the fixed official UEFA baseline.

## Association coefficients

The League rankings tab starts from the official UEFA men's association club-coefficient five-year table for 2026/27, snapshot **26 November 2026**, then transitions to a Madness-only coefficient. The official baseline contributes during the first four completed simulator cups. Once Cup 5 finishes, its contribution becomes zero and rankings are based exclusively on the five most recent completed Madness cups.

The simulator follows the UEFA coefficient mechanics where they can be applied to its single knockout competition:

- For single-leg ties, 3 points per win, 2 per draw and 1 per defeat; preliminary and qualifying-round points are halved (1.5 / 1 / 0.5). This follows UEFA Annex D.7's single-leg adjustment.
- A tied score after extra time remains a draw for coefficient points. Penalty shoot-outs do not award a win for this calculation.
- The Champions League progression bonus scale is used: 1.5 points for reaching each of the Round of 16, quarter-finals, semi-finals and final.
- Each tournament contributes one simulator season coefficient. Association points are divided by the number of that association's clubs included in this 982-club simulator field, because all of those clubs enter each Madness cup.
- Season coefficients are truncated (not rounded) to three decimal places. The five most recent completed cup coefficients are summed. The UEFA starting baseline is removed entirely after Cup 5.

Before five completed cups, the active in-app ranking is **official UEFA starting baseline + Madness season coefficients**. After Cup 5, the official baseline is retired and the active ranking is **Madness-only**, using the five most recent completed cups. This is an illustrative game table, not an official UEFA coefficient, and it does not affect UEFA competition access. Star tiers are 5 stars for ranks 1–5, 4 for 6–10, 3 for 11–20, 2 for 21–35 and 1 for all remaining associations.

The official calculation method is in [UEFA's association-coefficient regulations summary](https://www.uefa.com/nationalassociations/uefarankings/country/); the baseline values are from the UEFA table's 26 November 2026 snapshot.

## Features

- Global dashboard and current tournament progress.
- A dedicated **League phase** page renders the full 936-club table without pagination. It shows the current league phase table, lets you switch between past league phase cups from current and archived worlds, and states when the current cup or default format is knockout. Completed cups keep their league table and each club's league phase record in tournament history.
- Each club profile has a **Season history** tab. It lists every league phase season for that club across all worlds (position, pot, matches, wins, draws, losses, goals for, goals against, goal difference, points and status). A new season row appears as soon as the league phase Matchday 12 finishes, before the knockout rounds end, and updates with the cup completion date when the cup ends.
- Separate **Best league phase** and **Worst league phase** pages list single-season league phase team records from every completed cup and world. Best records order by most points, then highest goal difference, then most goals scored, then fewest goals conceded. Worst records order by fewest points, then lowest goal difference, then fewest goals scored, then most goals conceded. A team with 0 points always comes before a team with 1 point on the Worst page, and a team with more points always comes first on the Best page.
- Refreshed dark navy and slate interface with blue accents, replacing the previous green/lime palette.
- Live match centre with minute-by-minute commentary, goals, cards, shots, possession, xG, passing, tackles, fouls and corners, plus 0.5x–4x speed controls.
- Match dominance scales non-linearly with Elo gaps: ordinary favourites remain favoured, but medium-sized advantages are compressed more strongly so a modest rating lead does not routinely become a huge scoreline. The previous dominance curve smoothly returns for gaps above 1,100 Elo, preserving genuinely enormous mismatches and potential double-digit wins. Each club retains independent raw match-day form rolls (about 117 Elo points of normal variation per side, plus the rare ±300-Elo exceptional-day tail), but the combined relative form swing is bounded: 200 Elo for base gaps up to 250, widening smoothly to 300 Elo by a 600-point gap. The same bound is used by live matches and pre-match forecasts, so one freak form draw cannot make a modestly stronger club behave like an elite-vs-minnow mismatch; underdogs still retain meaningful upset routes. A scoreline-only comeback response increases pressure on the trailing favourite when a lower-rated side leads by three or more goals. A one-goal underdog lead triggers late pressure from minutes 80–90; a two-goal underdog lead triggers stronger pressure from minute 75. For either margin, pressure resets from minutes 91–114 of extra time and returns from minute 115 through full-time. Three-goal (and larger) underdog leads retain the immediate comeback response, and favourites can still produce huge wins. Every recorded goal is also recorded as a shot on target; the conditional finishing roll is calibrated against shot xG so this correction does not arbitrarily suppress expected scoring. A slight 15-Elo home advantage is applied consistently to possession, chance creation, forecasts and Elo expectations. Forecast odds integrate the same bounded form distribution and rare-form tail.
- Reset all data clears every saved world, archive and result in the browser, then starts a blank fresh world.
- Instantly simulate an individual fixture, or simulate the rest of the round.
- View full statistics, Elo changes and the event log for any completed match.
- Reset the current tournament without wiping earlier completed cups or the rest of the world.
- One global current Elo ranking, numbered #1 through #982, with current Elo, base Elo and movement since the start of the world.
- A dedicated **Leagues** directory lists all 55 UEFA associations. Open any association for a full-page hub with separate Teams, Team rankings, League ranking and All results tabs.
- League coefficients: the official UEFA 2026/27 five-year association table is used as a temporary baseline, then fully retired after five completed Madness cups. From Cup 5 onward, the five most recent simulator seasons alone determine the coefficient. League star tiers are based on coefficient rank.
- A dedicated biggest-wins table, ranked by margin with search and full match statistics.
- A full-time match report that remains in the match centre after the final whistle until dismissed or another fixture starts.
- A Settings tab can disable dynamic Elo while leaving scorelines, match statistics, knockout progression and tournament results intact. The setting is saved with each world and in backup files.
- Club profile hubs now use separate Overview, Rankings, Statistics, Tournament history, Match history and About sections, matching the navigation pattern of league hubs. Each section keeps the shared club crest, world rank, Elo and league shortcut in the profile header.
- Full-page association/league hubs with separate Teams, Team rankings, League ranking and All results tabs. Each association's team list and match archive can be explored independently.
- Permanent tournament winners, all-world match archive, biggest wins, home and away records, biggest upsets, highest-scoring matches, shots, xG, cards, corners and penalty-shoot-out records.
- IndexedDB local persistence with a localStorage fallback.
- JSON backup export and import.
- New-world creation archives the previous world and restores every club to base Elo.
- The world leaderboard shows each club's up/down/unchanged movement after the latest completed round.

## Run locally

Requires Node.js 20 or later.

```sh
npm install
npm run dev
npm test
npm run build
```

## Deployment

GitHub Actions always runs the simulator tests and production build on every push to `main`. Publishing is optional because a new repository may not have Pages enabled yet. To publish: set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**, then add the repository Actions variable `ENABLE_GH_PAGES` with value `true` under **Settings → Secrets and variables → Actions → Variables**. The workflow will then upload and deploy the built site.

## Saves

The simulator saves automatically in the browser where it is used. Use **Export backup** regularly to keep an independent copy or move a world between browsers/devices. Browser storage is not a cloud account and may be cleared by the browser or device.

## Club crests and source quality

The club schema now includes verified crest links for **982 of 982 clubs**. Most are matched against the country folders in [JoseArroyave/football-logos](https://github.com/JoseArroyave/football-logos), an SVG collection released under the MIT License. All ten Faroese clubs in this simulator now have individually matched badges from [football-logos.cc Faroe Islands](https://football-logos.cc/faroe-islands/); that source requests attribution, so the affected club records retain its credit URL. Additional country-specific aliases are used where club names differ from asset filenames. Where there is no unambiguous match, the interface displays a club monogram instead of guessing.

- The nine Maltese crests from [football-logos.cc](https://football-logos.cc/malta/) are individually matched to their club pages. That site requires visible attribution and a source link, which are included in the app footer and each affected club profile. Eleven further badges were individually matched to source pages for FC Altai (QJ League), BSK Banja Luka and Mladost Donja Gorica (TheSportsDB), Atlètic Club d'Escaldes and Sporting Club d'Escaldes (official club pages), Apollon Pontou (Transfermarkt's official club-name record), APS Zakynthos (Seeklogo), Pyrgos AFC (official site), Birżebbuġa St. Peter's (2026 crest from Wikimedia Commons, CC0 1.0), Żabbar St. Patrick (Malta IP Register), FK Otrant-Olympic (Logotypes101), and CE Casa de Portugal (Andorra la Vella municipal association register). The former Standard Sumgayit entry was corrected to Sumqayıt FK. Its crest now uses a direct high-resolution Wikimedia Commons PNG ([file page](https://commons.wikimedia.org/wiki/File:Sumqayit_logo_purple.png)), credited to Fərhad Bayramov under CC BY-SA 4.0; the licence and attribution are shown on the club profile. No crest is assigned to the dissolved Standard Sumgayit. The crests remain trademarks of their respective clubs. Rating data separately records individual ClubElo values, division-average estimates, and domestic-table-position estimates.

The San Marino 2025/26 final league table and championship are reflected in the starting ratings. The FSGC confirms Tre Fiori as champions on 26 April 2026, and the entire division is capped at 1,010 Elo.

## Sources

- ClubElo snapshot links and the baseline methodology are embedded in `src/data/clubs.json`.
- The underlying club catalogues are based on the 2026/27 Footy Universe rosters.
- Exact source/verification URLs are retained on the club records.


## Data provenance

- Club strength: [ClubElo snapshot, 4 December 2026](https://clubelo.com/2026-12-04).
- San Marino championship: [FSGC confirms Tre Fiori as 2025/26 champions](https://www.fsgc.sm/en/single-news/league-tre-fiori-make-it-nine-scudetto-returns-yellow-and-blue-after-six-years/2162); [2025/26 final table](https://www.forebet.com/en/san-marino/campionato/standing/2025-2026).
- Club crests: [JoseArroyave/football-logos](https://github.com/JoseArroyave/football-logos), MIT License; [Sumqayıt FK crest by Fərhad Bayramov](https://commons.wikimedia.org/wiki/File:Sumqayit_logo_purple.png), CC BY-SA 4.0 (attribution and share-alike); [football-logos.cc](https://football-logos.cc/license/), used with the site's visible attribution requirements; FK Vora uses a [CC0 1.0 Wikimedia Commons file](https://commons.wikimedia.org/wiki/File:Fk_vora_2.png). RSCA Futures shares the parent RSC Anderlecht crest because a distinct badge was not located.
- Belgian second-tier table: [Challenger Pro League standings](https://footbleu.com/en/competition/challenger-pro-league-145/classement/), snapshot 29 November 2026.
- Turkish second-tier table: [Turkish Football Federation league table](https://www.tff.org/?pageID=142), snapshot 4 December 2026.
- The source URLs, confidence flag, division average, and table-position snapshot are retained on each club record in `src/data/clubs.json`.
- The CF Esperança d'Andorra PNG is sourced from [FootyLogos.com](https://www.footylogos.com/logos/cf-esperanca-dandorra); its source is credited in the app footer and the club profile. FootyLogos notes that the club retains trademark rights and that downloading does not grant a licence.


The 421 highest-ranked teams enter at Qualifying Round 2, including Manchester City and Chelsea. They are part of the same 699-team open cut as the preliminary survivors; 325 random byes and 187 random ties reduce that field to 512.
