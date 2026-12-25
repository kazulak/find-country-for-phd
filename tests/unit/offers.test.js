import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import * as yaml from 'js-yaml';
import { toFlatCountry } from '../../lib/country-model.js';
import { toFieldPay } from '../../lib/field-pay.js';
import { takeHome } from '../../lib/tax.js';
import { offerResult, typicalPay } from '../../lib/offers.js';

const country = {
  id: 'x', isTaxable: false, currency: 'CHF',
  payScale: [{ label: 'First year', grossMonthly: 4000, netMonthly: 3000 }, { label: 'Capital', grossMonthly: 4400, netMonthly: 3300 }],
  netIncome: 3000, deductionsPercent: 25, fundedFeesEU: 600, fundedFeesNonEU: 1200, durationYears: 4, priceIndex: 125,
};
const city = { rent: 700, netIncome: 3000, payStep: null };
const rates = { CHF: 0.9 };
const offer = { place: 'x', pay: null, currency: 'EUR', beforeTax: false, months: null, room: null, transport: null, other: 0, fees: null };
const at = (part, extra) => offerResult({ ...offer, ...part }, { country, city, isEu: true, rates, ...extra });

describe('offers', () => {
  test('an untouched offer uses the sourced figures', () => {
    const r = at({});
    assert.deepEqual([r.net, r.room, r.fees, r.months, r.left], [3000, 700, 600, 48, 2250]);
    assert.equal(r.total, 2250 * 48);
    assert.equal(r.atEuPrices, 1800);
  });

  test('typed-in numbers win, including zero', () => {
    const r = at({ pay: 2000, room: 0, fees: 0, other: 500, months: 36 });
    assert.deepEqual([r.left, r.total, r.roomShare], [1500, 54000, null]);
  });

  test('the travel pass is counted unless it is set to zero', () => {
    const withPass = { city: { ...city, transport: { eur: 60 } } };
    assert.equal(at({}, withPass).left, 2190);
    assert.equal(at({ transport: 0 }, withPass).left, 2250);
    assert.equal(at({ transport: 25 }).left, 2225);
  });

  test('before-tax pay in another currency is converted and taxed', () => {
    assert.equal(at({ pay: 3600, currency: 'CHF', beforeTax: true }).net, 3000);
    assert.equal(typicalPay({ ...offer, currency: 'CHF', beforeTax: true }, { country, city, rates }), 3600);
  });

  test('before-tax pay is taxed at that pay, not at the average', () => {
    const taxRules = yaml.load(fs.readFileSync(new URL('../../data/tax.yaml', import.meta.url), 'utf8'));
    const germany = { ...country, id: 'germany', isTaxable: true, currency: 'EUR' };
    const [low, high] = [2000, 5000].map((pay) => at({ pay, beforeTax: true }, { country: germany, taxRules }));
    assert.ok(high.deducted > low.deducted + 8, `${low.deducted}% and ${high.deducted}%`);
    assert.equal(high.net, Math.round(takeHome('germany', 60000, taxRules).net / 12));
    const swiss = { ...country, id: 'switzerland', isTaxable: true };
    assert.equal(at({ pay: 4500, currency: 'CHF', beforeTax: true }, { country: swiss, taxRules }).net, at({ pay: 5000, beforeTax: true }, { country: swiss, taxRules }).net);
    assert.equal(at({ pay: 5000 }, { country: germany, taxRules }).deducted, 0);
  });

  test('non-EU fees and a shortfall are shown as they are', () => {
    assert.equal(at({}, { isEu: false }).left, 2200);
    assert.equal(at({ pay: 500, months: 10 }).total, -2500);
  });

  test('a city with its own pay step uses it', () => {
    assert.equal(at({}, { city: { ...city, payStep: 'Capital', netIncome: 3300 } }).net, 3300);
  });
});

describe('pay by field', () => {
  const read = (file) => yaml.load(fs.readFileSync(new URL(`../../data/${file}`, import.meta.url), 'utf8'));
  const pay = toFieldPay(read('fields.yaml'), { germany: toFlatCountry(read('countries/germany.yaml'), read('tax.yaml')) });
  const field = (id) => pay.germany.fields.find((f) => f.id === id);

  test('shares match the published table', () => {
    // Bundestag paper 20/9939, percentages as printed
    const printed = { humanities: [2.7, 5.6, 86.2], social: [4.2, 36.7, 50.0], biology: [1.4, 4.4, 93.0], medicine: [4.2, 2.6, 89.7], agriculture: [2.3, 4.1, 91.3], chemistry: [3.4, 14.2, 79.5], physics: [2.2, 78.5, 13.9], mathematics: [5.1, 93.0, 0.5], earth: [10.1, 66.1, 20.1], mechanical: [90.2, 4.1, 0.6], process: [76.4, 8.0, 10.1], materials: [69.9, 13.5, 10.8], computing: [84.7, 5.2, 2.0], construction: [71.2, 13.9, 2.7] };
    assert.equal(pay.germany.fields.length, Object.keys(printed).length);
    for (const [id, [full, p75, p65]] of Object.entries(printed)) {
      const { share } = field(id);
      for (const [mine, theirs] of [[share.full, full], [share.p75, p75], [share.p65, p65]]) assert.ok(Math.abs(mine - theirs) <= 0.6, `${id}: ${mine} vs ${theirs}`);
    }
  });

  test('the most common contract sets the pay', () => {
    assert.deepEqual(['biology', 'physics', 'computing'].map((id) => field(id).usual), ['p65', 'p75', 'full']);
    assert.ok(field('computing').netMonthly > field('physics').netMonthly && field('physics').netMonthly > field('biology').netMonthly);
  });
});
