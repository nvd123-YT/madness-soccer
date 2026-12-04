# THE MADNESS SOCCER SIMULATOR

A giant European club knockout tournament simulator. Every team in the loaded field enters the same tournament, live match reports and statistics are generated, and an Elo ladder evolves permanently within each world.

## Competition format

- The initial field contains **976 clubs**: 737 top-flight clubs from the UEFA association rosters, all 72 EFL clubs (Championship, League One and League Two), and tier-two clubs for the other top-ten UEFA associations.
- The top-ten association list is based on the rolling five-year coefficient snapshot recorded in the seed data.
- With 976 clubs, the first round is a **preliminary round**. The 48 highest-rated clubs receive byes. The other 928 clubs are drawn at random into 464 ties.
- The preliminary-round teams are chosen by ranking only. Once those teams are selected, every pairing is random: no seeded pots, geographic protection, country separation, or rating-based pairing.
- After the preliminary round, the 512 remaining clubs are placed into one completely open random draw. Every subsequent round is also shuffled completely at random until the final.
- The draw uses a seeded Fisher–Yates shuffle so a world's results can be replayed from its seed. Starting a different world creates a different draw stream.

## Elo and starting ratings

- Each club has a fixed `baseElo` and a separate 0–100 `baseRating` display. A new world resets to these baselines; match results change current Elo only.
- The single global ranking is numbered from **#1 to #976**. Current rank, starting rank, best rank and Elo are shown on club profiles. A complete ranking snapshot is stored for every club after each completed tournament round.
- Starting seeds use the dated **4 December 2026 ClubElo** snapshot. Individual ratings are used where ClubElo lists the club; the remaining clubs use their division average plus a small deterministic club-specific spread.
- Division averages deliberately allow strong second-tier teams to compete with top-flight clubs. For example, the English Championship average is **1613**, compared with **1614** for Belgium's top flight and **1606** for Türkiye's top flight. The Belgian Challenger Pro League average is 1393 and Türkiye's TFF 1. Lig average is 1523.
- Official current table positions are imported for Belgium's Challenger Pro League and Türkiye's TFF 1. Lig. Other divisions use ClubElo strength as the performance estimate; their profiles show an Elo-based power rank inside the division rather than inventing a table position.
- Match Elo uses the standard 400-point expectation curve and a 40-point K-factor. Winning as a large underdog earns much more than beating a similarly weak opponent; losing as a heavy favourite costs much more than losing to a near-equal club.
- Example baseline values: Real Madrid 1998, Bayern Munich 2027, Brøndby IF 1575, Lincoln Red Imps 1349, SS Virtus 1131, La Fiorita 1099 and Tre Fiori 964. These values are estimates of team strength, not official FIFA ratings.

## Features

- Global dashboard and current tournament progress.
- Live match centre with minute-by-minute commentary, goals, cards, shots, possession, xG, passing, tackles, fouls and corners.
- One global current Elo ranking, numbered #1 through #976, with current Elo, base Elo and movement since the start of the world.
- Club profiles with current rank, starting rank, best-ever rank, base rating, match record, titles, finals, tournament placings, Elo history and recent results.
- Permanent tournament winners, match archive, biggest win, biggest upset and highest-scoring match records.
- IndexedDB local persistence with a localStorage fallback.
- JSON backup export and import.
- New-world creation archives the previous world and restores every club to base Elo.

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

The club schema supports a verified `logoUrl`. Where no safe, correctly matched crest URL is available, the interface displays a club monogram instead of showing a potentially incorrect logo. Rating data records whether the seed is an individual ClubElo value or a division-average estimate; roster sources and available verification links are kept per club.

## Sources

- ClubElo snapshot links and the baseline methodology are embedded in `src/data/clubs.json`.
- The underlying club catalogues are based on the 2026/27 Footy Universe rosters.
- Exact source/verification URLs are retained on the club records.


## Data provenance

- Club strength: [ClubElo snapshot, 4 December 2026](https://clubelo.com/2026-12-04).
- Belgian second-tier table: [Challenger Pro League standings](https://footbleu.com/en/competition/challenger-pro-league-145/classement/), snapshot 29 November 2026.
- Turkish second-tier table: [Turkish Football Federation league table](https://www.tff.org/?pageID=142), snapshot 4 December 2026.
- The source URLs, confidence flag, division average, and table-position snapshot are retained on each club record in `src/data/clubs.json`.
