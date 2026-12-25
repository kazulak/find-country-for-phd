/**
 * Shortlist scoring. Two separate ideas, kept separate on purpose:
 *
 *  - Must-haves exclude a country and say why.
 *  - Priorities only change the order.
 *
 * Each priority runs from the weakest of the compared countries (0) to the best (100),
 * except money, where 0 means nothing is left at the end of the month. The total is the
 * weighted average, so it only means something relative to the other countries.
 */

/** Net pay minus living costs and the fees a funded candidate pays, EUR per month. */
export function leftOver(country, isEu) {
  const fees = isEu ? country.fundedFeesEU : country.fundedFeesNonEU;
  return Math.round(country.netIncome - country.costOfLiving - fees / 12);
}

/** Net pay minus a room in a shared flat and the fees a funded candidate pays, EUR per month. Food and the rest come out of this. */
export function leftAfterRoom(city, isEu) {
  const fees = isEu ? city.fundedFeesEU : city.fundedFeesNonEU;
  return Math.round(city.netIncome - city.rent - fees / 12);
}

/** The same after a month of public transport, where we have a price for it. */
export const leftAfterTravel = (city, isEu) => leftAfterRoom(city, isEu) - (city.transport?.eur ?? 0);

/** Whether post-PhD stay rules matter: always for non-EU citizens, and for everyone where there is no free movement. */
export const needsPermit = (country, isEu) => !isEu || !country.euFreeMovement;

const SECURITY = { Employed: 100, Fellowship: 50, Student: 0 };
const SECURITY_TEXT = {
  Employed: 'Employment contract',
  Fellowship: 'Stipend with social security',
  Student: 'Stipend, no pension built up',
};

const euro = (n) => `${n < 0 ? '−' : ''}€${Math.abs(n).toLocaleString('en-GB')}`;

/** value() is what gets scored; text() is the real figure shown next to the bar. */
export const PRIORITIES = {
  money: {
    label: 'Money left each month',
    hint: 'Net pay minus living costs and fees',
    value: (c, isEu) => leftOver(c, isEu),
    text: (c, isEu) => euro(leftOver(c, isEu)),
    floor: 0,
  },
  security: {
    label: 'Contract and pension',
    hint: 'A job beats a stipend with social security, which beats a plain stipend',
    value: (c) => SECURITY[c.status],
    text: (c) => SECURITY_TEXT[c.status],
  },
  stay: {
    label: 'Time to find a job afterwards',
    hint: 'How long non-EU graduates may stay to look for work',
    value: (c) => c.postStudyVisaMonths,
    text: (c) => `${c.postStudyVisaMonths} months`,
    nonEuOnly: true,
  },
  happiness: {
    label: 'Life satisfaction',
    hint: 'How people there rate their lives (World Happiness Report)',
    value: (c) => c.happinessIndex,
    text: (c) => (c.happinessIndex === null ? 'No data' : `${c.happinessIndex} / 10`),
  },
  english: {
    label: 'Getting by in English',
    hint: 'Share of people who can hold a conversation in English. Norway and Switzerland have no figure, so they score in the middle',
    value: (c) => c.englishPercent,
    text: (c) => (c.englishPercent === null ? 'No data' : `${c.englishPercent}% speak it`),
  },
  winters: {
    label: 'Mild winters',
    hint: 'Average January temperature in the capital',
    value: (c) => c.climate.winterC,
    text: (c) => `${String(c.climate.winterC).replace('-', '−')}°C in January`,
  },
  length: {
    label: 'Shorter programme',
    hint: 'Nominal length; many people take longer',
    value: (c) => -c.durationYears,
    text: (c) => c.duration,
  },
};

export const MUST_HAVES = {
  contract: {
    label: 'An employment contract',
    test: (c) => c.status === 'Employed',
    reason: (c) => `PhDs are usually on a stipend (${c.status === 'Fellowship' ? 'with' : 'without'} social security)`,
  },
  covers: {
    label: 'Pay that covers living costs',
    test: (c, isEu) => leftOver(c, isEu) >= 0,
    reason: (c, isEu) => `Pay falls ${euro(-leftOver(c, isEu))} a month short`,
  },
  stay12: {
    label: 'At least 12 months to find a job afterwards',
    test: (c, isEu) => !needsPermit(c, isEu) || c.postStudyVisaMonths >= 12,
    reason: (c) => `Only ${c.postStudyVisaMonths} months to stay after the PhD`,
    nonEuOnly: true,
  },
};

/** Countries within this many points of the leader are too close to separate. */
export const CLOSE_CALL = 5;

/**
 * @param {object[]} countries flat countries (see country-model.js)
 * @param {{isEu?: boolean, mustHaves?: string[], weights?: Record<string, number>}} prefs
 * @returns {{ranked: object[], excluded: object[], closeCalls: number}}
 */
export function rankCountries(countries, { isEu = true, mustHaves = [], weights = {} } = {}) {
  const active = Object.keys(PRIORITIES)
    .filter((key) => weights[key] > 0 && !(PRIORITIES[key].nonEuOnly && isEu));

  const scales = Object.fromEntries(active.map((key) => {
    const { value, floor } = PRIORITIES[key];
    const values = countries.map((c) => value(c, isEu)).filter((v) => v !== null);
    return [key, { min: floor ?? Math.min(...values), max: Math.max(...values) }];
  }));

  const score = (key, country) => {
    const v = PRIORITIES[key].value(country, isEu);
    if (v === null) return 50; // Missing data scores neutral rather than guessing a value.
    const { min, max } = scales[key];
    return max === min ? 100 : Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100));
  };

  const ranked = [];
  const excluded = [];
  for (const country of countries) {
    const failed = mustHaves
      .map((key) => MUST_HAVES[key])
      .filter((m) => m && !(m.nonEuOnly && isEu) && !m.test(country, isEu));
    if (failed.length > 0) {
      excluded.push({ country, reasons: failed.map((m) => m.reason(country, isEu)) });
      continue;
    }
    const parts = active.map((key) => ({
      key,
      label: PRIORITIES[key].label,
      text: PRIORITIES[key].text(country, isEu),
      score: Math.round(score(key, country)),
      weight: weights[key],
    }));
    const total = active.reduce((sum, key) => sum + weights[key], 0);
    const points = total === 0 ? null : active.reduce((sum, key) => sum + score(key, country) * weights[key], 0) / total;
    ranked.push({ country, points, parts });
  }

  ranked.sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.country.name.localeCompare(b.country.name));
  excluded.sort((a, b) => a.country.name.localeCompare(b.country.name));
  const closeCalls = ranked[0]?.points == null ? 0 : ranked.filter((r) => ranked[0].points - r.points <= CLOSE_CALL).length;
  return { ranked, excluded, closeCalls };
}
