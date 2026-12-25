/** Turns data/apply.yaml into what /apply/ and the country pages show, and lists every problem in it. */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const ROUTES = ['job', 'round', 'both'];
export const SUPERVISOR = ['yes', 'helps', 'no', 'varies', 'unknown'];

/** '2027-02-16' -> '16 February 2027'; a month alone ('2026-10') is allowed when no day was published. */
export function dateText(date) {
  const [y, m, d] = date.split('-').map(Number);
  return `${d ? `${d} ` : ''}${MONTHS[m - 1]} ${y}`;
}

export function applyProblems(data, countryIds) {
  const problems = [];
  const { accessed, ...countries } = data;
  const isDate = (s) => {
    if (typeof s !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])(-\d{2})?$/.test(s)) return false;
    return s.length === 7 || new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
  };
  const isLink = (l) => l && typeof l.url === 'string' && l.url.startsWith('https://');
  if (!isDate(accessed)) problems.push('accessed is not a date');
  for (const id of countryIds) if (!countries[id]) problems.push(`${id} is missing`);
  for (const [id, c] of Object.entries(countries)) {
    if (!countryIds.includes(id)) problems.push(`${id} is not a country`);
    if (!ROUTES.includes(c.route)) problems.push(`${id}: route "${c.route}"`);
    if (!SUPERVISOR.includes(c.supervisor)) problems.push(`${id}: supervisor "${c.supervisor}"`);
    if (c.supervisor === 'unknown' && c.supervisor_note) problems.push(`${id}: a supervisor_note needs an answer`);
    if (!c.how) problems.push(`${id}: how is missing`);
    for (const d of c.dates ?? []) {
      if (!isDate(d.date)) problems.push(`${id}: date "${d.date}"`);
      if (!d.what || !isLink(d)) problems.push(`${id}: a date needs what and an https url`);
    }
    for (const l of [...(c.where ?? []), ...(c.sources ?? [])]) if (!l.title || !isLink(l)) problems.push(`${id}: a link needs a title and an https url`);
    if (!(c.dates?.length || c.sources?.length)) problems.push(`${id}: no source`);
  }
  return problems;
}

export function toApply(data, countryIds) {
  const problems = applyProblems(data, countryIds);
  if (problems.length) throw new Error(`apply.yaml: ${problems.join('; ')}`);
  const { accessed, ...countries } = data;
  const byCountry = Object.fromEntries(Object.entries(countries).map(([id, c]) => [id, {
    route: c.route,
    supervisor: c.supervisor,
    supervisorNote: c.supervisor_note ?? null,
    how: c.how,
    where: c.where ?? [],
    dates: (c.dates ?? []).map((d) => ({ ...d, text: dateText(d.date) })).sort((a, b) => a.date.localeCompare(b.date)),
    sources: c.sources ?? [],
  }]));
  // By month of the year, because most rounds come back at about the same time
  const all = Object.entries(byCountry).flatMap(([country, c]) => c.dates.map((d) => ({ country, ...d })));
  const calendar = MONTHS.map((month, i) => ({
    month,
    dates: all.filter((d) => Number(d.date.slice(5, 7)) === i + 1)
      .sort((a, b) => (a.date.slice(8) || '99').localeCompare(b.date.slice(8) || '99') || a.country.localeCompare(b.country)),
  }));
  return { accessed, countries: byCountry, calendar };
}
