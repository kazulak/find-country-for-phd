/** Every internal link and asset goes through here: the site lives under a base path. */
export const base = import.meta.env.BASE_URL;
export const countryUrl = (id: string) => `${base}countries/${id}/`;
export const flagUrl = (code: string) => `${base}flags/${code.toLowerCase()}.svg`;

/** €1,234, with a real minus sign for shortfalls. */
export const euro = (n: number) => `${n < 0 ? '−' : ''}€${Math.abs(Math.round(n)).toLocaleString('en-GB')}`;

export const STATUS_LABEL = {
  Employed: 'Employed',
  Fellowship: 'Stipend + social security',
  Student: 'Stipend',
} as const;
