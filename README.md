# THE MADNESS SOCCER SIMULATOR

A giant European club knockout tournament simulator. Every team in the loaded field enters the same tournament, live match reports and statistics are generated, and an Elo ladder evolves permanently within each world.

## Competition format

- The initial field contains **976 clubs**: 737 top-flight clubs from the UEFA association rosters, all 72 EFL clubs (Championship, League One and League Two), and tier-two clubs for the other top-ten UEFA associations.
- The top-ten association list is based on the rolling five-year coefficient snapshot recorded in the seed data.
- The opening **preliminary round is reserved for clubs from outside the top ten UEFA associations**. In the current 976-club field, that is 555 clubs: one club receives the odd-team bye and the other 554 are drawn at random into 277 ties.
- The 421 clubs from the top ten associations skip that opening cut. The 278 preliminary survivors join them in a **qualifying round** (699 clubs total); 325 clubs receive randomly assigned byes and the other 374 are shuffled into 187 ties. That produces the 512-club main draw.
- The qualifying round's byes and pairings are assigned by a full random draw, not by Elo. From the Round of 512 onward, every draw is completely open and randomized: no Elo seeding, country protection, or pots.
- Draws use seeded Fisher–Yates shuffles so a world's results can be replayed from its seed and tournament attempt.
- The draw uses a seeded Fisher–Yates shuffle so a world's results can be replayed from its seed. Starting a different world creates a different draw stream.

## Elo and starting ratings

- Each club has a fixed `baseElo` and a separate 0–100 `baseRating` display. A new world resets to these baselines; match results change current Elo only.
- The single global ranking is numbered from **#1 to #976**. Current rank, starting rank, best rank and Elo are shown on club profiles. A complete ranking snapshot is stored for every club after each completed tournament round.
- Starting seeds use the dated **4 December 2026 ClubElo** snapshot. Individual ratings are used where ClubElo lists the club; the remaining clubs use their division average plus a small deterministic club-specific spread.
- Division averages deliberately allow strong second-tier teams to compete with top-flight clubs. For example, the English Championship average is **1613**, compared with **1614** for Belgium's top flight and **1606** for Türkiye's top flight. The Belgian Challenger Pro League average is 1393 and Türkiye's TFF 1. Lig average is 1523.
- Official current table positions are imported for Belgium's Challenger Pro League and Türkiye's TFF 1. Lig. Other divisions use ClubElo strength as the performance estimate; their profiles show an Elo-based power rank inside the division rather than inventing a table position.
- Match Elo uses the standard 400-point expectation curve and a 40-point K-factor. Winning as a large underdog earns much more than beating a similarly weak opponent; losing as a heavy favourite costs much more than losing to a near-equal club.
- San Marino ratings use the completed 2025/26 domestic table as an ordering input and are capped at 1,010 Elo. Tre Fiori are rated first after winning the 2025/26 championship; every other Sammarinese club is below the cap.
- Example baseline values: Real Madrid 1998, Bayern Munich 2027, Brøndby IF 1575, Lincoln Red Imps 1349, Tre Fiori 1010 and SS Virtus 1007. These are estimates of team strength, not official FIFA ratings.

## Features

- Global dashboard and current tournament progress.
- Live match centre with minute-by-minute commentary, goals, cards, shots, possession, xG, passing, tackles, fouls and corners, plus 0.5x–4x speed controls.
- Match dominance scales non-linearly with Elo gaps: huge mismatches can produce huge scorelines, while close matches keep normal football score distributions. The pre-match win odds and upset labels are calculated from the same expected-goals model used by match simulation.
- Reset all data clears every saved world, archive and result in the browser, then starts a blank fresh world.
- Instantly simulate an individual fixture, or simulate the rest of the round.
- View full statistics, Elo changes and the event log for any completed match.
- Reset the current tournament without wiping earlier completed cups or the rest of the world.
- One global current Elo ranking, numbered #1 through #976, with current Elo, base Elo and movement since the start of the world.
- Club profiles with current rank, starting rank, best-ever rank, base rating, match record, titles, finals, tournament placings, Elo history and recent results.
- Permanent tournament winners, match archive, biggest win, biggest upset and highest-scoring match records.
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

The club schema includes verified `logoUrl` links for 837 clubs, matched by exact normalized club name against the country folders in [JoseArroyave/football-logos](https://github.com/JoseArroyave/football-logos), a 4,700+ SVG collection released under the MIT License. Additional country-specific aliases are used where club names differ from the SVG filename (including accents, abbreviations and reserve-team suffixes). Each mapped crest retains its `logoSource`; where there is no unambiguous match, the interface displays a club monogram instead of guessing. Rating data records whether the seed is an individual ClubElo value, a division-average estimate, or a domestic-table adjustment; roster sources and verification links remain with each club.

The San Marino 2025/26 final league table and championship are reflected in the starting ratings. The FSGC confirms Tre Fiori as champions on 26 April 2026, and the entire division is capped at 1,010 Elo.

## Sources

- ClubElo snapshot links and the baseline methodology are embedded in `src/data/clubs.json`.
- The underlying club catalogues are based on the 2026/27 Footy Universe rosters.
- Exact source/verification URLs are retained on the club records.


## Data provenance

- Club strength: [ClubElo snapshot, 4 December 2026](https://clubelo.com/2026-12-04).
- San Marino championship: [FSGC confirms Tre Fiori as 2025/26 champions](https://www.fsgc.sm/en/single-news/league-tre-fiori-make-it-nine-scudetto-returns-yellow-and-blue-after-six-years/2162); [2025/26 final table](https://www.forebet.com/en/san-marino/campionato/standing/2025-2026).
- Club crests: [JoseArroyave/football-logos](https://github.com/JoseArroyave/football-logos), MIT License.
- Belgian second-tier table: [Challenger Pro League standings](https://footbleu.com/en/competition/challenger-pro-league-145/classement/), snapshot 29 November 2026.
- Turkish second-tier table: [Turkish Football Federation league table](https://www.tff.org/?pageID=142), snapshot 4 December 2026.
- The source URLs, confidence flag, division average, and table-position snapshot are retained on each club record in `src/data/clubs.json`.
