import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as yaml from 'js-yaml';
import { toFlatCountry, estimateNetMonthly } from '../../lib/country-model.js';
import { calculateMatchScore } from '../../lib/score-engine.js';

const countriesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../data/countries');
const raw = Object.fromEntries(
  fs.readdirSync(countriesDir)
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => { const d = yaml.load(fs.readFileSync(path.join(countriesDir, f), 'utf8')); return [d.id, d]; })
);
const flat = Object.fromEntries(Object.values(raw).map((d) => [d.id, toFlatCountry(d)]));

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
    const withoutScore = toFlatCountry({ ...raw.spain, happiness_index: null });
    assert.equal(withoutScore.happinessIndex, null);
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

  test('a step with its own deduction rate uses it instead of the headline rate', () => {
    for (const d of Object.values(raw)) {
      (d.stipend.steps ?? []).forEach((step, i) => {
        const shown = flat[d.id].payScale[i];
        const rate = step.deductions_percent ?? d.stipend.deductions_percent;
        assert.ok(Math.abs(shown.netMonthly - shown.grossMonthly * (1 - rate / 100)) <= 1, `${d.id}: ${step.label}`);
      });
    }
    const de = flat.germany.payScale;
    const kept = (s) => s.netMonthly / s.grossMonthly;
    assert.ok(kept(de.find((s) => s.label.startsWith('100% contract, year 1'))) < kept(de[0]), 'progressive tax: a full-time contract keeps a smaller share');
  });

  test('funded candidates never pay more than the list fee, and the basis is explained', () => {
    for (const d of Object.values(raw)) {
      const { funded, eu_students_eur_per_year: eu, non_eu_students_eur_per_year: nonEu } = d.tuition_fees;
      assert.ok(funded.eu_eur_per_year <= eu && funded.non_eu_eur_per_year <= nonEu, d.id);
      assert.ok(funded.basis.length >= 10, d.id);
      assert.equal(flat[d.id].fundedFeesNonEU, funded.non_eu_eur_per_year, d.id);
    }
  });

  test('a manually worked-out deduction rate cites its source', () => {
    for (const d of Object.values(raw).filter((x) => x.stipend.deductions_manual)) {
      assert.ok(d.sources.some((s) => s.topic === 'deductions'), d.id);
    }
  });

  test('every profile cites its doctoral fees', () => {
    for (const d of Object.values(raw)) {
      assert.ok(d.sources.some((s) => s.topic === 'tuition'), d.id);
    }
  });

  test('net pay subtracts the profile deduction rate', () => {
    assert.equal(estimateNetMonthly(12000, 0), 1000);
    assert.equal(estimateNetMonthly(12000, 25), 750);
    assert.equal(flat.germany.netIncome, Math.round((raw.germany.stipend.amount_eur_per_year / 12) * (1 - raw.germany.stipend.deductions_percent / 100)));
  });
});

describe('score engine', () => {
  test('employee-status filter keeps contracts and excludes stipend systems', () => {
    assert.equal(calculateMatchScore(flat.germany, { requireEmployeeStatus: true }).eligible, true);
    assert.equal(calculateMatchScore(flat.united_kingdom, { requireEmployeeStatus: true }).eligible, false);
  });

  test('visa only matters for non-EU applicants', () => {
    const eu = calculateMatchScore(flat.switzerland, { isEuStudent: true });
    const nonEu = calculateMatchScore(flat.switzerland, { isEuStudent: false });
    assert.equal(eu.breakdown.visa, 100);
    assert.ok(nonEu.breakdown.visa < 100);
  });

  test('longer stay-back rights score higher for non-EU applicants', () => {
    const dk = calculateMatchScore(flat.denmark, { isEuStudent: false });
    const de = calculateMatchScore(flat.germany, { isEuStudent: false });
    assert.ok(dk.breakdown.visa > de.breakdown.visa);
  });

  test('affordability follows the share of pay that living costs and fees take', () => {
    for (const c of Object.values(flat)) {
      const { affordability_risk: risk } = calculateMatchScore(c, { isEuStudent: true });
      const share = (c.costOfLiving + c.fundedFeesEU / 12) / c.netIncome;
      assert.equal(risk, share > 0.85 ? 'High Risk' : share > 0.65 ? 'Moderate Risk' : 'Low Risk', c.id);
    }
  });

  test('higher pay scores higher on the stipend dimension', () => {
    assert.ok(calculateMatchScore(flat.switzerland).breakdown.stipend > calculateMatchScore(flat.italy).breakdown.stipend);
  });

  test('shorter-duration preference favours 3-year systems', () => {
    const prefs = { preferShorterDuration: true };
    assert.ok(calculateMatchScore(flat.italy, prefs).breakdown.duration > calculateMatchScore(flat.switzerland, prefs).breakdown.duration);
  });

  test('warm-climate preference favours the south', () => {
    const prefs = { preferWarmClimate: true };
    assert.ok(calculateMatchScore(flat.cyprus, prefs).breakdown.climate > calculateMatchScore(flat.finland, prefs).breakdown.climate);
  });

  test('every country gets a finite score, even with missing data', () => {
    for (const c of Object.values(flat)) {
      const { totalScore } = calculateMatchScore(c, { priorityHappiness: 5 });
      assert.ok(Number.isFinite(totalScore), c.id);
    }
  });

  test('explanation wording follows the score instead of always saying "excellent"', () => {
    const res = calculateMatchScore(flat.bulgaria, { priorityStipend: 5, priorityCostOfLiving: 1, priorityTuitionFees: 1, prioritySavings: 1, priorityHappiness: 1 });
    assert.ok(res.totalScore < 60);
    assert.match(res.explanation, /^Weak match/);
  });
});
