import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as yaml from 'js-yaml';
import { toFlatCountry } from '../lib/country-model.js';
import { toFlatCity } from '../lib/city-model.js';
import { toPasses } from '../lib/transport-model.js';
import { toFieldPay } from '../lib/field-pay.js';
import { taxProblems } from '../lib/tax.js';
import { toApply } from '../lib/apply-model.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const countriesDir = path.join(__dirname, '../data/countries');
const citiesDir = path.join(__dirname, '../data/cities');
const publicDataDir = path.join(__dirname, '../public/data');
const metaPath = path.join(__dirname, '../data/meta.yaml');

// Compiles data/countries/*.yaml and data/cities/*.yaml into public/data/*.json. Astro
// imports those files at build time and also copies them into dist/, so the dataset is
// published as plain JSON next to the site.
function runBuild() {
  if (!fs.existsSync(countriesDir)) {
    console.error(`Countries directory not found at: ${countriesDir}`);
    process.exit(1);
  }

  const tax = yaml.load(fs.readFileSync(path.join(__dirname, '../data/tax.yaml'), 'utf8'));
  const problems = taxProblems(tax);
  if (problems.length) {
    console.error(`Error in tax.yaml: ${problems.join('; ')}`);
    process.exit(1);
  }

  const files = fs.readdirSync(countriesDir).filter(file => file.endsWith('.yaml') || file.endsWith('.yml'));
  const countries = files.map(file => {
    try {
      return toFlatCountry(yaml.load(fs.readFileSync(path.join(countriesDir, file), 'utf8')), tax);
    } catch (e) {
      console.error(`Error loading ${file}:`, e.message);
      process.exit(1);
    }
  });

  fs.mkdirSync(publicDataDir, { recursive: true });
  const outPath = path.join(publicDataDir, 'countries.json');
  fs.writeFileSync(outPath, JSON.stringify(countries, null, 2) + '\n', 'utf8');
  console.log(`Compiled ${countries.length} countries to ${path.relative(process.cwd(), outPath)}`);

  // The offers page works out tax in the browser, so it needs the rules too
  fs.writeFileSync(path.join(publicDataDir, 'tax.json'), JSON.stringify(tax, null, 2) + '\n', 'utf8');

  const byId = Object.fromEntries(countries.map((c) => [c.id, c]));
  const rates = yaml.load(fs.readFileSync(metaPath, 'utf8')).automated_sources.exchange_rates.rates;
  const passes = toPasses(yaml.load(fs.readFileSync(path.join(__dirname, '../data/transport.yaml'), 'utf8')), rates);
  const cities = fs.readdirSync(citiesDir).filter((f) => f.endsWith('.yaml')).map((file) => {
    try {
      const data = yaml.load(fs.readFileSync(path.join(citiesDir, file), 'utf8'));
      return toFlatCity(data, byId[data.country], passes[data.id]);
    } catch (e) {
      console.error(`Error loading ${file}:`, e.message);
      process.exit(1);
    }
  });
  fs.writeFileSync(path.join(publicDataDir, 'cities.json'), JSON.stringify(cities, null, 2) + '\n', 'utf8');
  console.log(`Compiled ${cities.length} cities to public/data/cities.json`);

  const fields = toFieldPay(yaml.load(fs.readFileSync(path.join(__dirname, '../data/fields.yaml'), 'utf8')), byId);
  fs.writeFileSync(path.join(publicDataDir, 'fields.json'), JSON.stringify(fields, null, 2) + '\n', 'utf8');

  const apply = toApply(yaml.load(fs.readFileSync(path.join(__dirname, '../data/apply.yaml'), 'utf8')), Object.keys(byId));
  fs.writeFileSync(path.join(publicDataDir, 'apply.json'), JSON.stringify(apply, null, 2) + '\n', 'utf8');

  // Home cities for the distance figures, downloaded only when someone picks one
  fs.copyFileSync(path.join(__dirname, '../data/places.json'), path.join(publicDataDir, 'places.json'));

  // Provenance of the automated figures (written by `npm run data:refresh`).
  const meta = fs.existsSync(metaPath) ? yaml.load(fs.readFileSync(metaPath, 'utf8')) : { refreshed: null, automated_sources: {} };
  fs.writeFileSync(path.join(publicDataDir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
}

runBuild();
