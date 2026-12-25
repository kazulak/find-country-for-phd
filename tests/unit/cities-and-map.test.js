import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as yaml from 'js-yaml';
import { toFlatCountry } from '../../lib/country-model.js';
import { rentEur, shortestDayHours, toFlatCity } from '../../lib/city-model.js';
import { distanceKm, roundKm } from '../../lib/distance.js';
import { leftAfterRoom } from '../../lib/score-engine.js';
import { project, MAP_WIDTH, MAP_HEIGHT } from '../../lib/projection.js';
import { FULL_VIEW, placeLabels, spreadOut, viewFor } from '../../lib/map-view.js';

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../data');
const load = (dir) => fs.readdirSync(path.join(dataDir, dir)).filter((f) => f.endsWith('.yaml'))
  .map((f) => yaml.load(fs.readFileSync(path.join(dataDir, dir, f), 'utf8')));
const tax = yaml.load(fs.readFileSync(new URL('../../data/tax.yaml', import.meta.url), 'utf8'));
const countries = Object.fromEntries(load('countries').map((d) => [d.id, toFlatCountry(d, tax)]));
const raw = Object.fromEntries(load('cities').map((d) => [d.id, d]));
const cities = Object.fromEntries(Object.values(raw).map((d) => [d.id, toFlatCity(d, countries[d.country])]));
const map = JSON.parse(fs.readFileSync(path.join(dataDir, 'map.json'), 'utf8'));

describe('city model', () => {
  test('converts rents at the saved rate and takes the middle of a range', () => {
    assert.deepEqual(rentEur({ low: 850, high: 850, currency: 'EUR' }, {}), { low_eur: 850, high_eur: 850, eur_per_month: 850 });
    assert.deepEqual(rentEur({ low: 1000, high: 1500, currency: 'PLN' }, { PLN: 4 }), { low_eur: 250, high_eur: 380, eur_per_month: 320 });
  });

  test('uses the pay of the country, and the London weighting only in London', () => {
    assert.equal(cities.munich.netIncome, countries.germany.netIncome);
    assert.equal(cities.oxford.netIncome, countries.united_kingdom.netIncome);
    const weighted = countries.united_kingdom.payScale.find((s) => s.label.includes('London (with weighting)'));
    assert.equal(cities.london.netIncome, weighted.netMonthly);
    assert.ok(cities.london.netIncome > cities.oxford.netIncome);
  });

  test('refuses a pay step the country does not have', () => {
    assert.throws(() => toFlatCity({ ...raw.munich, pay_step: 'made up' }, countries.germany), /made up/);
  });

  test('what is left is pay minus rent and fees, and can go below zero', () => {
    const city = { netIncome: 1000, rent: 400, fundedFeesEU: 0, fundedFeesNonEU: 12000 };
    assert.equal(leftAfterRoom(city, true), 600);
    assert.equal(leftAfterRoom(city, false), -400);
  });

  test('every rent links to a source and says what kind of figure it is', () => {
    for (const c of Object.values(cities)) {
      assert.match(c.rentSource.url, /^https?:\/\//, c.id);
      assert.ok(['listings', 'contracts', 'student_housing', 'estimate'].includes(c.rentKind), c.id);
      assert.ok(c.rentLow <= c.rent && c.rent <= c.rentHigh, c.id);
    }
  });

  test('a capital has the same weather here and on its country page', () => {
    for (const country of Object.values(countries)) {
      const capital = Object.values(cities).find((c) => c.name === country.capital);
      if (capital) assert.deepEqual(capital.climate, country.climate, capital.id);
    }
  });

  test('a rough guide is never presented as a measured price', () => {
    for (const c of Object.values(raw)) {
      const measured = /median|average|paid by/i.test(c.rent.description);
      assert.ok(!(measured && c.rent.kind === 'estimate') || c.rent.note, c.id);
      if (c.rent.kind === 'listings') assert.ok(measured || /typical/i.test(c.rent.description), `${c.id}: say what the advertised figure is`);
    }
  });

  test('daylight on the shortest day matches published almanac values', () => {
    // Berlin 7 h 39 min, Madrid 9 h 17 min, Tromso has polar night
    assert.ok(Math.abs(shortestDayHours(52.52) - 7.65) < 0.1);
    assert.ok(Math.abs(shortestDayHours(40.42) - 9.28) < 0.1);
    assert.equal(shortestDayHours(69.65), 0);
  });
});

describe('map', () => {
  const inside = ([x, y], [x0, y0, w, h]) => x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h;

  test('has an outline for every country', () => {
    assert.deepEqual(Object.keys(map.countries).sort(), Object.keys(countries).sort());
  });

  test('every city lands inside its own country', () => {
    // Even-odd test against the drawn outline; coastal cities may sit just off the simplified shore
    for (const c of Object.values(cities)) {
      const [px, py] = project(c.lon, c.lat);
      let hit = false;
      let nearest = Infinity;
      for (const ring of map.countries[c.countryId].d.split('M').filter(Boolean)) {
        const [head, tail] = ring.replace('z', '').split('l');
        let [x, y] = head.trim().split(' ').map(Number);
        const points = [[x, y]];
        const steps = (tail.match(/-?\d+/g) ?? []).map(Number);
        for (let i = 0; i < steps.length; i += 2) { x += steps[i]; y += steps[i + 1]; points.push([x, y]); }
        points.forEach(([ax, ay], i) => {
          const [bx, by] = points[(i + 1) % points.length];
          if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) hit = !hit;
          const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
          nearest = Math.min(nearest, Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay)));
        });
      }
      assert.ok(hit || nearest < 25, `${c.id} is ${Math.round(nearest)} units outside ${c.countryId}`);
    }
  });

  test('a country view keeps the map proportions and holds all its cities', () => {
    for (const [id, outline] of Object.entries(map.countries)) {
      const points = Object.values(cities).filter((c) => c.countryId === id).map((c) => project(c.lon, c.lat));
      const view = viewFor(outline.box, points);
      assert.ok(Math.abs(view[3] / view[2] - MAP_HEIGHT / MAP_WIDTH) < 0.01, id);
      for (const p of points) assert.ok(inside(p, view), id);
    }
  });

  test('crowded dots are thinned out, biggest city first', () => {
    const near = [{ id: 'small', population: 1, x: 0, y: 0 }, { id: 'big', population: 9, x: 5, y: 0 }, { id: 'far', population: 2, x: 500, y: 0 }];
    assert.deepEqual(spreadOut(near, 100).map((c) => c.id), ['big', 'far']);
  });

  test('labels never overlap: one that fits nowhere is left out', () => {
    const crowd = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, population: i, x: 5000 + (i % 4) * 120, y: 4000 + Math.floor(i / 4) * 120 }));
    const sides = placeLabels(crowd, FULL_VIEW, () => 0.15, 0.03);
    assert.ok(Object.values(sides).includes('none'));
    assert.ok(Object.values(sides).some((s) => s !== 'none'));
    const labelled = placeLabels(crowd, FULL_VIEW, () => 0.15, 0.03, { onlyLabelled: true });
    assert.ok(Object.keys(labelled).length > 0 && !Object.values(labelled).includes('none'));
  });
});

describe('distance from home', () => {
  const places = JSON.parse(fs.readFileSync(path.join(dataDir, 'places.json'), 'utf8'));

  test('matches known distances', () => {
    const at = (id) => cities[id];
    assert.ok(Math.abs(distanceKm(at('berlin'), at('munich')) - 504) < 10);
    assert.ok(Math.abs(distanceKm({ lat: 40.64, lon: -73.78 }, { lat: 51.47, lon: -0.45 }) - 5540) < 20); // JFK to Heathrow
    assert.equal(roundKm(distanceKm(at('delft'), at('delft'))), 0);
    assert.equal(roundKm(504.4), 500);
  });

  test('every city here can be picked as home, once', () => {
    const labels = places.map(([name, country]) => `${name}, ${country}`);
    assert.equal(new Set(labels).size, labels.length);
    for (const c of Object.values(cities)) assert.ok(labels.includes(`${c.name}, ${c.countryName}`), c.id);
    for (const [name, , lat, lon] of places) assert.ok(Math.abs(lat) <= 90 && Math.abs(lon) <= 180, name);
  });
});
