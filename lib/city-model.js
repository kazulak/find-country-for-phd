/**
 * Maps a city profile (data/cities/*.yaml) and its country to the flat shape the website
 * renders. As in country-model.js, everything derived here traces back to a YAML field.
 */

/** Rent range as published -> euros a month (converted amounts rounded to EUR 10). */
export function rentEur(rent, rates) {
  const toEur = (v) => (rent.currency === 'EUR' ? v : Math.round(v / rates[rent.currency] / 10) * 10);
  const [low, high] = [toEur(rent.low), toEur(rent.high)];
  return { low_eur: low, high_eur: high, eur_per_month: low === high ? low : Math.round((low + high) / 2 / 10) * 10 };
}

/** Hours of daylight on the shortest day, from latitude alone (standard sunrise equation). */
export function shortestDayHours(latitude) {
  const rad = Math.PI / 180;
  const declination = -23.44 * rad;
  // -0.833 degrees: the sun's upper edge on the horizon, with refraction
  const cos = (Math.sin(-0.833 * rad) - Math.sin(latitude * rad) * Math.sin(declination))
    / (Math.cos(latitude * rad) * Math.cos(declination));
  if (cos >= 1) return 0;
  return Math.round(((2 * Math.acos(cos)) / rad / 15) * 10) / 10;
}

export const sizeOf = (population) => (population >= 1_000_000 ? 'big' : population >= 250_000 ? 'medium' : 'small');

export function toFlatCity(data, country, pass = null) {
  const step = data.pay_step ? country.payScale.find((s) => s.label === data.pay_step) : null;
  if (data.pay_step && !step) throw new Error(`${data.id}: no pay step "${data.pay_step}" in ${country.id}`);
  const { rent } = data;
  const fmt = (n) => n.toLocaleString('en-GB');
  return {
    id: data.id,
    name: data.name,
    countryId: country.id,
    countryName: country.name,
    code: country.code,
    lat: data.location.lat,
    lon: data.location.lon,
    netIncome: step ? step.netMonthly : country.netIncome,
    payStep: step ? step.label : null,
    fundedFeesEU: country.fundedFeesEU,
    fundedFeesNonEU: country.fundedFeesNonEU,
    rent: rent.eur_per_month,
    rentLow: rent.low_eur,
    rentHigh: rent.high_eur,
    rentKind: rent.kind,
    rentBills: rent.bills,
    rentDescription: rent.description,
    rentNote: rent.note ?? null,
    rentPublished: `${rent.currency} ${fmt(rent.low)}${rent.high !== rent.low ? `–${fmt(rent.high)}` : ''} a month`,
    rentSource: rent.source,
    transport: pass,
    universities: data.universities,
    population: data.population.value,
    populationYear: data.population.year,
    populationArea: data.population.area ?? null,
    populationSource: data.population.source,
    wikidata: data.wikidata,
    size: sizeOf(data.population.value),
    students: data.students
      ? { value: data.students.value, per100: data.students.per_100_residents, year: data.students.year, area: data.students.area }
      : null,
    survey: data.survey
      ? { satisfied: data.survey.satisfied, housing: data.survey.housing, safeAtNight: data.survey.safe_at_night, newcomers: data.survey.newcomers }
      : null,
    climate: { winterC: data.climate.january_c, summerC: data.climate.july_c },
    shortestDay: shortestDayHours(data.location.lat),
  };
}
