import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as yaml from 'js-yaml';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { rentEur } from '../lib/city-model.js';
import { TAXED_COUNTRIES, taxProblems } from '../lib/tax.js';
import { applyProblems } from '../lib/apply-model.js';
import { transportProblems } from '../lib/transport-model.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.join(__dirname, '../schemas/country.schema.json');
const countriesDir = path.join(__dirname, '../data/countries');
const citiesDir = path.join(__dirname, '../data/cities');
const citySchemaPath = path.join(__dirname, '../schemas/city.schema.json');
const metaPath = path.join(__dirname, '../data/meta.yaml');

function validate() {
  console.log('Starting validation of country data...');

  // Load Schema
  if (!fs.existsSync(schemaPath)) {
    console.error(`Schema file not found at: ${schemaPath}`);
    process.exit(1);
  }
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));

  // Initialize AJV
  const ajv = new Ajv({ allErrors: true, allowUnionTypes: true });
  addFormats(ajv);
  const validateFn = ajv.compile(schema);

  // Read Countries
  if (!fs.existsSync(countriesDir)) {
    console.error(`Countries directory not found at: ${countriesDir}`);
    process.exit(1);
  }

  const files = fs.readdirSync(countriesDir).filter(file => file.endsWith('.yaml') || file.endsWith('.yml'));
  if (files.length === 0) {
    console.error('No country YAML files found to validate.');
    process.exit(1);
  }

  // ECB rates saved by the last `npm run data:refresh`, so conversions can be checked offline.
  const rates = { EUR: 1, ...yaml.load(fs.readFileSync(metaPath, 'utf8')).automated_sources.exchange_rates.rates };

  let hasErrors = false;

  for (const file of files) {
    const filePath = path.join(countriesDir, file);
    let fileHasErrors = false;
    const fail = (msg) => { console.error(msg); fileHasErrors = true; hasErrors = true; };
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      const data = yaml.load(content);

      // Validate ID matches filename (without extension)
      const expectedId = path.basename(file, path.extname(file));
      if (data.id !== expectedId) {
        fail(`[ERROR] File "${file}": 'id' field "${data.id}" does not match filename "${expectedId}"`);
      }

      const valid = validateFn(data);
      if (!valid) {
        fail(`[ERROR] File "${file}" failed schema validation:`);
        validateFn.errors.forEach(err => {
          console.error(`  - Path: "${err.instancePath}" | Message: ${err.message} | Params: ${JSON.stringify(err.params)}`);
        });
      } else {
        // Run automated consistency rules. Pay that doesn't cover living costs is not an
        // error: it's a fact the site reports (see lib/country-model.js).
        const topics = new Set((data.sources || []).map(s => s.topic));
        for (const required of ['pay', 'visa']) {
          if (!topics.has(required)) fail(`[ERROR] File "${file}": no source with topic "${required}".`);
        }

        // Pay in EUR must equal the published amount at the saved exchange rate.
        const local = data.stipend.local;
        if (local) {
          const perYear = local.amount * (local.per === 'month' ? (local.payments_per_year ?? 12) : 1);
          const expected = Math.round(perYear / rates[local.currency] / 100) * 100;
          if (expected !== data.stipend.amount_eur_per_year) {
            fail(`[ERROR] File "${file}": amount_eur_per_year (${data.stipend.amount_eur_per_year}) does not match stipend.local (${expected}). Run \`npm run data:refresh\`.`);
          }
        }

        const steps = data.stipend.steps;
        const structure = data.stipend.pay_structure;
        if ((structure === 'steps') && !steps) fail(`[ERROR] File "${file}": pay_structure is "steps" but stipend.steps is missing.`);
        if ((structure === 'flat_rate') && steps) fail(`[ERROR] File "${file}": pay_structure is "flat_rate" but stipend.steps lists different amounts.`);
        const flatRate = data.stipend.deductions_percent;
        if (steps?.[0].is_taxable !== undefined) fail(`[ERROR] File "${file}": the first step uses stipend.is_taxable; remove its own.`);
        if (data.stipend.is_taxable === (flatRate !== undefined)) fail(`[ERROR] File "${file}": taxed pay uses data/tax.yaml, so only an untaxed stipend has deductions_percent.`);
        if ((data.stipend.is_taxable || steps?.some((s) => s.is_taxable)) && !TAXED_COUNTRIES.includes(data.id)) fail(`[ERROR] File "${file}": taxed pay needs rules in data/tax.yaml.`);
        const fees = data.tuition_fees;
        if (fees.funded.eu_eur_per_year > fees.eu_students_eur_per_year || fees.funded.non_eu_eur_per_year > fees.non_eu_students_eur_per_year) {
          fail(`[ERROR] File "${file}": a funded candidate cannot pay more than the list fee.`);
        }
        if (steps && local && steps[0].amount !== local.amount) {
          fail(`[ERROR] File "${file}": the first stipend step (${steps[0].amount}) must equal stipend.local.amount (${local.amount}).`);
        }

        const cost = data.cost_of_living;
        if (cost.local.low > cost.local.high) {
          fail(`[ERROR] File "${file}": cost_of_living.local.low is above high.`);
        }
        const costEur = (v) => (cost.local.currency === 'EUR' ? v : Math.round(v / rates[cost.local.currency] / 10) * 10);
        const [low, high] = [costEur(cost.local.low), costEur(cost.local.high)];
        if (low !== cost.low_eur_per_month || high !== cost.high_eur_per_month
          || Math.round((low + high) / 2 / 10) * 10 !== cost.estimated_monthly_expenses_eur) {
          fail(`[ERROR] File "${file}": cost_of_living EUR figures do not match cost_of_living.local. Run \`npm run data:refresh\`.`);
        }
        if (flatRate > 0 && !topics.has('deductions')) {
          fail(`[ERROR] File "${file}": deductions_percent needs a source with topic "deductions".`);
        }
        for (const required of ['living_costs', 'tuition', 'phd_system', 'funding']) {
          if (!topics.has(required)) fail(`[ERROR] File "${file}": no source with topic "${required}".`);
        }

        if (!data.contact_portals || data.contact_portals.length === 0) {
          fail(`[ERROR] File "${file}": Profile contains no source URLs or reference portals.`);
        }

        if (!data.description || !data.description.overview) {
          fail(`[ERROR] File "${file}": Profile is missing the description overview text.`);
        }

        if (!fileHasErrors) {
          console.log(`[OK] File "${file}" is valid and passes all consistency rules.`);
        }
      }
    } catch (e) {
      fail(`[ERROR] File "${file}" failed to parse or read: ${e.message}`);
    }
  }

  // Cities
  const validateCity = ajv.compile(JSON.parse(fs.readFileSync(citySchemaPath, 'utf8')));
  const countryIds = new Set(files.map((f) => path.basename(f, path.extname(f))));
  const covered = new Set();
  const cityFiles = fs.readdirSync(citiesDir).filter((f) => f.endsWith('.yaml'));
  for (const file of cityFiles) {
    const problems = [];
    const city = yaml.load(fs.readFileSync(path.join(citiesDir, file), 'utf8'));
    if (city.id !== path.basename(file, '.yaml')) problems.push(`'id' "${city.id}" does not match the filename`);
    if (!countryIds.has(city.country)) problems.push(`unknown country "${city.country}"`);
    covered.add(city.country);
    if (!validateCity(city)) {
      problems.push(...validateCity.errors.map((e) => `${e.instancePath || '/'} ${e.message}`));
    } else {
      const { rent } = city;
      if (rent.low > rent.high) problems.push('rent.low is above rent.high');
      if (rent.kind === 'estimate' && rent.low === rent.high && !rent.note) problems.push('a single-number estimate needs a rent.note saying what it is');
      const expected = rentEur(rent, rates);
      for (const [key, value] of Object.entries(expected)) {
        if (rent[key] !== value) problems.push(`rent.${key} is ${rent[key]}, expected ${value}. Run \`npm run data:refresh-cities\``);
      }
    }
    if (problems.length) { hasErrors = true; problems.forEach((p) => console.error(`[ERROR] City "${file}": ${p}.`)); }
  }
  for (const id of countryIds) {
    if (!covered.has(id)) { hasErrors = true; console.error(`[ERROR] No city in data/cities/ for ${id}.`); }
  }
  if (!hasErrors) console.log(`[OK] ${cityFiles.length} cities are valid.`);

  // Tax rules
  const tax = yaml.load(fs.readFileSync(path.join(__dirname, '../data/tax.yaml'), 'utf8'));
  for (const problem of taxProblems(tax)) { hasErrors = true; console.error(`[ERROR] tax.yaml: ${problem}.`); }

  // Travel passes
  const transport = yaml.load(fs.readFileSync(path.join(__dirname, '../data/transport.yaml'), 'utf8'));
  for (const problem of transportProblems(transport, cityFiles.map((f) => path.basename(f, '.yaml')), rates)) {
    hasErrors = true;
    console.error(`[ERROR] transport.yaml: ${problem}.`);
  }

  // How to apply
  const apply = yaml.load(fs.readFileSync(path.join(__dirname, '../data/apply.yaml'), 'utf8'));
  for (const problem of applyProblems(apply, [...countryIds])) { hasErrors = true; console.error(`[ERROR] apply.yaml: ${problem}.`); }

  if (hasErrors) {
    console.error('\nValidation failed! Please fix the errors listed above.');
    process.exit(1);
  } else {
    console.log('\nAll country and city files successfully validated against the schema!');
    process.exit(0);
  }
}

validate();
