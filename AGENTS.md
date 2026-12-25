# Agent Developer Guidelines (`AGENTS.md`)

Welcome, Agent. You are tasked with contributing code, data, or tests to the **European PhD Country Match Platform**. To maintain the reliability, accessibility, and simplicity of the product, you must strictly follow these instructions.

---

## 1. Project Purpose & Architecture
* **Purpose**: Helps prospective PhD candidates compare European destinations using clean, objective facts (funding structures, net salaries, cost of living, visa complexity).
* **Architecture**: Astro + React static site.
  * Canonical country data is maintained in YAML format under [data/countries/](data/countries/).
  * At build time, `scripts/build.js` compiles the YAML files (via `lib/country-model.js`) into `public/data/countries.json`, which Astro bundles and also publishes to `dist/data/`. Every derived label (pros, cons, price level) must be traceable to a YAML field.
  * Cities work the same way: `data/cities/*.yaml` → `lib/city-model.js` → `public/data/cities.json` → `/cities/[id]/`. A city figure without a source is left out and shown as "No data". Country outlines are in `data/map.json` (made by `scripts/make-map.js`).
  * Travel pass prices are in `data/transport.yaml` (`lib/transport-model.js`), one entry per pass. A price needs a source, and who can get it goes in `condition`.
  * Take-home pay comes from the tax rules in `data/tax.yaml`, applied by `lib/tax.js` at build time and in the browser on the offers page. Never put a tax number in the code, and check a changed rule against a published payslip or official table (`tests/unit/tax.test.js`).
  * The map on the home page is SVG made of plain links (`#germany` panels, city pages). Zooming and colouring are extras on top; it must keep working without JavaScript.
  * Dynamic, serverless country detail routes are generated statically at `/find-country-for-phd/countries/[id]/` using Astro pages.
  * The tools are real pages too: `/` (map and country table), `/cities/`, `/shortlist/`, `/budget/`, `/budget/offers/`, `/compare/`, `/compare/cities/`, `/fields/` and `/apply/`. Do not turn them back into JavaScript tabs. Shared state is the passport setting (`src/lib/passport.ts`), the optional home city (`src/lib/home.ts`) and the page address.
  * Colour carries data only: blue for money left over, orange for a shortfall (tokens in `src/styles/global.css`). Map ramps must stay in one hue, step evenly and keep 2:1 contrast with the page at their faintest.
  * Base URL is `/find-country-for-phd/` (for GitHub Pages deployment compatibility). All relative links MUST include this prefix.

---

## 2. Core Rules & Constraints

### 🚫 Forbidden Shortcuts (Strictly Prohibited)
* **Do not use client-side JavaScript click simulation for core page navigation.** All country details must be standard, crawler-indexable static HTML links.
* **Do not use untrusted `innerHTML` interpolation** without strict encoding to avoid HTML injection risks.
* **Do not lock body scrolling (`overflow: hidden`)** or mutate window/document layouts in ways that can freeze the page.
* **Do not use glassmorphism, glow filters, animated gradients, or excessive decorative hover translations.** Maintain a light, flat, research-focused design.
* **Do not disable any failing unit or end-to-end tests.** If a test fails, you must repair the root cause, not silence the test runner.
* **Do not hardcode aggregate stats** (e.g. system counts or peak stipends) in the UI templates. All summaries must be derived dynamically from the canonical country dataset.

---

## 3. Measurable Definition of Done (DoD)
A task is complete only when:
1. **Schema Validation Passes**: `npm run validate` runs successfully with no warnings.
2. **Consistency Rules Pass**: Every profile cites `pay` and `visa` sources and its EUR pay matches its `stipend.local` figure. Report the data as it is: pay that does not cover living costs is shown to users, never adjusted to pass a check. See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).
3. **Core Unit Tests Pass**: `npm run test` executes successfully.
4. **End-to-End Tests Pass**: `npm run test:e2e` completes with zero errors on Chromium.
5. **Dynamic Routes Verified**: One static route per country and city YAML file compiles successfully during `npm run build`.
6. **Accessibility Conformity**: Meets WCAG 2.2 AA standards (semantic structure, keyboard focus outlines present, contrast meets ratio requirements, zero empty headers).
7. **No Console Errors**: The page runs in standard preview with zero uncaught browser-level exceptions or console failures.

---

## 4. Execution Loops & Quality Gates
Every contribution must run through the following pipeline before merging:
1. **Validation**: `npm run validate`
2. **Unit Testing**: `npm run test`
3. **Build**: `npm run build`
4. **Browser E2E Testing**: `npm run test:e2e`
