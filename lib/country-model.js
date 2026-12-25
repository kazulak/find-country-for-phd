/**
 * Maps a canonical country YAML profile (data/countries/*.yaml) to the flat
 * shape the website renders. Every derived label here is computed from a real
 * field in the YAML — if a claim can't be traced back to the data, it doesn't
 * belong in this file.
 */

import { takeHome } from './tax.js';

export const ISO_CODES = {
  austria: 'AT', belgium: 'BE', bulgaria: 'BG', croatia: 'HR', cyprus: 'CY',
  czech_republic: 'CZ', denmark: 'DK', estonia: 'EE', finland: 'FI', france: 'FR',
  germany: 'DE', greece: 'GR', hungary: 'HU', ireland: 'IE', italy: 'IT',
  latvia: 'LV', lithuania: 'LT', luxembourg: 'LU', malta: 'MT', netherlands: 'NL',
  norway: 'NO', poland: 'PL', portugal: 'PT', romania: 'RO', slovakia: 'SK',
  slovenia: 'SI', spain: 'ES', sweden: 'SE', switzerland: 'CH', united_kingdom: 'GB'
};

const REGIONS = {
  austria: 'Western Europe', belgium: 'Western Europe', france: 'Western Europe',
  germany: 'Western Europe', ireland: 'Western Europe', luxembourg: 'Western Europe',
  netherlands: 'Western Europe', switzerland: 'Western Europe', united_kingdom: 'Western Europe',
  denmark: 'Northern Europe', estonia: 'Northern Europe', finland: 'Northern Europe',
  latvia: 'Northern Europe', lithuania: 'Northern Europe', norway: 'Northern Europe',
  sweden: 'Northern Europe',
  czech_republic: 'Central Europe', hungary: 'Central Europe', poland: 'Central Europe',
  slovakia: 'Central Europe', slovenia: 'Central Europe',
  bulgaria: 'Southern Europe', croatia: 'Southern Europe', cyprus: 'Southern Europe',
  greece: 'Southern Europe', italy: 'Southern Europe', malta: 'Southern Europe',
  portugal: 'Southern Europe', romania: 'Southern Europe', spain: 'Southern Europe'
};

/** Net pay a month from gross pay a year and the share taken off, in EUR. */
export function estimateNetMonthly(grossEurPerYear, deductionsPercent) {
  return Math.round(((grossEurPerYear || 0) / 12) * (1 - (deductionsPercent || 0) / 100));
}

/** Price level relative to the EU average (100). */
export function priceLevelFromIndex(index) {
  if (index > 130) return 'Very high';
  if (index > 115) return 'High';
  if (index > 95) return 'Average';
  if (index > 75) return 'Low';
  return 'Very low';
}

// Mild winters by ERA5 capital-city means (January average of 8°C or more).
const hasMildWinters = (winterC) => winterC >= 8;

/**
 * Pay steps (years, tiers, contract shares) in EUR. Each step is scaled from the headline EUR
 * figure, so it inherits the same exchange rate and annual extras. Taxed pay goes through the
 * tax rules of the country (lib/tax.js); a stipend loses only its documented contributions.
 */
function payScale(data, taxRules) {
  const { local, steps, amount_eur_per_year: eurYear, is_taxable: taxable, deductions_percent: flat } = data.stipend;
  const list = steps ?? [{ label: 'Typical first year', amount: local.amount }];
  const payments = local.per === 'month' ? (local.payments_per_year ?? 12) : 1;
  const fmt = (n) => n.toLocaleString('en-GB', { maximumFractionDigits: 2 });
  return list.map((s) => {
    const yearEur = eurYear * (s.amount / local.amount);
    const taxed = s.is_taxable ?? taxable;
    const rules = taxed ? takeHome(data.id, s.amount * payments, taxRules) : null;
    if (taxed && !rules) throw new Error(`${data.id}: "${s.label}" is taxed, but data/tax.yaml has no rules for this country`);
    const percent = rules ? rules.percent : flat;
    return {
      label: s.label,
      note: s.note ?? null,
      grossMonthly: Math.round(yearEur / 12),
      netMonthly: estimateNetMonthly(yearEur, percent),
      taxed,
      percent: Math.round(percent * 10) / 10,
      published: `${local.currency} ${fmt(s.amount)} / ${local.per}`,
    };
  });
}

/** @param data a country profile. @param taxRules the contents of data/tax.yaml */
export function toFlatCountry(data, taxRules) {
  const code = ISO_CODES[data.id];

  const grossYear = data.stipend.amount_eur_per_year || 0;
  const isTaxable = data.stipend.is_taxable;
  const payScaleList = payScale(data, taxRules);
  const { netMonthly: netIncome, percent: deductionsPercent } = payScaleList[0];
  const tax = taxRules[data.id] ?? null;
  const costOfLiving = data.cost_of_living.estimated_monthly_expenses_eur;

  const isEmployee = data.phd_system.is_employee_status;
  const isSocialCovered = data.stipend.is_social_security_covered;
  const status = isEmployee ? 'Employed' : (isSocialCovered ? 'Fellowship' : 'Student');

  const priceIndex = data.cost_of_living.index_relative_to_eu_average || 100;
  const postStudyVisaMonths = data.visa_and_work_rights.post_study_work_visa_duration_months || 0;
  const happiness = data.happiness_index ?? null;
  const english = data.english_speakers_percent;
  const fundingSources = data.funding_availability.main_sources || [];
  const { average_temperature_summer_c: summerC, average_temperature_winter_c: winterC } = data.climate;

  const pros = [];
  if (isEmployee) {
    pros.push('Employment contract: salary, pension contributions and social security');
  } else {
    if (!isTaxable) pros.push('Stipend is free of income tax');
    if (isSocialCovered) pros.push('Stipend includes social security coverage');
  }
  if (happiness !== null && happiness >= 7.2) {
    pros.push(`One of Europe's highest life-satisfaction scores (${happiness}/10)`);
  }
  if (postStudyVisaMonths >= 24) {
    pros.push(`Generous post-PhD stay for non-EU graduates (${postStudyVisaMonths} months)`);
  }
  if (english !== null && english >= 80) {
    pros.push(`Easy to get by in English (${english}% of people can hold a conversation in it)`);
  }
  if (hasMildWinters(winterC)) {
    pros.push(`Mild winters (around ${winterC}°C in January) and warm summers (around ${summerC}°C)`);
  }
  if (data.description?.pros) pros.push(...data.description.pros);

  const cons = [];
  if (priceIndex > 115) {
    cons.push(`Living costs well above the EU average (price index ${priceIndex})`);
  }
  if (postStudyVisaMonths < 12) {
    cons.push(`Short post-PhD stay-back window for non-EU graduates (${postStudyVisaMonths} months)`);
  }
  if (grossYear < 15000) {
    cons.push('Low stipend compared to Northern and Western Europe');
  }
  if (!isEmployee && !isSocialCovered) {
    cons.push('No pension contributions built up during the PhD');
  }
  if (english !== null && english < 40) {
    cons.push(`Daily life needs the local language (${english}% of people can hold a conversation in English)`);
  }
  if (winterC <= -3) {
    cons.push(`Real winters (around ${winterC}°C) — pack a proper coat`);
  }
  if (data.description?.cons) cons.push(...data.description.cons);

  const warnings = [];
  if (netIncome < costOfLiving) {
    warnings.push("The documented pay doesn't cover the estimated living costs. Plan on savings, a side job or a top-up.");
  }
  if (costOfLiving > 1400) {
    warnings.push(`High living costs: about €${costOfLiving.toLocaleString('en-US')} a month on a student-style budget`);
  }
  if (data.description?.warnings) warnings.push(...data.description.warnings);

  return {
    id: data.id,
    name: data.name,
    code,
    region: REGIONS[data.id] || 'Europe',
    capital: data.capital,
    currency: data.stipend.local.currency,
    durationYears: data.phd_system.typical_duration_years,
    duration: `${data.phd_system.typical_duration_years} years`,
    status,
    grossSalary: Math.round(grossYear / 12),
    netIncome,
    isTaxable,
    deductionsPercent,
    taxCovers: tax?.covers ?? null,
    payBasis: data.stipend.local?.description ?? null,
    payStructure: data.stipend.pay_structure,
    payScale: payScaleList,
    netIncomeMin: Math.min(...payScaleList.map((s) => s.netMonthly)),
    netIncomeMax: Math.max(...payScaleList.map((s) => s.netMonthly)),
    tuitionFeesEU: data.tuition_fees.eu_students_eur_per_year || 0,
    tuitionFeesNonEU: data.tuition_fees.non_eu_students_eur_per_year || 0,
    fundedFeesEU: data.tuition_fees.funded.eu_eur_per_year,
    fundedFeesNonEU: data.tuition_fees.funded.non_eu_eur_per_year,
    fundedFeesBasis: data.tuition_fees.funded.basis,
    costOfLiving,
    costOfLivingLow: data.cost_of_living.low_eur_per_month,
    costOfLivingHigh: data.cost_of_living.high_eur_per_month,
    costBasis: data.cost_of_living.local?.description ?? null,
    priceIndex,
    foodIndex: data.cost_of_living.food_index,
    foodIndexYear: data.cost_of_living.food_index_year,
    priceLevel: priceLevelFromIndex(priceIndex),
    fundingSources,
    postStudyVisaMonths,
    euFreeMovement: data.visa_and_work_rights.eu_free_movement !== false,
    happinessIndex: happiness,
    englishPercent: english,
    englishNote: data.english_speakers_note ?? null,
    phdFromAbroad: data.phd_from_abroad_percent === null ? null : { percent: data.phd_from_abroad_percent, year: data.phd_from_abroad_year },
    climate: { summerC, winterC },
    portals: data.contact_portals,
    sources: [
      ...data.sources,
      ...(tax?.sources ?? []).map((s) => ({ topic: 'deductions', ...s, accessed: taxRules.accessed })),
    ],
    overview: data.description?.overview
      || `PhD candidates in ${data.name} typically have ${status.toLowerCase()} status and finish in about ${data.phd_system.typical_duration_years} years.`,
    pros,
    cons,
    warnings
  };
}
