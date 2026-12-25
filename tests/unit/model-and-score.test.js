import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as yaml from 'js-yaml';
import { toFlatCountry, estimateNetMonthly } from '../../lib/country-model.js';
import { takeHome } from '../../lib/tax.js';
import { rankCountries, leftOver, PRIORITIES, MUST_HAVES, CLOSE_CALL } from '../../lib/score-engine.js';

const countriesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../data/countries');
const raw = Object.fromEntries(
  fs.readdirSync(countriesDir)
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => { const d = yaml.load(fs.readFileSync(path.join(countriesDir, f), 'utf8')); return [d.id, d]; })
);
const tax = yaml.load(fs.readFileSync(new URL('../../data/tax.yaml', import.meta.url), 'utf8'));
const flat = Object.fromEntries(Object.values(raw).map((d) => [d.id, toFlatCountry(d, tax)]));

describe('country model', () => {
  test('maps all 30 countries', () => {
    assert.equal(Object.keys(flat).length, 30);
  });

  test('carries source portals through to the site', () => {
    for (const c of Object.values(flat)) {
      assert.ok(c.portals.length > 0, `${c.id} has no portals`);
      assert.deepEqual(c.portals, raw[c.id].contact_portals);
    }
  });

  test('uses the real post-study visa duration instead of a bucketed label', () => {
    for (const c of Object.values(flat)) {
      assert.equal(c.postStudyVisaMonths, raw[c.id].visa_and_work_rights.post_study_work_visa_duration_months);
    }
    assert.equal(flat.denmark.postStudyVisaMonths, 36);
    assert.equal(flat.germany.postStudyVisaMonths, 18);
  });

  test('keeps missing life-satisfaction data missing instead of inventing a value', () => {
    const withoutScore = toFlatCountry({ ...raw.spain, happiness_index: null }, tax);
    assert.equal(withoutScore.happinessIndex, null);
  });

  test('English figures are sourced, and gaps are explained instead of guessed', () => {
    for (const d of Object.values(raw)) {
      assert.ok(d.sources.some((s) => s.topic === 'language'), d.id);
      if (d.english_speakers_percent === null) assert.ok(d.english_speakers_note, d.id);
      assert.equal(d.phd_from_abroad_percent === null, d.phd_from_abroad_year === null, d.id);
    }
    assert.equal(flat.netherlands.englishPercent, 95);
    assert.equal(flat.norway.englishPercent, null);
    assert.ok(flat.netherlands.pros.some((p) => p.includes('95%')) && flat.poland.cons.some((c) => c.includes('31%')));
  });

  test('every profile cites sources for every researched topic', () => {
    for (const d of Object.values(raw)) {
      const topics = new Set(d.sources.map((s) => s.topic));
      for (const t of ['pay', 'visa', 'living_costs', 'tuition', 'phd_system', 'funding']) assert.ok(topics.has(t), `${d.id}: ${t}`);
    }
  });

  test('every pay figure is traceable to an amount as published at the source', () => {
    for (const d of Object.values(raw)) {
      assert.ok(d.stipend.local?.amount > 0, `${d.id} has no stipend.local`);
      assert.ok(d.stipend.local.description.length > 20, `${d.id} needs a description of the pay figure`);
    }
  });

  test('every country has a sourced living-cost range with the estimate at its midpoint', () => {
    for (const d of Object.values(raw)) {
      const c = flat[d.id];
      assert.ok(d.sources.some((s) => s.topic === 'living_costs'), d.id);
      assert.ok(c.costOfLivingLow > 0 && c.costOfLivingLow <= c.costOfLivingHigh, d.id);
      assert.ok(Math.abs(c.costOfLiving - (c.costOfLivingLow + c.costOfLivingHigh) / 2) <= 5, d.id);
    }
  });

  test('pay that does not cover living costs is reported plainly', () => {
    const shortfall = /doesn't cover the estimated living costs/;
    for (const c of Object.values(flat)) {
      assert.equal(c.warnings.some((w) => shortfall.test(w)), c.netIncome < c.costOfLiving, c.id);
    }
    assert.ok(flat.hungary.warnings.some((w) => shortfall.test(w)));
  });

  test('only claims a tax-free stipend when the data says it is untaxed', () => {
    for (const c of Object.values(flat)) {
      const claimsTaxFree = c.pros.some((p) => /free of income tax/i.test(p));
      assert.equal(claimsTaxFree, c.status !== 'Employed' && !raw[c.id].stipend.is_taxable, c.id);
    }
  });

  test('pay steps start with the headline figure and scale from it', () => {
    for (const c of Object.values(flat)) {
      assert.equal(c.payScale[0].netMonthly, c.netIncome, c.id);
      assert.ok(c.netIncomeMin <= c.netIncome && c.netIncome <= c.netIncomeMax, c.id);
    }
    const nl = flat.netherlands.payScale.map((s) => s.grossMonthly);
    assert.deepEqual([...nl].sort((a, b) => a - b), nl, 'Dutch pay rises every year');
    const de = flat.germany.payScale.find((s) => s.label.startsWith('100% contract, year 1'));
    assert.ok(Math.abs(de.grossMonthly / flat.germany.payScale[0].grossMonthly - 1 / 0.65) < 0.01, 'German 100% is 1/0.65 of the 65% headline');
    for (const c of Object.values(flat)) {
      if (c.payStructure === 'flat_rate') assert.equal(c.payScale.length, 1, `${c.id}: flat-rate countries show a single row`);
      if (c.payStructure === 'steps') assert.ok(c.payScale.length > 1, `${c.id}: steps need more than one row`);
    }
  });

  test('taxed pay goes through the tax rules, step by step', () => {
    for (const d of Object.values(raw)) {
      const { steps, local, is_taxable: taxable, deductions_percent: flatRate } = d.stipend;
      flat[d.id].payScale.forEach((shown, i) => {
        const step = steps?.[i] ?? { amount: local.amount };
        const year = step.amount * (local.per === 'month' ? (local.payments_per_year ?? 12) : 1);
        const percent = step.is_taxable ?? taxable ? takeHome(d.id, year, tax).percent : flatRate;
        assert.ok(Math.abs(shown.netMonthly - shown.grossMonthly * (1 - percent / 100)) <= 1.5, `${d.id}: ${shown.label}`);
        assert.ok(Math.abs(shown.percent - percent) <= 0.051, `${d.id}: ${shown.label}`);
      });
    }
    const de = flat.germany.payScale;
    assert.ok(de.find((s) => s.label.startsWith('100% contract, year 1')).percent > de[0].percent, 'progressive tax: a full-time contract keeps a smaller share');
    assert.equal(flat.cyprus.payScale[0].percent, 0, 'a scholarship is not taxed');
    assert.ok(flat.cyprus.payScale[2].taxed && flat.cyprus.payScale[2].percent > 10, 'a project post is');
  });

  test('funded candidates never pay more than the list fee, and the basis is explained', () => {
    for (const d of Object.values(raw)) {
      const { funded, eu_students_eur_per_year: eu, non_eu_students_eur_per_year: nonEu } = d.tuition_fees;
      assert.ok(funded.eu_eur_per_year <= eu && funded.non_eu_eur_per_year <= nonEu, d.id);
      assert.ok(funded.basis.length >= 10, d.id);
      assert.equal(flat[d.id].fundedFeesNonEU, funded.non_eu_eur_per_year, d.id);
    }
  });

  test('every deduction cites its source', () => {
    for (const c of Object.values(flat).filter((x) => x.payScale.some((s) => s.percent > 0))) {
      assert.ok(c.sources.some((s) => s.topic === 'deductions' && s.accessed), c.id);
    }
  });

  test('every profile cites its doctoral fees', () => {
    for (const d of Object.values(raw)) {
      assert.ok(d.sources.some((s) => s.topic === 'tuition'), d.id);
    }
  });

  test('net pay subtracts the deductions', () => {
    assert.equal(estimateNetMonthly(12000, 0), 1000);
    assert.equal(estimateNetMonthly(12000, 25), 750);
    for (const c of Object.values(flat)) assert.deepEqual([c.netIncome, c.deductionsPercent], [c.payScale[0].netMonthly, c.payScale[0].percent], c.id);
    assert.throws(() => toFlatCountry({ ...raw.poland, stipend: { ...raw.poland.stipend, is_taxable: true } }, tax), /no rules/);
  });
});

describe('shortlist ranking', () => {
  const all = Object.values(flat);
  const rank = (prefs) => rankCountries(all, prefs);
  const ids = (list) => list.map((r) => r.country.id);
  const only = (key, isEu = false) => rank({ isEu, weights: { [key]: 1 } }).ranked;

  test('money left over takes off living costs and the fees a funded candidate pays', () => {
    const c = { netIncome: 2000, costOfLiving: 1500, fundedFeesEU: 0, fundedFeesNonEU: 1200 };
    assert.equal(leftOver(c, true), 500);
    assert.equal(leftOver(c, false), 400);
  });

  test('every country is either ranked or excluded with a reason', () => {
    for (const isEu of [true, false]) {
      const { ranked, excluded } = rank({ isEu, mustHaves: Object.keys(MUST_HAVES), weights: { money: 3 } });
      assert.equal(ranked.length + excluded.length, all.length);
      assert.ok(excluded.length > 0);
      for (const e of excluded) assert.ok(e.reasons.length > 0 && e.reasons.every(Boolean), e.country.id);
    }
  });

  test('without must-haves nothing is excluded, whatever the priorities', () => {
    const { excluded } = rank({ weights: { money: 3, security: 3, happiness: 3 } });
    assert.equal(excluded.length, 0);
  });

  test('must-haves exclude exactly the countries that fail them', () => {
    const contract = rank({ mustHaves: ['contract'] });
    assert.ok(contract.ranked.every((r) => r.country.status === 'Employed'));
    assert.ok(contract.excluded.every((r) => r.country.status !== 'Employed'));
    const covers = rank({ mustHaves: ['covers'] });
    assert.ok(covers.ranked.every((r) => leftOver(r.country, true) >= 0));
    assert.ok(covers.excluded.every((r) => leftOver(r.country, true) < 0));
  });

  test('stay-back rights only count for non-EU applicants', () => {
    const prefs = { mustHaves: ['stay12'], weights: { stay: 3, money: 1 } };
    const eu = rank({ ...prefs, isEu: true });
    assert.equal(eu.excluded.length, 0);
    assert.ok(eu.ranked.every((r) => r.parts.every((p) => p.key !== 'stay')));
    const nonEu = rank({ ...prefs, isEu: false });
    assert.ok(nonEu.excluded.length > 0);
    assert.ok(nonEu.ranked.every((r) => r.country.postStudyVisaMonths >= 12));
  });

  test('each priority puts the best figure first', () => {
    const best = (value) => Math.max(...all.map(value).filter((v) => v !== null));
    assert.equal(leftOver(only('money')[0].country, false), best((c) => leftOver(c, false)));
    assert.equal(only('stay')[0].country.postStudyVisaMonths, best((c) => c.postStudyVisaMonths));
    assert.equal(only('happiness')[0].country.happinessIndex, best((c) => c.happinessIndex));
    assert.equal(only('winters')[0].country.climate.winterC, best((c) => c.climate.winterC));
    assert.equal(only('length')[0].country.durationYears, Math.min(...all.map((c) => c.durationYears)));
    assert.equal(only('security')[0].country.status, 'Employed');
  });

  test('a shortfall never earns money points', () => {
    for (const r of only('money')) {
      if (leftOver(r.country, false) <= 0) assert.equal(r.points, 0, r.country.id);
      else assert.ok(r.points > 0, r.country.id);
    }
  });

  test('a heavier weight pulls the ranking towards that priority', () => {
    const place = (weights) => ids(rank({ weights }).ranked).indexOf(ids(only('winters'))[0]);
    assert.ok(place({ money: 1, winters: 3 }) <= place({ money: 3, winters: 1 }));
    assert.notDeepEqual(ids(rank({ weights: { money: 3, winters: 1 } }).ranked), ids(rank({ weights: { money: 1, winters: 3 } }).ranked));
  });

  test('scores stay between 0 and 100, even with missing data', () => {
    const weights = Object.fromEntries(Object.keys(PRIORITIES).map((k) => [k, 1]));
    const gap = { ...flat.germany, id: 'gap', happinessIndex: null };
    const { ranked } = rankCountries([...all, gap], { isEu: false, weights });
    for (const r of ranked) {
      assert.ok(r.points >= 0 && r.points <= 100, r.country.id);
      for (const p of r.parts) assert.ok(p.score >= 0 && p.score <= 100 && p.text, `${r.country.id} ${p.key}`);
    }
    assert.equal(ranked.find((r) => r.country.id === 'gap').parts.find((p) => p.key === 'happiness').text, 'No data');
  });

  test('with no priorities nothing is scored and the order is alphabetical', () => {
    const { ranked, closeCalls } = rank({ weights: {} });
    assert.ok(ranked.every((r) => r.points === null));
    assert.equal(closeCalls, 0);
    const names = ranked.map((r) => r.country.name);
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)));
  });

  test('close calls counts the leaders the data cannot separate', () => {
    const { ranked, closeCalls } = rank({ weights: { money: 3, security: 1, happiness: 1 } });
    assert.ok(closeCalls >= 1);
    assert.ok(ranked.slice(0, closeCalls).every((r) => ranked[0].points - r.points <= CLOSE_CALL));
    if (ranked[closeCalls]) assert.ok(ranked[0].points - ranked[closeCalls].points > CLOSE_CALL);
  });
});

test('every country has a flag file', () => {
  for (const c of Object.values(flat)) {
    assert.ok(fs.existsSync(path.join(countriesDir, `../../public/flags/${c.code.toLowerCase()}.svg`)), c.id);
  }
});
