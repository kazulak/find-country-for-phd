/**
 * Writes data/places.json, the cities people can pick as home: Natural Earth 1:10m populated
 * places (public domain), cut to capitals, cities over 500,000 and, in and around Europe,
 * cities over 100,000. The cities on this site are added if they are missing.
 * It rarely changes, so the result is committed.
 *
 * Usage: node scripts/make-places.js [path to a downloaded ne_10m_populated_places_simple.geojson]
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as yaml from 'js-yaml';
import { distanceKm } from '../lib/distance.js';

const SOURCE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_populated_places_simple.geojson';
const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data');
const load = (dir) => fs.readdirSync(path.join(dataDir, dir)).filter((f) => f.endsWith('.yaml'))
  .map((f) => yaml.load(fs.readFileSync(path.join(dataDir, dir, f), 'utf8')));

const world = JSON.parse(process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') : await (await fetch(SOURCE)).text());
const inEurope = (p) => p.latitude > 34 && p.latitude < 72 && p.longitude > -25 && p.longitude < 45;
const NAMES = { 'United States of America': 'United States', Czechia: 'Czech Republic', 'Republic of Serbia': 'Serbia' };
const chosen = world.features.map((f) => f.properties)
  .filter((p) => p.adm0cap || p.pop_max >= 500_000 || (inEurope(p) && p.pop_max >= 100_000))
  .sort((a, b) => b.pop_max - a.pop_max)
  .map((p) => ({ name: p.name, country: NAMES[p.adm0name] ?? p.adm0name, region: p.adm1name, lat: p.latitude, lon: p.longitude }));

// Our own cities keep our spelling and coordinates
const countries = Object.fromEntries(load('countries').map((c) => [c.id, c.name]));
const ours = load('cities').map((c) => ({ name: c.name, country: countries[c.country], lat: c.location.lat, lon: c.location.lon }));
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').toLowerCase();
const isOurs = (p) => ours.some((c) => distanceKm(c, p) < 30 && (plain(c.name) === plain(p.name) || distanceKm(c, p) < 8));
const all = [...ours, ...chosen.filter((p) => !isOurs(p))];

const key = (p) => `${p.name}|${p.country}`;
const twice = new Set(all.map(key).filter((k, i, keys) => keys.indexOf(k) !== i));
const seen = new Set();
const places = all.map((p) => [twice.has(key(p)) && p.region ? `${p.name} (${p.region})` : p.name, p.country, Number(p.lat.toFixed(2)), Number(p.lon.toFixed(2))])
  .filter(([name, country]) => { const k = `${name}|${country}`; if (seen.has(k)) return false; seen.add(k); return true; })
  .sort((a, b) => a[0].localeCompare(b[0], 'en') || a[1].localeCompare(b[1], 'en'));

const outPath = path.join(dataDir, 'places.json');
fs.writeFileSync(outPath, `[\n${places.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`, 'utf8');
console.log(`Wrote data/places.json: ${places.length} places, ${Math.round(fs.statSync(outPath).size / 1024)} kB`);
