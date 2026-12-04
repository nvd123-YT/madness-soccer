# THE MADNESS SOCCER SIMULATOR

A giant European club knockout tournament simulator. Every team in the loaded field enters the same tournament, live match reports and statistics are generated, and an Elo ladder evolves permanently within each world.

## Competition format

- The initial field contains **976 clubs**: 737 top-flight clubs from the UEFA association rosters, all 72 EFL clubs (Championship, League One and League Two), and tier-two clubs for the other top-ten UEFA associations.
- The top-ten association list is based on the rolling five-year coefficient snapshot recorded in the seed data.
- With 976 clubs, the first round is a **preliminary round**. The 48 highest-rated clubs receive byes. The other 928 clubs are drawn at random into 464 ties.
- The preliminary-round teams are chosen by ranking only. Once those teams are selected, every pairing is random: no seeded pots, geographic protection, country separation, or rating-based pairing.
- After the preliminary round, the 512 remaining clubs are placed into one completely open random draw. Every subsequent round is also shuffled completely at random until the final.
- The draw uses a seeded Fisher–Yates shuffle so a world's results can be replayed from its seed. Starting a different world creates a different draw stream.

## Elo

- Each club has a fixed `baseElo` and a `baseRating` display value. A new world resets to these baselines.
- The current Elo changes after every knockout match. The ranking is a single, numerical global table from #1 to #976.
- Standard Elo expectation is calculated with a 400-point scale and a 40-point match K-factor. An underdog win moves more rating than a favourite win; the favourite loses the same amount.
- Example: a Brøndby-level club beating Real Madrid should earn far more Elo than beating a much smaller club; Real Madrid loses more for losing to a much lower-rated opponent than for losing to Bayern.
- The initial baseline data uses individual ClubElo snapshots where available. Other clubs use a division-average estimate plus a stable club-specific spread. League position is not guessed: where a league-table position is sourced, its adjustment is recorded with the source and snapshot date. Otherwise the profile explicitly identifies its division power rank and rating confidence.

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

GitHub Actions builds and deploys the static site to GitHub Pages on every push to `main`. In repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions** once.

## Saves

The simulator saves automatically in the browser where it is used. Use **Export backup** regularly to keep an independent copy or move a world between browsers/devices. Browser storage is not a cloud account and may be cleared by the browser or device.

## Club crests and source quality

The club schema supports a verified `logoUrl`. Where no safe, correctly matched crest URL is available, the interface displays a club monogram instead of showing a potentially incorrect logo. Rating data records whether the seed is an individual ClubElo value or a division-average estimate; roster sources and available verification links are kept per club.

## Sources

- ClubElo snapshot links and the baseline methodology are embedded in `src/data/clubs.json`.
- The underlying club catalogues are based on the 2026/27 Footy Universe rosters.
- Exact source/verification URLs are retained on the club records.
