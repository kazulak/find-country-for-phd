import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { offerResult, typicalPay } from '../../lib/offers.js';

const country = {
  payScale: [{ label: 'First year', grossMonthly: 4000, netMonthly: 3000 }, { label: 'Capital', grossMonthly: 4400, netMonthly: 3300 }],
  netIncome: 3000, deductionsPercent: 25, fundedFeesEU: 600, fundedFeesNonEU: 1200, durationYears: 4, priceIndex: 125,
};
const city = { rent: 700, netIncome: 3000, payStep: null };
const rates = { CHF: 0.9 };
const offer = { place: 'x', pay: null, currency: 'EUR', beforeTax: false, months: null, room: null, other: 0, fees: null };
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

  test('before-tax pay in another currency is converted and taxed', () => {
    assert.equal(at({ pay: 3600, currency: 'CHF', beforeTax: true }).net, 3000);
    assert.equal(typicalPay({ ...offer, currency: 'CHF', beforeTax: true }, { country, city, rates }), 3600);
  });

  test('non-EU fees and a shortfall are shown as they are', () => {
    assert.equal(at({}, { isEu: false }).left, 2200);
    assert.equal(at({ pay: 500, months: 10 }).total, -2500);
  });

  test('a city with its own pay step uses it', () => {
    assert.equal(at({}, { city: { ...city, payStep: 'Capital', netIncome: 3300 } }).net, 3300);
  });
});
