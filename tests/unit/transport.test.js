import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import * as yaml from 'js-yaml';
import { toPasses, transportProblems } from '../../lib/transport-model.js';
import { leftAfterRoom, leftAfterTravel } from '../../lib/score-engine.js';

const read = (file) => yaml.load(fs.readFileSync(new URL(`../../data/${file}`, import.meta.url), 'utf8'));
const rates = { CHF: 0.9, GBP: 0.8 };
const source = { title: 'Operator', url: 'https://example.org/' };
const pass = (part) => ({ cities: ['a'], name: 'Pass', price: 90, currency: 'CHF', source, ...part });
const file = (...passes) => ({ accessed: '2026-12-25', passes });

describe('travel passes', () => {
  test('are converted to euros a month', () => {
    const { a, b } = toPasses(file(pass({ cities: ['a', 'b'] })), rates);
    assert.deepEqual([a.eur, a.published, b.eur], [100, 'CHF 90 a month', 100]);
    assert.equal(toPasses(file(pass({ price: 66.8, currency: 'EUR' })), rates).a.published, 'EUR 66.80 a month');
  });

  test('a 28-day or weekly price becomes a full month', () => {
    const month = 365 / 12;
    assert.equal(toPasses(file(pass({ price: 80, currency: 'GBP', days: 28 })), rates).a.eur, Math.round(100 * month / 28));
    const weekly = toPasses(file(pass({ price: 27.6, currency: 'EUR', days: 7 })), rates).a;
    assert.deepEqual([weekly.eur, weekly.published], [Math.round(27.6 * month / 7), 'EUR 27.60 for 7 days']);
  });

  test('a free pass is zero, and a city without one keeps the plain figure', () => {
    const city = { netIncome: 2000, rent: 500, fundedFeesEU: 0, fundedFeesNonEU: 0 };
    const free = toPasses(file(pass({ price: 0, currency: 'EUR', condition: 'For residents' })), rates).a;
    assert.deepEqual([free.eur, free.published], [0, null]);
    assert.equal(leftAfterTravel({ ...city, transport: null }, true), leftAfterRoom(city, true));
    assert.equal(leftAfterTravel({ ...city, transport: { eur: 60 } }, true), 1440);
  });

  test('mistakes in the file are reported', () => {
    const problems = (part) => transportProblems(file(pass(part)), ['a'], rates).join('; ');
    assert.equal(problems({}), '');
    assert.match(problems({ cities: ['a', 'a'] }), /listed twice/);
    assert.match(problems({ cities: ['atlantis'] }), /unknown city/);
    assert.match(problems({ price: 0 }), /needs a condition/);
    assert.match(problems({ currency: 'XYZ' }), /no exchange rate/);
    assert.match(problems({ reduced: { price: 95, who: 'students' } }), /lower price/);
    assert.match(problems({ source: { title: 'x', url: 'http://example.org' } }), /https/);
    assert.match(problems({ prices: 3 }), /unknown field/);
  });

  test('the Deutschlandticket covers every German city', () => {
    const passes = toPasses(read('transport.yaml'), read('meta.yaml').automated_sources.exchange_rates.rates);
    const german = fs.readdirSync(new URL('../../data/cities/', import.meta.url)).map((f) => read(`cities/${f}`)).filter((c) => c.country === 'germany');
    for (const { id } of german) assert.equal(passes[id]?.name, 'Deutschlandticket', id);
  });
});
