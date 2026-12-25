/** Travel passes (data/transport.yaml) -> one monthly price in euros per city. */

const DAYS_IN_MONTH = 365 / 12;
const REQUIRED = ['cities', 'name', 'price', 'currency', 'source'];
const ALLOWED = [...REQUIRED, 'covers', 'days', 'from', 'condition', 'reduced', 'note'];

const toEur = (amount, { currency, days }, rates) =>
  Math.round((amount * (days ? DAYS_IN_MONTH / days : 1)) / (currency === 'EUR' ? 1 : rates[currency]));

/** The price as published: "CHF 91 a month", "GBP 80 for 28 days". */
function published(amount, { currency, days }) {
  const text = amount.toLocaleString('en-GB', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 });
  return `${currency} ${text}${days ? ` for ${days} days` : ' a month'}`;
}

export function toPasses(data, rates) {
  const byCity = {};
  for (const pass of data.passes) {
    const flat = {
      name: pass.name,
      covers: pass.covers ?? null,
      eur: toEur(pass.price, pass, rates),
      published: pass.price ? published(pass.price, pass) : null,
      from: pass.from ?? null,
      condition: pass.condition ?? null,
      reduced: pass.reduced
        ? { eur: toEur(pass.reduced.price, pass, rates), published: published(pass.reduced.price, pass), who: pass.reduced.who }
        : null,
      note: pass.note ?? null,
      source: { ...pass.source, accessed: data.accessed },
    };
    for (const id of pass.cities) byCity[id] = flat;
  }
  return byCity;
}

export function transportProblems(data, cityIds, rates) {
  const problems = [];
  const seen = new Set();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.accessed ?? '')) problems.push('accessed must be a date');
  for (const pass of data.passes) {
    const at = pass.cities?.join(', ') || pass.name;
    for (const key of REQUIRED) if (pass[key] === undefined) problems.push(`${at}: ${key} is missing`);
    for (const key of Object.keys(pass)) if (!ALLOWED.includes(key)) problems.push(`${at}: unknown field "${key}"`);
    for (const id of pass.cities ?? []) {
      if (!cityIds.includes(id)) problems.push(`unknown city "${id}"`);
      if (seen.has(id)) problems.push(`${id} is listed twice`);
      seen.add(id);
    }
    if (typeof pass.price !== 'number' || pass.price < 0) problems.push(`${at}: price must be a number, 0 or more`);
    if (pass.price === 0 && !pass.condition) problems.push(`${at}: a free pass needs a condition saying who gets it`);
    if (pass.currency !== 'EUR' && !rates[pass.currency]) problems.push(`${at}: no exchange rate for ${pass.currency}`);
    if (pass.days !== undefined && ![7, 28].includes(pass.days)) problems.push(`${at}: days is only for 7 or 28-day passes`);
    if (pass.from !== undefined && !/^\d{4}-\d{2}(-\d{2})?$/.test(pass.from)) problems.push(`${at}: from must be a date or a month`);
    if (pass.reduced && !(pass.reduced.price < pass.price && pass.reduced.who)) problems.push(`${at}: reduced needs a lower price and who gets it`);
    if (!pass.source?.title || !/^https:\/\//.test(pass.source?.url ?? '')) problems.push(`${at}: source needs a title and an https link`);
  }
  return problems;
}
