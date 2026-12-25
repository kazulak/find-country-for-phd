/**
 * Refreshes the city figures that come from open data. Room rents and universities are
 * researched by hand (see docs/DATA_SOURCES.md); this script only converts rents to euros.
 *
 *   population       Wikidata or Eurostat urb_cpop1, whichever is newer
 *   students         Eurostat urb_ceduc (TE1026V, students in higher education) and urb_cpop1
 *                    for the same area and year, so the share compares like with like
 *   survey           Eurostat urb_percep, the 2023 survey of residents (share who agree)
 *   climate          Open-Meteo ERA5, mean January and July temperature over 10 full years;
 *                    a new city gets its temperatures without the option below
 *   rent in euros    ECB rates already saved in data/meta.yaml by `npm run data:refresh`
 *
 * Usage: npm run data:refresh-cities
 *        npm run data:refresh-cities -- --dry-run    (show what would change, write nothing)
 *        npm run data:refresh-cities -- --climate    (also refresh temperatures, about 9 minutes)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as yaml from 'js-yaml';
import { getJson, sleep } from './http.js';
import { rentEur } from '../lib/city-model.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const citiesDir = path.join(__dirname, '../data/cities');
const metaPath = path.join(__dirname, '../data/meta.yaml');
const dryRun = process.argv.includes('--dry-run');
const withClimate = process.argv.includes('--climate');
const lastFullYear = new Date().getUTCFullYear() - 1;

const EUROSTAT = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data';
const SURVEY_YEAR = '2023';
// "Strongly" and "somewhat" agree are separate codes; the site shows their sum.
const SURVEY = {
  satisfied: ['PS3360V', 'PS3361V'],
  housing: ['PS2032V', 'PS2033V'],
  safe_at_night: ['PS3514V', 'PS3515V'],
  newcomers: ['PS3538V'],
};

/** Reads one JSON-stat table: at({dim: code, ...}) returns the value or null. */
function reader(data) {
  const strides = data.id.map((_, i) => data.size.slice(i + 1).reduce((a, b) => a * b, 1));
  const index = (dim, code) => data.dimension[dim].category.index[code];
  return {
    label: (city) => data.dimension.cities.category.label[city],
    years: Object.keys(data.dimension.time.category.index).sort().reverse(),
    at(coords) {
      let position = 0;
      for (const [i, dim] of data.id.entries()) {
        const at = coords[dim] === undefined ? 0 : index(dim, coords[dim]);
        if (at === undefined) return null;
        position += at * strides[i];
      }
      return data.value[position] ?? null;
    },
  };
}

/** Latest dated population of each city (deprecated statements ignored). */
async function fetchWikidataPopulation(ids) {
  const query = `SELECT ?c ?pop ?date WHERE { VALUES ?c { ${ids.map((q) => `wd:${q}`).join(' ')} }
    ?c p:P1082 ?s. ?s ps:P1082 ?pop; pq:P585 ?date; wikibase:rank ?r. FILTER(?r != wikibase:DeprecatedRank) }`;
  const { results } = await getJson(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`,
    { headers: { 'User-Agent': 'city-data-refresh/1.0 (static site build)' } });
  const latest = {};
  for (const row of results.bindings) {
    const id = row.c.value.split('/').pop();
    const date = row.date.value;
    if (!latest[id] || date > latest[id].date) latest[id] = { date, value: Number(row.pop.value) };
  }
  return latest;
}

/** Only the January and July days are requested, 20 cities at a time, to stay inside the free tier. */
async function fetchClimate(cities) {
  const result = {};
  for (let i = 0; i < cities.length; i += 20) {
    const batch = cities.slice(i, i + 20);
    const days = batch.map(() => ({ '01': [], '07': [] }));
    const coords = `latitude=${batch.map((c) => c.location.lat)}&longitude=${batch.map((c) => c.location.lon)}`;
    for (let year = lastFullYear - 9; year <= lastFullYear; year++) {
      for (const month of ['01', '07']) {
        const answer = await getJson(`https://archive-api.open-meteo.com/v1/archive?${coords}`
          + `&start_date=${year}-${month}-01&end_date=${year}-${month}-31&daily=temperature_2m_mean&timezone=UTC`);
        [answer].flat().forEach((d, n) => days[n][month].push(...d.daily.temperature_2m_mean.filter((v) => v !== null)));
        await sleep(4600); // 20 cities x 31 days counts as about 45 of the 600 calls a minute
      }
    }
    const mean = (a) => Math.round(a.reduce((x, y) => x + y, 0) / a.length) + 0; // + 0 turns -0 into 0
    batch.forEach((c, n) => { result[c.id] = { january_c: mean(days[n]['01']), july_c: mean(days[n]['07']) }; });
    console.log(`  climate: ${Math.min(i + 20, cities.length)} of ${cities.length} cities`);
  }
  return result;
}

async function main() {
  const meta = yaml.load(fs.readFileSync(metaPath, 'utf8'));
  const { rates } = meta.automated_sources.exchange_rates;
  const files = fs.readdirSync(citiesDir).filter((f) => f.endsWith('.yaml'));
  const cities = files.map((f) => yaml.load(fs.readFileSync(path.join(citiesDir, f), 'utf8')));

  console.log('Fetching population, students and the residents survey ...');
  const surveyCodes = Object.values(SURVEY).flat().map((c) => `&indic_ur=${c}`).join('');
  const [wikidata, population, students, survey] = await Promise.all([
    fetchWikidataPopulation(cities.map((c) => c.wikidata)),
    getJson(`${EUROSTAT}/urb_cpop1?format=JSON&lang=EN&indic_ur=DE1001V&sinceTimePeriod=2018`).then(reader),
    getJson(`${EUROSTAT}/urb_ceduc?format=JSON&lang=EN&indic_ur=TE1026V&sinceTimePeriod=2018`).then(reader),
    getJson(`${EUROSTAT}/urb_percep?format=JSON&lang=EN&time=${SURVEY_YEAR}${surveyCodes}`).then(reader),
  ]);
  const climate = await fetchClimate(withClimate ? cities : cities.filter((c) => !c.climate));

  let changed = 0;
  cities.forEach((city, i) => {
    const before = JSON.stringify(city);
    const code = city.eurostat_code;

    Object.assign(city.rent, rentEur(city.rent, rates));

    // "Greater city" areas cover the suburbs too, so they only stand in where the page says so.
    const greater = code && /greater/i.test(population.label(code) ?? '');
    const year = code && population.years.find((y) => population.at({ cities: code, time: y }) !== null);
    const eurostat = year && { value: population.at({ cities: code, time: year }), year: Number(year) };
    const wiki = wikidata[city.wikidata] && { value: wikidata[city.wikidata].value, year: Number(wikidata[city.wikidata].date.slice(0, 4)) };
    if (!city.population?.area) {
      city.population = eurostat && !greater && (!wiki || eurostat.year > wiki.year)
        ? { ...eurostat, source: 'Eurostat' }
        : { ...wiki, source: 'Wikidata' };
    } else {
      Object.assign(city.population, eurostat, { source: 'Eurostat' });
    }

    const both = code && students.years.find((y) => students.at({ cities: code, time: y }) !== null && population.at({ cities: code, time: y }) !== null);
    if (both) {
      const count = students.at({ cities: code, time: both });
      city.students = {
        value: Math.round(count),
        per_100_residents: Math.round((count / population.at({ cities: code, time: both })) * 100),
        year: Number(both),
        area: greater ? 'greater city' : 'city',
      };
    } else city.students = null;

    const answers = Object.entries(SURVEY).map(([key, codes]) => {
      const values = codes.map((c) => (code ? survey.at({ indic_ur: c, cities: code, time: SURVEY_YEAR }) : null));
      return [key, values.includes(null) ? null : Math.round(values.reduce((a, b) => a + b, 0))];
    });
    city.survey = answers.every(([, v]) => v !== null) ? Object.fromEntries(answers) : null;

    if (climate[city.id]) city.climate = climate[city.id];
    if (JSON.stringify(city) !== before) { changed++; console.log(`  changed: ${city.id}`); }
    if (!dryRun) fs.writeFileSync(path.join(citiesDir, files[i]), yaml.dump(city, { lineWidth: 140 }), 'utf8');
  });

  const period = `${lastFullYear - 9}–${lastFullYear}`;
  meta.cities = {
    refreshed: new Date().toISOString().slice(0, 10),
    population: { source: 'Wikidata or Eurostat (urb_cpop1), whichever is newer', url: 'https://ec.europa.eu/eurostat/databrowser/view/urb_cpop1/default/table' },
    students: { source: 'Eurostat, urb_ceduc: students in higher education per 100 residents', url: 'https://ec.europa.eu/eurostat/databrowser/view/urb_ceduc/default/table' },
    survey: { source: 'Eurostat, urb_percep: survey of residents, share who agree', year: Number(SURVEY_YEAR), url: 'https://ec.europa.eu/eurostat/databrowser/view/urb_percep/default/table' },
    climate: {
      source: 'Open-Meteo historical weather API (ERA5 reanalysis): mean daily temperature, January and July',
      period: withClimate ? period : meta.cities?.climate?.period ?? 'not refreshed yet',
      url: 'https://open-meteo.com/en/docs/historical-weather-api',
    },
  };
  console.log(`${changed} of ${cities.length} cities changed.`);
  if (dryRun) { console.log('Dry run: nothing written.'); return; }
  const comments = fs.readFileSync(metaPath, 'utf8').split('\n').filter((l) => l.startsWith('#')).join('\n');
  fs.writeFileSync(metaPath, `${comments}\n${yaml.dump(meta, { lineWidth: 120 })}`, 'utf8');
}

main().catch((err) => {
  console.error(`Refresh failed: ${err.message}`);
  process.exit(1);
});
