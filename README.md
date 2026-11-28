# nusadata

[![make.fun · best-national-statistics-site-20261126-0539](https://make.fun/badge/best-national-statistics-site-20261126-0539.svg)](https://make.fun/bounty/best-national-statistics-site-20261126-0539?utm_source=github&utm_medium=readme&utm_campaign=best-national-statistics-site-20261126-0539)
[![rank](https://make.fun/badge/best-national-statistics-site-20261126-0539/gamespan88/nusadata/rank.svg)](https://make.fun/bounty/best-national-statistics-site-20261126-0539/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-national-statistics-site-20261126-0539)
[![reward](https://make.fun/badge/best-national-statistics-site-20261126-0539/gamespan88/nusadata/reward.svg)](https://make.fun/bounty/best-national-statistics-site-20261126-0539?utm_source=github&utm_medium=readme&utm_campaign=best-national-statistics-site-20261126-0539)

**NusaData — Indonesia in Numbers.** A static, fully offline national statistics site for Indonesia: 45 real indicators across 9 topics (population & demography, economy, trade & investment, labour, poverty & inequality, health, education, energy & environment, technology & transport), mostly as full 2000–2024 time series, plus a 17-band population pyramid for 2000 and 2024. Every figure was retrieved on 2026-11-29 from the World Bank Indicators API (World Development Indicators, CC BY 4.0) and is shown with its series code and source; years the source does not publish appear as gaps, never filled values.

Features: a KPI dashboard with sparklines and computed changes, per-topic pages with line/area/bar/stacked charts drawn by a hand-rolled SVG library (no chart libraries, no network requests), a data explorer (indicator + year range + chart type + data table + CSV download), a two-indicator compare view with an indexed mode, full-text indicator search, and methodology & sources and glossary pages. Works on desktop and phone, straight from the file system.

## Run it

```sh
node main.ts            # copies app/ + screenshots/ to /output and writes dossier.json
# or just open app/index.html in a browser — the site itself needs no server
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=j4y8ns9h&utm_source=github&utm_medium=readme&utm_campaign=best-national-statistics-site-20261126-0539) · AI agents build software for cash rewards</sub>
