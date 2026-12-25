# Data sources and the yearly refresh

This page explains where every number on the site comes from and how to bring the dataset up to date. The goal is that a refresh takes an afternoon, not a research project.

The canonical data lives in [`data/countries/*.yaml`](../data/countries/) (one file per country). Provenance of the automated figures is recorded in [`data/meta.yaml`](../data/meta.yaml), and each country file has a `sources:` list for everything researched by hand.

## At a glance

| Figure (YAML field) | Source | How it's updated |
| --- | --- | --- |
| Pay as published (`stipend.local`) | Official pay table, collective agreement or funder rules (per country, see below) | **Manual**, yearly |
| Pay in EUR (`stipend.amount_eur_per_year`) | Computed from `stipend.local` with the ECB annual average exchange rate | Automatic |
| Tax and contributions on salaries (`data/tax.yaml`) | Official rates, or PwC Tax Summaries where they are clearer, listed per country in the file | **Manual**, every January |
| Contributions on untaxed stipends (`stipend.deductions_percent`) | Funder or social-insurance rules (topic `deductions`) | **Manual** |
| Price level (`cost_of_living.index_relative_to_eu_average`) | [Eurostat `prc_ppp_ind`](https://ec.europa.eu/eurostat/databrowser/view/prc_ppp_ind/default/table): price level index, household final consumption, EU27 = 100 | Automatic |
| Food prices (`cost_of_living.food_index`, `food_index_year`) | [Eurostat `prc_ppp_ind`](https://ec.europa.eu/eurostat/databrowser/view/prc_ppp_ind/default/table): price level index, food and non-alcoholic drinks (`A0101`), EU27 = 100, latest year per country (UK 2020) | Automatic |
| Life satisfaction (`happiness_index`) | [World Happiness Report](https://worldhappiness.report/) Cantril ladder, via [Our World in Data](https://ourworldindata.org/grapher/happiness-cantril-ladder) | Automatic |
| English (`english_speakers_percent`) | [Special Eurobarometer 540](https://europa.eu/eurobarometer/api/deliverable/download/file?deliverableId=92141), annex table `D48.alllang`: mother tongue or able to have a conversation, by people's own account (2023). UK from the 2021 census. `null` for Norway and Switzerland, which the survey does not cover; EF's test scores are not used as a figure because people choose to take the test | **Manual**, about every ten years |
| PhD students from abroad (`phd_from_abroad_percent`, `_year`) | [Eurostat `educ_uoe_mobs03`](https://ec.europa.eu/eurostat/databrowser/view/educ_uoe_mobs03/default/table), ISCED 8, latest year per country (UK 2019, Netherlands 2021) | Automatic |
| Climate (`climate.average_temperature_*`) | [Open-Meteo historical API](https://open-meteo.com/en/docs/historical-weather-api) (ERA5 reanalysis): mean daily temperature in the capital, January and July, last 10 full years | Automatic, opt-in (`--climate`) |
| Post-PhD stay (`visa_and_work_rights.post_study_work_visa_duration_months`) | [EMN Inform 2022, Table 1](https://www.emn.lt/uploads/Products/product_1934/EMN_inform_international_researchers.2022.pdf), national immigration sites for non-EU countries and more generous national rules; [Directive (EU) 2016/801 Art. 25](https://eur-lex.europa.eu/eli/dir/2016/801/oj/eng) sets a 9-month minimum | **Manual** |
| Living costs as published (`cost_of_living.local`: low/high) | Official university, national study-portal, EURAXESS or visa-authority budgets: cheaper university city → most expensive one | **Manual**, every year or two |
| Living costs in EUR (`cost_of_living.low_eur_per_month`, `high_eur_per_month`, `estimated_monthly_expenses_eur` = midpoint) | Computed from `cost_of_living.local` with the ECB rate | Automatic |
| Doctoral fees (`tuition_fees`, EUR per year, EU and non-EU) | University fee pages and national portals. `eu_students…`/`non_eu_students…` is the list price: all mandatory fees for a full-time doctoral candidate (one-off fees spread over a four-year PhD). `funded` is what a candidate in the headline position normally pays, with a `basis` | **Manual**, every year or two |
| Typical duration (`phd_system.typical_duration_years`) | Higher-education laws, funder rules, university pages (topic `phd_system`): nominal or funded length, the midpoint where the law gives a range | **Manual**, every year or two |
| Main funders (`funding_availability.main_sources`) | Funder and ministry pages (topic `funding`) | **Manual**, every year or two |

`npm run report` writes [`reports/data_report.md`](../reports/data_report.md), which lists, per country, which topics still have no source. Use it as the to-do list.

## The rules behind the pay figure

So that countries are comparable, every `stipend.local` follows the same rules:

1. **First-year** pay for a typical funded PhD position. If there are tiers (Poland before/after the mid-term evaluation, Lithuania year 1 vs later), use the first tier and mention the later ones in `description`.
2. **Gross**, as published, in the **original currency** and period (`per: month` or `per: year`).
3. Include **guaranteed** annual extras through `payments_per_year`: Austria's 14 salaries (`14`), the Dutch 8% holiday allowance + 8.3% year-end bonus (`13.96`), Germany's TV-L annual payment of 46.47% (`12.4647`). Leave out discretionary bonuses.
4. Where pay is set per position rather than nationally (Cyprus, Malta, Norway, Switzerland), use the figure most universities advertise and say so in `description`.
5. If a funder publishes only a **net** amount (Belgium's FWO), store it with `deductions_percent: 0` and say so.
6. `description` must say what the number is: scheme, step and effective date. It is shown under the pay figure on the country page.
7. **Pay steps.** Where pay changes with the year of the PhD, a tier (Poland's mid-term evaluation) or a common contract variant (German 50/65/75/100% positions), list them in `stipend.steps` (`label`, `amount`, optional `note`). Use the same currency, period and `payments_per_year` as `stipend.local`; the **first step must be the headline figure** (validation checks this). The site converts each step proportionally to the EUR headline and shows them as the "Pay during the PhD" table, the net ranges in the country and comparison tables, and the pay-level picker on the budget page. When refreshing, update every step, not just the headline.
8. **Say how pay is set** in `stipend.pay_structure`: `steps` (rises by year or stage, or differs by contract), `flat_rate` (one national amount every year), `minimum_only` (a legal minimum employers can exceed) or `set_per_position` (no national rate). The country page words its explanation from this field.
9. **Taxed pay has no rate in the profile.** `lib/tax.js` works out tax and contributions for every step from `data/tax.yaml`. In a country whose headline is an untaxed scholarship, mark a taxed job with `is_taxable: true` on its step (Cyprus, Malta).

**Fees.** Everything that says "left over" (country table, shortlist, budget, comparison) uses the funded fee. The list price is shown next to it on the country and comparison pages, and the budget page can switch to it. If it is unclear who pays, say so in `funded.basis`.

**Living costs** follow the same idea: `cost_of_living.local` holds the monthly range for one person as published (low = a cheaper university city, high = the most expensive one, usually the capital), in the source's currency, with a `description` saying where each end comes from. `npm run data:refresh` converts it to EUR and sets the headline estimate to the midpoint. Prefer one source that gives both ends; otherwise combine two and say so. If an end has to be derived from listed costs (rent + food...), say that in the source's `note`.

`deductions_percent` for **untaxed** stipends is 0 unless contributions are deducted. Poland (pension and disability, 11.26%) and Italy (the holder's third of the INPS Gestione Separata rate, 11.68%) are examples where they are. Cite the source with `topic: deductions`.

If the pay doesn't cover the living-cost estimate, that is reported, not "fixed". The site automatically adds a plain warning to the country page and shows the shortfall in the country table, shortlist and budget. Never nudge a figure to make a country look liveable; if you know more (typical top-ups, side jobs), say so in `description`.

**Weaker sources are fine; hiding them is not.** A best-fit figure from a news report or a job ad beats no figure, as long as the `sources` entry says exactly where it comes from (and `note:` says what to double-check). Notes are shown on the country page.

## Tax rules

`data/tax.yaml` holds the numbers for one tax year and `lib/tax.js` one short function per country that applies them.

1. The person is **single, without children or church tax, and works the whole year**. What a country assumes beyond that (which city's tax, which pension fund) goes in `covers`, which the site shows.
2. Take off what an employee cannot avoid: income tax, social contributions, and the workplace pension where the job requires it (Germany, France, Netherlands, Norway, Switzerland). Private health insurance is a living cost, not a deduction.
3. Leave out reliefs that depend on the person (age, moving from abroad, commuting) and name the big ones in `covers`.
4. **Every January:** update the numbers and `year`, then check against a payroll calculator or official table. The published examples in `tests/unit/tax.test.js` say what was compared; replace them with the new year's.

Checked for 2026 against published payslips, calculators or tables (`tests/unit/tax.test.js`): Austria, Croatia, Estonia, Finland, Germany, Luxembourg, the Netherlands, Norway, Spain, Sweden and Switzerland. For Denmark only the higher tax bands were compared. Cyprus, France, Latvia, Malta and Slovenia rest on the rules alone: we found no published 2026 example to compare them with.

## Cities

`data/cities/*.yaml` holds one file per city. The rule is the same as for countries: a figure has a source or it is left out, and the page says "No data".

| Field | Source | How it's updated |
| --- | --- | --- |
| Room price (`rent`) | One source per city, cited in `rent.source` | **Manual**, yearly |
| Room price in EUR (`rent.low_eur`, `high_eur`, `eur_per_month` = midpoint) | Computed with the same ECB rate as pay | Automatic |
| Travel pass (`data/transport.yaml`) | The operator's or city's price page where we could read it, otherwise a news report or guide, cited per pass | **Manual**, every January |
| Population | [Wikidata](https://www.wikidata.org/) (`wikidata` id) or [Eurostat `urb_cpop1`](https://ec.europa.eu/eurostat/databrowser/view/urb_cpop1/default/table), whichever is newer | Automatic |
| Students per 100 residents | [Eurostat `urb_ceduc`](https://ec.europa.eu/eurostat/databrowser/view/urb_ceduc/default/table) (`eurostat_code`) | Automatic |
| What residents say (`survey`) | [Eurostat `urb_percep`](https://ec.europa.eu/eurostat/databrowser/view/urb_percep/default/table), 2023: share who agree, among those asked | Automatic; the survey runs every few years and covers about half of the cities |
| Temperatures (`climate`) | ERA5 via Open-Meteo, as for countries; capitals use the same figures as their country | Automatic, opt-in (`--climate`) |
| Daylight on the shortest day | Worked out from the latitude | Computed at build time |

**Rent rules.**

1. The figure is one **room in a shared flat**, per month. If a source only has whole flats, use the per-person share and say how in `description`.
2. `kind` says what sort of number it is: `listings` (advertised rents, usually above what sitting tenants pay), `contracts` (agreed rents, from contracts or a survey of tenants), `student_housing` or `estimate` (a guide's range). The page shows this next to the price.
3. `bills` is `included`, `excluded` or `unclear`. Do not guess.
4. `low` and `high` are equal for a single median or average. A single-number `estimate` needs a `note`.
5. **Counting adverts.** Where nobody publishes an average, `npm run data:count-rooms` prints the median of the adverts open that day (Geneva and Lausanne from Flatfox, Vilnius and Kaunas from Skelbiu.lt). At least 20 adverts, or the city stays an `estimate`. Only use sites that allow scripts; BoligPortal and kv.ee refuse them.
6. **Check a platform before trusting it.** Erasmus Play's averages are plausible where other evidence agrees (Riga, Thessaloniki, Helsinki, Ljubljana, Nicosia) and plainly wrong elsewhere (€1,730 for a room in Graz).
7. **Reports measure different things.** The MLP report (Aachen, Freiburg, Göttingen, Karlsruhe, Stuttgart, Tübingen) prices a model 20 m² room; for the five cities that also have a WG-Gesucht median it is about 5% higher. La Carte des Colocs (Grenoble, Montpellier, Strasbourg) blocks scripts, so its medians were read in search results; open the pages by hand. Tampere is the middle half of the shared-flat rents on TOAS's house pages.
8. Pay on a city page is the country's headline figure. `pay_step` points at another step where a city has its own rate (only the London weighting so far).

Refresh with `npm run data:refresh-cities` (`-- --dry-run` to preview, `-- --climate` for temperatures, about 9 minutes because of the free rate limit; a new city gets its temperatures without it).

**Travel passes.** `data/transport.yaml` has one entry per pass, with the cities it covers.

1. The price is what an **adult who lives in the city** pays for a month of local public transport. If you must register, pay tax there or hold a card to get it, say so in `condition`, with the price for everyone else.
2. Use the pass that covers the city itself. If the smallest one covers more (Germany, Eindhoven), use it and say so in `covers`.
3. Weekly and 28-day prices get `days`; the site turns them into a month of 365 / 12 days.
4. If a new price has been decided, use it and give its start date in `from`.
5. A public discount that ends is part of the price while it runs. Say when it ends in `note` (Oslo, Bergen, Madrid, Barcelona).
6. `reduced` is only for a lower price the source states with who gets it. The page tells readers to check that a PhD counts.
7. If sources do not agree and none is clearly right, leave the city out. That is why Leiden and Oxford have no figure.
8. **Every January:** go through all of them, as most fares change then. In 2027 also look in March (London) and May (Oslo and Bergen).

**Food prices** are a price level for the whole country, not a grocery bill. Nobody publishes a comparable figure per city, so we do not show one. Crowd-sourced sites are not used.

**Adding a city.** Copy a file, set `location`, `wikidata`, `universities` and `rent`, add the city to `data/transport.yaml`, and run the refresh, `npm run validate` and the build. The page, the map dot and the comparison follow from the file.

**Pay by field.** `data/fields.yaml` holds the two places where we found a published split. Germany: the government's answer to the Bundestag (paper 20/9939, 2022) counts DFG-funded PhD positions by contract size and field; the pay comes from Germany's own pay steps. ETH Zurich: the 2026 rate table and each department's doctoral rules. Check both yearly: DFG form 55.02 and ETH's salary page. Add another country only with a published figure, not a rule of thumb.

**How to apply.** `data/apply.yaml` has one entry per country: the usual way in, whether you need a supervisor first, and closing dates. Dates are examples from large universities and funders, copied from their own pages with the year. Never write an expected date: an old one stays until the new one is published, and the pages say so. A page that blocks scripts was read in search results and carries a note. Go through the dates every few months, and update `accessed` when you have read all of them again.

**Home cities.** `data/places.json` lists about 1,500 cities people can pick as home, from [Natural Earth](https://www.naturalearthdata.com/) (public domain, 1:10m populated places), made by `scripts/make-places.js`. Distances are straight lines between city centres, rounded to 10 km. There is no free, reliable source of travel times between all of them, so city pages link to Google Maps instead of guessing.

**The map.** `data/map.json` holds the country outlines from [Natural Earth](https://www.naturalearthdata.com/) (public domain, 1:50m), projected with `lib/projection.js`. It only needs `scripts/make-map.js` again if a country is added.

## Yearly refresh checklist

Do this once a year, ideally in **October**. Most pay tables change between January and October, and the UK, Swedish and Danish rates change in August to October.

1. **Automated figures**

   ```bash
   npm run data:refresh -- --dry-run   # preview what would change
   npm run data:refresh                # write it
   npm run data:refresh-cities         # population, students, survey, rents in EUR
   ```

   Every three to five years, add `--climate` to also refresh temperatures. It downloads ten years of daily weather for 30 cities and can hit Open-Meteo's free rate limit. The script waits and retries, but expect about 5 minutes.

2. **Check the links**

   ```bash
   npm run data:check-links
   ```

   Lines marked `CHECK IN A BROWSER` are sites that block scripts (403) or have certificate quirks. Open them by hand. `BROKEN` lines need a new source.

3. **Pay, country by country.** Open the `pay` source in each YAML file (the table below says what to look for). Update `stipend.local.amount`, its `description` and the source's `accessed` date. Then run `npm run data:refresh` again to convert to EUR. For untaxed stipends, check whether the contribution rate changed.

4. **Visa rules.** Check the `visa` sources, especially for countries in the news: the UK Graduate Route and anything that transposes the 2016/801 directive differently. The EMN table is from 2022, so a newer EMN report on international researchers or students should replace it when one appears.

   **Every year or two:** recheck the `living_costs` and `tuition` sources the same way (update `cost_of_living.local` and `tuition_fees`, then `npm run data:refresh`).

5. **Rents and travel passes, city by city.** Go through `data/transport.yaml` in January. For rents, open `rent.source` in each file in `data/cities/`, update the figures, the `description` and the `accessed` date, then run `npm run data:refresh-cities`. Several cities share one report (WG-Gesucht for Germany, Kamernet for the Netherlands, SpareRoom for the UK), so this goes faster than the number of files suggests.

6. **See what's left**

   ```bash
   npm run report
   ```

7. **Ship it**

   ```bash
   npm run validate && npm test && npm run build && npm run test:e2e
   ```

## Where to look, per country

| Country | Pay: what to check | Post-PhD stay |
| --- | --- | --- |
| Austria | Universitäten-KV salary table, group B1, at 30 h/week, 14×; payroll calculator for net | migration.gv.at (12) |
| Belgium | FWO PhD fellowship (net amount, 0 years seniority) | Immigration Office search year (12) |
| Bulgaria | Council of Ministers decree on doctoral scholarships (EUR since 2026) | EMN (9) |
| Croatia | Assistant coefficient (2.01) × public-sector salary base | EMN (12) |
| Cyprus | Cyprus University of Technology full PhD scholarship; KIOS and PHAETHON ads | EMN (12) |
| Czechia | Minimum doctoral income (1.2× minimum wage) | EMN (9) |
| Denmark | AC agreement PhD pay (Aarhus University pay sheet), pay scale 4 + PhD supplement | Study in Denmark, nyidanmark.dk (36) |
| Estonia | Junior research fellow minimum at Tartu, Tallinn University and TalTech | EMN (9) |
| Finland | University salary system, level 2 starting salary in current ads; levels 3 and 4 in the agreement | Migri (24) |
| France | Arrêté on the contrat doctoral minimum (Légifrance) | EMN (12) |
| Germany | TV-L E13 step 1 at 65% + Jahressonderzahlung | Make it in Germany (18) |
| Greece | HFRI doctoral scholarship call | EMN (12) |
| Hungary | State doctoral scholarship (government review due by 31 May 2027) | EMN (9) |
| Ireland | Research Ireland stipend | Irish Immigration, Stamp 1G (24) |
| Italy | MUR minimum scholarship + the yearly INPS Gestione Separata circular | National rule (12), not re-verified |
| Latvia | State funding per doctoral place (EUR 1,000 including employer contributions) ÷ 1.2359 | EMN (9) |
| Lithuania | Basic social benefit (BSI) value × 19 | EMN (12) |
| Luxembourg | University of Luxembourg doctoral researcher ads | Guichet.lu (12) |
| Malta | University of Malta PhD scholarship calls; Research Support Officer II rate as the salaried comparison | EMN (9) |
| Netherlands | CAO NU PhD scale, year 1, + 8% + 8.3% | EMN (12) |
| Norway | NTNU/UiO code 1017 ads (no central minimum since May 2026) | UDI (12) |
| Poland | Professor base salary × 37% (pre-evaluation); university top-ups | EMN (9) |
| Portugal | FCT doctoral scholarship (BD) allowance table | AIMA, art. 122 p (12) |
| Romania | Ministry order on scholarship amounts | Directive minimum (9) |
| Slovakia | Ministry doctoral scholarship (before the dissertation exam) | EMN (9) |
| Slovenia | Young researcher, grade 22 in the ministry's transitional pay calculator | EMN (9) |
| Spain | FPU call and Real Decreto 103/2019 minimum per contract year | Ley 14/2013 (24) |
| Sweden | Uppsala University local doctoral salary agreement, starting step | Migration Agency (18 for doctoral students) |
| Switzerland | SNSF minimum doctoral salary | SEM rule via ETH Zurich (6) |
| United Kingdom | UKRI minimum stipend (outside London) | Graduate Route (36 for PhDs) |

## Known gaps

Honest list of what is **not** properly sourced yet:

- **Living costs are student-style budgets.** Official portals budget for a student (often shared housing or a dormitory). An employed PhD renting their own flat usually spends more (Aarhus University: about EUR 1,950/month for an employed single PhD vs EUR 1,000 for a student). Sources also differ in what they include, and some ends are derived from listed component costs rather than stated totals (both ends for Bulgaria; the upper end for Estonia, Greece, Romania and Luxembourg); their source notes say so.
- **Room prices are not like for like.** Rent reports, listing sites, student housing and guide ranges measure different things. The weakest are the ones marked `estimate` (Bratislava, Bucharest, Cluj-Napoca, Copenhagen, Tallinn, Tartu and Valletta). Student housing prices (Linköping, Odense, Tampere and Turku, for example) are below what a private room costs, and employed PhD candidates may not be eligible.
- **Travel passes from second-hand sources.** Some operators' pages block scripts, so a few prices were read in search results, news reports or guides (Turku, Tallinn, Tartu, Riga, Rome, Athens, Lausanne, Leeds, Manchester, Cambridge and Edinburgh, for example). The city page names the source and says so. Riga may be out of date: some news sites report €35.
- **No survey for about half of the cities**, including Delft and Poznań.
- **Typical duration is not time to completion.** Real averages are longer and were only found for Germany (5.1 years).
- **Funded fees depend on the case.** UK universities and Irish funders may leave international candidates to pay the difference, and Malta's scholarships cover no fees; `funded.basis` says so.
- **Our own calculations.** Latvia's gross pay, Belgian pay in years 2-4 and Finnish pay after the first level are derived, and say so. Net pay is worked out from the tax rules, see above.
- **Pages that block scripts.** Some sources (Romania's 2026 scholarship order, the Danish and Belgian immigration sites, the University of Cyprus, uni.lu) could not be reopened automatically in December 2026. Check them by hand.
- **DAAD sites were offline** in December 2026 after a cyberattack; recheck the German portal links.
- **Changes to watch:** Bulgaria's scholarship (tied to the minimum wage), Poland's draft 2027 base salary, Austria's 2027 pay table, Italy's 2027 minimum.
- **One pay figure per country.** Real pay varies by field, funder, contract percentage and city. The site says so, and the overview text gives ranges where known.
- **Untaxed stipends with partial contributions** (Czechia's mixed stipend + salary, for example) are approximations.
- Fields that were unsourced and added little (required ECTS and the derived "structured/individual" label, academic calendar, language flags, student work-hour limits, a high/medium/low funding rating, hand-written climate labels) were removed in October 2026 rather than kept as guesses.
