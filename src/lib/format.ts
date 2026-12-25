/** Every internal link and asset goes through here: the site lives under a base path. */
export const base = import.meta.env.BASE_URL;
export const countryUrl = (id: string) => `${base}countries/${id}/`;
export const cityUrl = (id: string) => `${base}cities/${id}/`;
export const flagUrl = (code: string) => `${base}flags/${code.toLowerCase()}.svg`;

/** "in the Netherlands", but "in Germany" */
export const withThe = (country: string) => (/^(Netherlands|United Kingdom|Czech Republic)$/.test(country) ? `the ${country}` : country);

/** "10% more than", "3% less than" or "about the same as" the EU average, from an index where that is 100. */
export const vsEu = (index: number) =>
  `${index === 100 ? 'about the same as' : `${Math.abs(index - 100)}% ${index > 100 ? 'more' : 'less'} than`} the EU average`;

/** One sentence on what food costs in a country, with the year when it is an old figure. */
export const foodPrices = (c: { name: string; foodIndex: number; foodIndexYear: number }) =>
  `Food in ${withThe(c.name)} costs ${vsEu(c.foodIndex)} (${c.foodIndexYear}).`;

/** "1 January 2027", or "January 2027" when only the month is known. */
export const longDate = (date: string) =>
  new Date(date).toLocaleDateString('en-GB', { ...(date.length > 7 ? { day: 'numeric' } : {}), month: 'long', year: 'numeric', timeZone: 'UTC' });

/** €1,234, with a real minus sign for shortfalls. */
export const euro = (n: number) => `${n < 0 ? '−' : ''}€${Math.abs(Math.round(n)).toLocaleString('en-GB')}`;

export const STATUS_LABEL = {
  Employed: 'Employed',
  Fellowship: 'Stipend + social security',
  Student: 'Stipend',
} as const;

/** For matching what people type: "Poznan" should find Poznań. */
export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase();
