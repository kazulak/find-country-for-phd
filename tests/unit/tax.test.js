import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import * as yaml from 'js-yaml';
import { bandTax, takeHome, taxProblems, TAXED_COUNTRIES } from '../../lib/tax.js';

const rules = yaml.load(fs.readFileSync(new URL('../../data/tax.yaml', import.meta.url), 'utf8'));
const near = (mine, theirs, tolerance, what) => assert.ok(Math.abs(mine - theirs) <= tolerance, `${what}: ${mine.toFixed(2)}, published ${theirs}`);
const changed = (country, change) => ({ ...rules, [country]: { ...rules[country], ...change } });

describe('take-home pay against published figures for 2026', () => {
  test('Estonia: the tax authority\'s own payslip', () => {
    near(takeHome('estonia', 2100 * 12, rules).net / 12, 1733.03, 0.01, 'EUR 2,100 a month'); // emta.ee
  });

  test('Germany: TV-L calculator, tax class I, health fund at 2.45% extra', () => {
    const at = changed('germany', { health: { ...rules.germany.health, percent: 8.525, deductible: 8.225 } });
    for (const [pay, tax, net] of [[59324.12, 9251, 35703.82], [38560.68, 4107, 25174.89]]) { // oeffentlicher-dienst.info
      const mine = takeHome('germany', pay, at);
      near(mine.tax, tax, 1, `tax on ${pay}`);
      near(mine.net, net, 2, `net of ${pay}`);
    }
  });

  test('Austria: finanz.at for the three pay steps, and PwC for the regular salaries', () => {
    for (const [month, percent] of [[2832.08, 25.9], [3357.38, 28], [3776.1, 29.4]]) near(takeHome('austria', month * 14, rules).percent, percent, 0.1, `EUR ${month}`);
  });

  test('Spain: Taxdown', () => {
    near(takeHome('spain', 25000, rules).net / 12, 1654.38, 1, 'EUR 25,000');
    near(takeHome('spain', 24000, rules).net / 12, 1599.8, 1, 'EUR 24,000');
  });

  test('Switzerland: the canton\'s own table for tax at source, tariff A0 without church tax', () => {
    for (const [month, percent] of [[3075, 2.8], [4175, 4.45], [4625, 5.07], [5025, 5.59]]) near((takeHome('switzerland', month * 12, rules).tax / month / 12) * 100, percent, 0.1, `CHF ${month}`);
  });

  test('Luxembourg: Luxtoday', () => near(takeHome('luxembourg', 80000, rules).net, 53900, 250, 'EUR 80,000'));

  test('Croatia: PwC example', () => {
    const { contributions, tax } = takeHome('croatia', 48000, rules);
    near(contributions, 9600, 1, 'pension');
    near(tax, (48000 - 9600 - 7200) * 0.23, 1, 'tax');
  });

  test('Finland: taxpayers\' association, with church tax and pay up 3.6% on 2025', () => {
    const withChurch = changed('finland', { municipal: 7.59 + 1.38 });
    for (const [pay2025, percent] of [[30000, 19.7], [35000, 22], [40000, 25.1]]) near(takeHome('finland', pay2025 * 1.036, withChurch).percent, percent, 0.4, `EUR ${pay2025}`);
  });

  test('Netherlands: bruto-netto.nl, before any pension premium', () => {
    const noPension = changed('netherlands', { pension: { ...rules.netherlands.pension, percent: 0 }, disability_pension: { ...rules.netherlands.disability_pension, percent: 0 } });
    near(takeHome('netherlands', 40000, noPension).net, 33714, 12, 'EUR 40,000');
  });

  test('Norway: Smarte Penger, before the pension contribution', () => {
    const noPension = changed('norway', { workplace_pension: 0 });
    for (const [pay, percent] of [[550000, 23.2], [600000, 24], [650000, 24.8]]) near(takeHome('norway', pay, noPension).percent, percent, 0.15, `NOK ${pay}`);
  });

  test('Sweden: Swedbank\'s rounded examples for tax table 33', () => {
    const table33 = changed('sweden', { municipal: 33 - 0.293 });
    for (const [month, tax] of [[30000, 5900], [50000, 11700]]) near(takeHome('sweden', month * 12, table33).tax / 12, tax, 130, `SEK ${month}`);
  });

  test('Denmark: tax rates of PwC\'s example', () => {
    // Personal income of DKK 964,908 pays 24,278 in middle tax and 14,025 in top tax
    near(bandTax(964908, rules.denmark.higher), 24278 + 14025, 3, 'middle and top tax');
  });
});

describe('tax rules', () => {
  test('the file is complete and every raise leaves more', () => {
    assert.deepEqual(taxProblems(rules), []);
    assert.equal(TAXED_COUNTRIES.length, 17);
  });

  test('mistakes in the file are caught', () => {
    const { spain, ...missing } = rules;
    assert.match(taxProblems(missing).join(), /spain is missing/);
    assert.match(taxProblems(changed('latvia', { bands: [[0, 25.5], [0, 33]] })).join(), /latvia: bands/);
    assert.match(taxProblems(changed('latvia', { sources: [] })).join(), /latvia: no source/);
    assert.match(taxProblems(changed('norway', { general: 'x' })).join(), /norway: take-home/);
  });

  test('no pay means no deductions, and a country without rules says so', () => {
    for (const id of TAXED_COUNTRIES) assert.equal(takeHome(id, 0, rules).net, 0, id);
    assert.equal(takeHome('poland', 20000, rules), null);
    assert.equal(takeHome('toString', 20000, rules), null);
  });

  test('higher pay is taxed at a higher rate', () => {
    for (const [id, scale] of Object.entries({ germany: 1, netherlands: 1, denmark: 7.5, sweden: 11, switzerland: 1 })) {
      assert.ok(takeHome(id, 60000 * scale, rules).percent > takeHome(id, 30000 * scale, rules).percent + 2, id);
    }
  });

  test('the bands add up', () => {
    assert.equal(bandTax(15000, [[0, 0], [10000, 20], [20000, 40]]), 1000);
    assert.equal(bandTax(25000, [[0, 0], [10000, 20], [20000, 40]]), 4000);
  });
});
