# Where in Europe should you do your PhD?

[![Deploy to GitHub Pages](https://github.com/kazulak/find-country-for-phd/actions/workflows/deploy.yml/badge.svg)](https://github.com/kazulak/find-country-for-phd/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Live site → [kazulak.github.io/find-country-for-phd](https://kazulak.github.io/find-country-for-phd/)**

A small static website that compares doing a PhD in **30 European countries and 104 cities**: pay, taxes, rent, living costs, tuition, post-PhD visa rules and a bit of weather, all on one map, with a source link for every researched number.

![Screenshot of the home page](docs/screenshot.png)

## Why this exists

A "PhD" in Germany, Italy and the UK is three quite different things. In one country you're an employee with a pension. In another you're a student on a tax-free stipend. In a third you might pay tuition. The facts exist, but they're scattered across ministry pages, pay-scale PDFs and forum threads.

So I collected them into one dataset and built a site around it. It's a side project, but the method is written down and the figures are cited, so you can check them yourself.

## Project status

**Feature-complete, in maintenance mode.** The site does what it set out to do; what's left is keeping the numbers current. Once a year (ideally in October) run the refresh described below and in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md). Dependabot keeps dependencies moving; merge its PRs when CI is green. Corrections via issues are always welcome.

## How this was built

This project was built with heavy use of AI coding assistants, including [Claude Code](https://claude.com/claude-code): the code, the tests, and a large share of the data research and source-finding. I set the direction and decide what goes in. Because AI can get things wrong, every researched figure links to the page it came from: official pages where possible, and otherwise a labelled job ad, news report or calculation. The automated figures are pulled straight from Eurostat, the OECD, the ECB and the World Happiness Report by a script.

## What you can do with it

- **Explore the map:** colour Europe by money left over, net pay, life satisfaction, January weather or how many people speak English. Pick a country to zoom in on its cities and what a room costs in each.
- **Compare cities:** what is left of a PhD salary after paying for a room and a travel pass in Munich, London, Delft or Poznań, what residents say about living there (where Eurostat surveyed them), and how short the winter days get. Every city has its own page (e.g. [`/cities/poznan/`](https://kazulak.github.io/find-country-for-phd/cities/poznan/)).
- **See every country at once:** one table with net pay drawn against living costs on a shared euro axis, so you can see where money is left over and where it runs short. Sort it, filter it, tick a few countries to compare.
- **Build a shortlist:** set must-haves (they rule countries out, with the reason) and priorities (they only change the order). The ranking updates as you go, shows the real figure behind every bar, and says so when the top countries are too close to call.
- **See how far from home it is:** pick your home city and sort the cities by distance.
- **Check whether your field matters:** in Germany, a computer science PhD is usually a full-time contract and a biology one 65%.
- **See how and when to apply:** job ad or yearly round, supervisor first or not, and real closing dates for every country.
- **Work out a budget:** start from the sourced figures for a country or a city, then replace them with your own.
- **Compare your offers:** up to three side by side, each month and over the whole contract. They stay in your browser.
- **Compare side by side:** up to four countries, or four cities, in one table.
- **Say which passport you have, once:** fees and visa rules follow it on every page. Shortlists and comparisons live in the address, so you can bookmark or share them.
- **Read the country pages:** one static page per country (e.g. [`/countries/germany/`](https://kazulak.github.io/find-country-for-phd/countries/germany/)), with how pay changes by year, stage or contract (e.g. Dutch salary steps, German 50–100% contracts, Polish pre/post-evaluation tiers), its sources and access dates, upsides, downsides and official portals.

The compiled dataset is also published as JSON at [`/data/countries.json`](https://kazulak.github.io/find-country-for-phd/data/countries.json) and [`/data/cities.json`](https://kazulak.github.io/find-country-for-phd/data/cities.json) if you'd rather do your own analysis.

## Where the numbers come from

| Figure | Source | Updated |
| --- | --- | --- |
| **Pay** | Official pay tables and funder rules, one per country (e.g. TV-L E13, the Dutch university CAO, UKRI, SNSF, FCT). First-year gross, including guaranteed extras such as a 13th/14th month, plus the later steps, contract variants or real offers where pay changes. Each country says whether pay is a flat national rate, a legal minimum, a step scale or set per position. | By hand, yearly |
| **Currency conversion** | ECB euro reference rates, annual average | Script |
| **Tax & contributions** | The 2026 income tax and employee contribution rules of the 17 countries where a PhD can be a taxed job, worked out for each salary (single person, no children). Rules and sources are in `data/tax.yaml`. Untaxed stipends subtract only documented contributions (e.g. Polish pension contributions). | By hand, yearly |
| **Price level** | Eurostat price level index, EU average = 100 | Script |
| **Life satisfaction** | World Happiness Report (0–10), via Our World in Data | Script |
| **English** | Special Eurobarometer 540 (2023): people who say they can hold a conversation in English. UK: 2021 census. No comparable figure for Norway and Switzerland | By hand, when a new survey comes out |
| **PhD students from abroad** | Eurostat, share of all doctoral students | Script |
| **Climate** | ERA5 reanalysis via Open-Meteo: mean January/July temperature in the capital, last 10 years | Script (occasionally) |
| **Room prices in cities** | Rent reports, listing sites, university housing pages and guides, one per city. Each city page says which kind it is, because they are not like for like | By hand, yearly |
| **City residents' views, students** | Eurostat city statistics: the 2023 survey of residents (47 of the 104 cities) and students per 100 residents | Script |
| **City population** | Wikidata or Eurostat, whichever is newer | Script |
| **City weather and daylight** | ERA5 via Open-Meteo, as above; daylight on the shortest day is worked out from the latitude | Script (occasionally) |
| **Post-PhD stay** | European Migration Network comparison of national rules, plus national immigration sites | By hand |
| **Living costs** | Monthly range from the cheaper to the most expensive university city, from official university, national study-portal, EURAXESS or visa-authority budgets | By hand, every year or two |
| **Programme length & funders** | Higher-education laws, funder rules and university pages. Length is the nominal or funded length, not the average time to finish | By hand, every year or two |
| **Doctoral fees** | University fee pages and national portals, EU and non-EU, per year: the list price, and what a funded candidate normally pays | By hand, every year or two |

The full method, the per-country source list and a step-by-step refresh checklist are in **[docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)**.

**Known limitations**

- Pay varies a lot *within* a country (field, funder, contract percentage, city). One representative figure per country is a simplification; the overview text gives ranges where known.
- Net pay uses an average rate for a typical salary level, not your personal tax situation.
- Room prices come from different kinds of source: advertised rents, signed contracts, student housing or a rough guide. Treat gaps under about €100 between cities as a tie.
- City pages use the country's typical first-year pay (plus the London weighting in London). They don't know about local top-ups.
- Living costs are student-style budgets from official portals. An employed PhD renting their own place usually spends more.
- Fees are shown twice: the list price and what a funded candidate normally pays. The second depends on the funder and the university, so ask.
- Programme length is the nominal or funded length. Many people take longer (5.1 years on average in Germany).
- In some countries the documented pay simply doesn't cover living costs (Hungary's state scholarship, Poland's first-two-years minimum stipend). The site says so plainly.
- Language (how far you get with English alone) isn't modelled, so the site doesn't pretend to rank it.

**Always confirm the details with the university or funder before you sign anything.** If you spot something wrong, please [open an issue](https://github.com/kazulak/find-country-for-phd/issues). A correction with a source link is the most useful contribution this project can get.

## Keeping the data fresh

Once a year (ideally in October, after most pay rounds):

```bash
npm run data:refresh        # Eurostat, ECB, World Happiness Report → YAML + data/meta.yaml
npm run data:refresh-cities # Eurostat and Wikidata city figures, rents → EUR
npm run data:check-links    # are all cited pages still up?
# update the hand-researched pay figures (see docs/DATA_SOURCES.md), then:
npm run data:refresh        # converts the new local-currency amounts to EUR
npm run report              # what's still unsourced
npm run build && npm run test:e2e
```

## Tech

- [Astro](https://astro.build/) for static pages, with React for the three interactive tools (shortlist, budget and offers, compare). The map is plain SVG made of links, so it works without JavaScript; a small script adds the zoom.
- The data lives in **YAML**, one file per country and per city, validated against a **JSON Schema** with [AJV](https://ajv.js.org/) plus consistency rules (sources present, pay conversions consistent, shortfalls explained).
- There's no backend and no tracking, and the pages load nothing from other sites (fonts and flags are self-hosted). Shortlist answers are kept in the page address so you can share them; the passport and theme choice stay in your browser.
- Tested with **`node:test`** (data model and scoring) and **Playwright** (end-to-end, against the production build).
- Deployed to GitHub Pages by GitHub Actions. Every deploy (and every pull request) runs validation, unit tests, build verification and E2E tests first. Dependabot opens monthly update PRs for npm packages and Actions.

```text
data/countries/*.yaml      ← the canonical dataset (edit these)
data/cities/*.yaml         ← one file per city: rent and its source, universities, figures
data/transport.yaml        ← travel pass prices, by city
data/map.json              ← country outlines (made once by scripts/make-map.js)
data/apply.yaml            ← how to apply and closing dates, by country
data/fields.yaml           ← pay by field, where it is published
data/places.json           ← cities to pick as home (made once by scripts/make-places.js)
data/meta.yaml             ← provenance of the automated figures (written by data:refresh)
schemas/                   ← country and city schemas
lib/country-model.js       ← YAML → site data (net pay, labels, pros/cons)
lib/city-model.js          ← city YAML → site data
lib/score-engine.js        ← what is left over, shortlist ranking
lib/projection.js, map-view.js  ← map projection, zoom and label placement
scripts/                   ← validate, refresh, check links, build data, verify output, report
docs/DATA_SOURCES.md       ← method and yearly refresh guide
src/                       ← Astro pages, components and styles
tests/unit/                ← node:test unit tests
tests/e2e/                 ← Playwright tests
```

## Running it locally

Requires Node.js **22.12+**.

```bash
npm install
npm run dev          # compiles the data, then starts the dev server at http://localhost:4321/find-country-for-phd/
```

| Command | What it does |
| --- | --- |
| `npm run validate` | Schema + consistency checks for every country and city file. |
| `npm test` | Unit tests for the data model, shortlist ranking and map. |
| `npm run build` | Validate → test → compile data → build the site → verify `dist/`. |
| `npm run test:e2e` | Playwright tests against the built site (run `npm run build` first; first time: `npx playwright install chromium`). |
| `npm run data:refresh` | Pulls the automated figures (add `-- --dry-run` to preview, `-- --climate` to include temperatures). |
| `npm run data:refresh-cities` | The same for city figures (same two options). |
| `npm run data:count-rooms` | Prints the median room advert for cities where nobody publishes one. |
| `npm run data:check-links` | Checks every cited URL. |
| `npm run report` | Writes [`reports/data_report.md`](reports/data_report.md). |

## Contributing a correction

1. Edit the relevant file in `data/countries/` or `data/cities/` (e.g. `germany.yaml`, `munich.yaml`). For pay, change `stipend.local` and add or update the source in `sources:`. For a room, change `rent` and its `source`.
2. Run `npm run data:refresh` (or `npm run data:refresh-cities`), `npm run validate` and `npm test`.
3. Open a pull request with a link to your source.

## License

[MIT](LICENSE) © 2026 Tomasz Kazulak. Flags come from [country-flag-icons](https://gitlab.com/catamphetamine/country-flag-icons) (MIT, see `public/flags/LICENSE`); the fonts are Atkinson Hyperlegible Next and Bricolage Grotesque (SIL Open Font License); the map outlines are from [Natural Earth](https://www.naturalearthdata.com/) (public domain). The data compiles public information from the sources cited in each country file; please check those sources' own terms if you reuse their figures in bulk.
