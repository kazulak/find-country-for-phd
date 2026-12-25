/**
 * Take-home pay from the 2026 tax rules in data/tax.yaml: income tax and employee contributions
 * for a single person without children. Every number comes from that file; this one only says how
 * each country puts them together. All amounts are a year's, in the country's own currency.
 */
const pct = (amount, percent) => (amount * percent) / 100;
const above = (amount, limit) => Math.max(0, amount - limit);
const between = (amount, low, high) => Math.min(high, Math.max(low, amount));

/** Tax over bands of [from, percent]. A negative percent takes away again. */
export function bandTax(amount, bands) {
  return bands.reduce((sum, [from, percent], i) => sum + pct(above(Math.min(amount, bands[i + 1]?.[0] ?? Infinity), from), percent), 0);
}
const bandAt = (amount, bands) => bands.findLast(([from], i) => i === 0 || amount > from);
const contributionsOf = (pay, list) => list.reduce((sum, c) => sum + pct(Math.min(pay, c.cap ?? Infinity), c.percent), 0);
const result = (contributions, tax) => ({ contributions, tax: Math.max(0, tax) });

/** Contributions come off first, then a fixed allowance, then the bands. */
const simple = (pay, t) => {
  const contributions = contributionsOf(pay, t.contributions);
  return result(contributions, bandTax(above(pay, contributions + (t.allowance ?? 0)), t.bands));
};

const RULES = {
  cyprus: simple,
  estonia: simple,
  latvia: simple,

  austria(pay, t) {
    const month = pay / t.payments;
    const base = Math.min(month, t.contributions.cap_month);
    const discount = bandAt(month, t.low_pay_discount)[1];
    const regular = pct(base * 12, t.contributions.regular - discount);
    const extra = pct(base * (t.payments - 12), t.contributions.extra - discount);
    const tax = Math.max(0, bandTax(above(month * 12, regular + t.expenses), t.bands) - t.credit);
    return result(regular + extra, tax + pct(above(month * (t.payments - 12), extra + t.extra_pay.exempt), t.extra_pay.percent));
  },

  croatia(pay, t) {
    const month = pay / 12;
    const r = t.pension_relief_month;
    const relief = month <= r.full_to ? Math.min(month, r.amount) : above(r.none_from, month) * r.share;
    const pension = pct(Math.min(pay, t.pension_cap) - relief * 12, t.pension);
    return result(pension, bandTax(above(pay, pension + t.allowance), t.bands));
  },

  denmark(pay, t) {
    const atp = Math.min(pay, t.atp);
    const labour = pct(pay - atp, t.labour_market);
    const income = pay - atp - labour;
    const deductions = Math.min(pct(pay, t.employment_deduction.percent), t.employment_deduction.max)
      + Math.min(pct(above(pay, t.job_deduction.from), t.job_deduction.percent), t.job_deduction.max);
    const tax = pct(above(income, t.personal_allowance), t.bottom)
      + pct(above(income, deductions + t.personal_allowance), t.municipal)
      + bandTax(income, t.higher);
    return result(atp, labour + tax);
  },

  finland(pay, t) {
    const insurance = contributionsOf(pay, t.contributions) + (pay >= t.daily_allowance.from_pay ? pct(pay, t.daily_allowance.percent) : 0);
    const net = above(pay, t.expenses);
    const beforeBasic = above(net, insurance);
    const basic = Math.min(beforeBasic, above(t.basic_deduction.max, pct(above(beforeBasic, t.basic_deduction.max), t.basic_deduction.taper)));
    const taxable = beforeBasic - basic;
    const w = t.work_credit;
    const credit = above(Math.min(pct(pay, w.percent), w.max), pct(between(net, w.taper_from, w.taper_to) - w.taper_from, w.taper));
    const medical = pct(taxable, t.medical_care);
    const broadcasting = Math.min(pct(above(net, t.broadcasting.from), t.broadcasting.percent), t.broadcasting.max);
    return result(insurance + medical, Math.max(0, bandTax(taxable, t.bands) + pct(taxable, t.municipal) - credit) + broadcasting);
  },

  france(pay, t) {
    const low = Math.min(pay, t.ceiling);
    const pension = pct(pay, t.pension.on_all) + pct(low, t.pension.to_ceiling)
      + pct(low, t.extra_pension.to_ceiling) + pct(above(pay, t.ceiling), t.extra_pension.above);
    const csgBase = pct(pay, t.csg.base);
    const taxable = pay - pension - pct(csgBase, t.csg.deductible);
    const gross = bandTax(taxable - Math.min(pct(taxable, t.expenses.percent), t.expenses.max), t.bands);
    const s = t.small_tax_relief;
    const relief = gross <= s.up_to ? above(s.amount, pct(gross, s.percent)) : 0;
    return result(pension + pct(csgBase, t.csg.deductible + t.csg.not_deductible), gross - relief);
  },

  germany(pay, t) {
    const w = t.workplace_pension;
    const employer = pct(pay, w.employer_percent);
    const free = Math.min(employer, w.free_month * 12);
    const insured = pay + employer - free + above(pct((free / w.employer_percent) * 100, w.notional_percent), w.notional_free_month * 12);
    const part = ({ percent, cap }) => pct(Math.min(insured, cap), percent);
    // Payroll works out the tax from the pay itself, without the insured part of the employer's payment.
    const deductible = pct(Math.min(pay, t.pension.cap), t.pension.percent) + pct(Math.min(pay, t.health.cap), t.health.deductible + t.care.percent);
    const x = Math.floor(above(pay, deductible + t.expenses));
    const { free: untaxed, first, second, third, top } = t.formula;
    const y = (x - untaxed) / 10000;
    const z = (x - first[0]) / 10000;
    const tax = Math.floor(x <= untaxed ? 0
      : x <= first[0] ? (first[1] * y + first[2]) * y
        : x <= second[0] ? (second[1] * z + second[2]) * z + second[3]
          : x <= third[0] ? third[1] * x - third[2] : top[0] * x - top[1]);
    const solidarity = Math.min(pct(tax, t.solidarity.percent), pct(above(tax, t.solidarity.from_tax), t.solidarity.phase_in));
    const contributions = part(t.pension) + part(t.unemployment) + part(t.health) + part(t.care) + pct(pay, w.percent);
    return result(contributions, tax + solidarity);
  },

  luxembourg(pay, t) {
    const insurance = contributionsOf(pay, t.contributions);
    const month = pay / 12;
    const c = t.credits;
    const kept = 1 - (between(pay, c.fade_from, c.fade_to) - c.fade_from) / (c.fade_to - c.fade_from);
    const m = t.minimum_wage_credit_month;
    const low = month < m.from || month > m.to ? 0 : (m.amount * Math.min(1, (m.to - month) / (m.to - m.full_to))) * 12;
    const tax = bandTax(above(pay, insurance + t.expenses), t.bands) * (1 + t.solidarity / 100);
    // These credits are paid out even when they are larger than the tax.
    return { contributions: insurance + pct(above(pay, t.care.free), t.care.percent), tax: pay > 0 ? tax - (c.employee + c.co2) * kept - low : 0 };
  },

  malta(pay, t) {
    return result(Math.min(pct(pay, t.social_security.percent), t.social_security.max_week * 52), bandTax(pay, t.bands));
  },

  netherlands(pay, t) {
    const pension = pct(above(pay, t.pension.free), t.pension.percent) + pct(above(pay, t.disability_pension.free), t.disability_pension.percent);
    const taxable = pay - pension;
    const general = above(t.general_credit.max, pct(above(taxable, t.general_credit.taper_from), t.general_credit.taper));
    const work = Math.max(0, bandTax(taxable, t.work_credit));
    return result(pension, bandTax(taxable, t.bands) - general - work);
  },

  norway(pay, t) {
    const pension = pct(pay, t.workplace_pension);
    const minimum = Math.min(pct(pay, t.minimum_deduction.percent), t.minimum_deduction.max);
    return result(pension + pct(pay, t.national_insurance), pct(above(pay, pension + minimum + t.personal_allowance), t.general) + bandTax(pay, t.bracket));
  },

  slovenia(pay, t) {
    const insurance = contributionsOf(pay, t.contributions);
    const a = t.allowance;
    const allowance = a.base + (pay < a.up_to ? above(a.extra, a.taper * pay) : 0);
    return result(insurance + Math.min(pay, t.health_month * 12), bandTax(above(pay, insurance + allowance), t.bands));
  },

  spain(pay, t) {
    const insurance = contributionsOf(pay, t.contributions);
    const net = pay - insurance;
    const r = t.low_pay_reduction;
    const reduction = net >= r.to ? 0
      : net > r.then_from ? above(r.then_max, r.then_taper * (net - r.then_from))
        : above(r.max, r.taper * above(net, r.from));
    const base = above(net, t.expenses + reduction);
    const c = t.low_pay_credit;
    return result(insurance, bandTax(base, t.bands) - bandTax(Math.min(base, t.personal_allowance), t.bands) - above(c.max, pct(above(pay, c.from), c.taper)));
  },

  sweden(pay, t) {
    const units = pay / t.base_amount;
    const [, fixed, share] = bandAt(units, t.basic_allowance);
    const allowance = Math.min(pay, Math.ceil((fixed * t.base_amount + share * pay) / 100) * 100);
    const taxable = pay - allowance;
    const job = pct(above(bandTax(units, t.job_credit) * t.base_amount, allowance), t.municipal);
    const income = Math.min(pct(above(taxable, t.income_credit.from), t.income_credit.percent), t.income_credit.max);
    const local = Math.max(0, pct(taxable, t.municipal) - job - income);
    const fees = Math.min(pct(taxable, t.public_service.percent), t.public_service.max) + pct(taxable, t.burial);
    return result(0, local + bandTax(taxable, t.national) + fees);
  },

  switzerland(pay, t) {
    const insurance = contributionsOf(pay, t.contributions);
    const w = t.workplace_pension;
    const pension = pay < w.from_pay ? 0 : pct(Math.max(w.min_base, Math.min(pay, w.max_pay) - w.free), w.percent);
    const base = pay - insurance - pct(pay, t.assumed_pension);
    const c = t.canton;
    const f = t.federal;
    const canton = bandTax(above(base, c.insurance + between(pct(pay, c.work_percent), c.work_min, c.work_max)), t.canton_bands) * c.multiplier;
    const federal = bandTax(above(base, Math.min(pct(pay, f.insurance_percent), f.insurance_max) + f.travel_and_meals + between(pct(pay, f.work_percent), f.work_min, f.work_max)), t.federal_bands);
    return result(insurance + pension, canton + federal);
  },
};

export const TAXED_COUNTRIES = Object.keys(RULES);

/** What is left of a year's gross pay in local currency, or null where we have no tax rules. */
export function takeHome(countryId, grossYear, rules) {
  if (!Object.hasOwn(RULES, countryId) || !rules[countryId]) return null;
  const pay = Math.max(0, grossYear || 0);
  const { contributions, tax } = RULES[countryId](pay, rules[countryId]);
  const net = pay - contributions - tax;
  return { net, tax, contributions, percent: pay ? (1 - net / pay) * 100 : 0 };
}

export function taxProblems(data) {
  const problems = [];
  const { year, accessed, ...countries } = data;
  if (!Number.isInteger(year)) problems.push('year is missing');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(accessed)) problems.push('accessed is not a date');
  for (const id of TAXED_COUNTRIES) if (!countries[id]) problems.push(`${id} is missing`);
  for (const [id, t] of Object.entries(countries)) {
    if (!TAXED_COUNTRIES.includes(id)) { problems.push(`${id} has no calculation in lib/tax.js`); continue; }
    if (!t.sources?.length) problems.push(`${id}: no source`);
    for (const s of t.sources ?? []) if (!s.title || !s.url?.startsWith('https://')) problems.push(`${id}: a source needs a title and an https url`);
    for (const [key, bands] of Object.entries(t)) {
      if (!Array.isArray(bands) || !Array.isArray(bands[0])) continue;
      if (bands[0][0] !== 0 || bands.some((b, i) => b.some((n) => !Number.isFinite(n)) || (i > 0 && b[0] <= bands[i - 1][0]))) problems.push(`${id}: ${key} must start at 0 and rise`);
    }
    // A raise must never leave anyone with less, except for small documented steps in the rules.
    let before = 0;
    for (let pay = 2000; pay <= 60000; pay += 2000) {
      const { net, percent } = takeHome(id, pay * (LOCAL_SCALE[id] ?? 1), data);
      if (!Number.isFinite(net) || net <= before || percent > 60) { problems.push(`${id}: take-home pay looks wrong at ${pay * (LOCAL_SCALE[id] ?? 1)}`); break; }
      before = net;
    }
  }
  return problems;
}
const LOCAL_SCALE = { denmark: 7.5, norway: 12, sweden: 11 };
