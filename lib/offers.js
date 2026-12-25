import { takeHome } from './tax.js';

/**
 * What an actual PhD offer leaves over. An offer is what the person typed in; anything they
 * have not filled in (null) falls back to the sourced figure for that place.
 *
 * @typedef {{place: string, pay: number|null, currency: string, beforeTax: boolean, months: number|null, room: number|null, transport: number|null, other: number, fees: number|null}} Offer
 */

/** Pay in the offer's own currency when nothing is typed in: the usual first-year figure there. */
export function typicalPay(offer, { country, city, rates }) {
  const step = city?.payStep ? country.payScale.find((s) => s.label === city.payStep) : country.payScale[0];
  const eur = offer.beforeTax ? step.grossMonthly : step.netMonthly;
  return Math.round(offer.currency === 'EUR' ? eur : eur * rates[offer.currency]);
}

/** Share of before-tax pay that goes on tax and contributions, at exactly this pay. */
function deductedPercent(eurMonthly, { country, rates, taxRules }) {
  if (!country.isTaxable) return country.deductionsPercent;
  return takeHome(country.id, eurMonthly * 12 * (rates[country.currency] ?? 1), taxRules).percent;
}

export function offerResult(offer, { country, city, isEu, rates, taxRules }) {
  const pay = offer.pay ?? typicalPay(offer, { country, city, rates });
  const eur = offer.currency === 'EUR' ? pay : pay / rates[offer.currency];
  const deducted = offer.beforeTax ? deductedPercent(eur, { country, rates, taxRules }) : 0;
  const net = eur * (1 - deducted / 100);
  const fees = offer.fees ?? (isEu ? country.fundedFeesEU : country.fundedFeesNonEU);
  const room = offer.room ?? city?.rent ?? 0;
  const transport = offer.transport ?? city?.transport?.eur ?? 0;
  const months = offer.months ?? Math.round(country.durationYears * 12);
  const left = Math.round(net - room - transport - fees / 12 - offer.other);
  return {
    net: Math.round(net),
    deducted: Math.round(deducted * 10) / 10,
    typicalNet: city?.netIncome ?? country.netIncome,
    room,
    transport,
    fees,
    months,
    left,
    total: left * months,
    /** The same money at EU-average prices (Eurostat price level of the country). */
    atEuPrices: Math.round(left / (country.priceIndex / 100)),
    roomShare: net > 0 && room > 0 ? Math.round((room / net) * 100) : null,
  };
}
