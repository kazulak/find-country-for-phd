import React, { useEffect, useState } from 'react';
import { countries, meta } from '../data/countries';
import { cities, citiesIn } from '../data/cities';
import { taxRules } from '../data/tax';
import { HAS_FIELDS } from '../data/fields';
import { base, cityUrl, countryUrl, euro, flagUrl, foodPrices, withThe } from '../lib/format';
import { usePassport } from '../lib/passport';
import { offerResult, typicalPay, type Offer } from '../../lib/offers.js';
import Amount from './Amount';
import './Budget.css';
import './SideBySide.css';
import './Offers.css';

const MAX = 3;
const KEY = 'offers';
const rates = meta.automated_sources.exchange_rates!.rates!;
const byName = [...countries].sort((a, b) => a.name.localeCompare(b.name));

const blank = (place: string): Offer => ({ place, pay: null, currency: 'EUR', beforeTax: false, months: null, room: null, transport: null, other: 0, fees: null });
const START = [blank('munich'), blank('delft')];

/** A place is a city id, or "in:germany" for a city that is not on the list. */
function placeOf(id: string) {
  const city = cities.find((c) => c.id === id) ?? null;
  const country = countries.find((c) => c.id === (city ? city.countryId : id.replace('in:', '')));
  return country ? { city, country, name: city?.name ?? `Elsewhere in ${withThe(country.name)}`, url: city ? cityUrl(city.id) : countryUrl(country.id) } : null;
}

const isAmount = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0);
/** Saved offers come from this browser, but may be from an older version of the page. */
function load(): Offer[] | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!Array.isArray(saved)) return null;
    const usable = saved.filter((o) => o && typeof o.place === 'string' && placeOf(o.place) && (o.currency === 'EUR' || o.currency === placeOf(o.place)!.country.currency)
      && [o.pay, o.months, o.room, o.fees, o.transport ?? null].every(isAmount) && typeof o.other === 'number' && isAmount(o.other)).slice(0, MAX)
      // Before the travel pass had its own field, people counted it in "other"
      .map((o) => ({ ...blank(o.place), ...(o.other > 0 ? { transport: 0 } : {}), ...o, beforeTax: o.beforeTax === true }));
    return usable.length ? usable : null;
  } catch { return null; }
}

/** What happens to the pay that was typed in. */
function payHint({ offer, country, deducted }: { offer: Offer; country: (typeof countries)[number]; deducted: number }) {
  if (!offer.beforeTax) return offer.pay === null ? 'Typical first-year pay there. Replace it with your offer.' : undefined;
  if (!country.isTaxable) return `${deducted ? `Contributions take ${deducted}%.` : 'We take nothing off, as PhD stipends here are not taxed.'} If yours is a taxed job, enter the pay after tax.`;
  return `Tax and contributions take about ${deducted}% of this in ${taxRules.year}.${country.taxCovers ? ` ${country.taxCovers}` : ''}`;
}

export default function Offers() {
  const isEu = usePassport() === 'eu';
  const [offers, setOffers] = useState<Offer[]>(START);
  const [saved, setSaved] = useState(false);
  useEffect(() => { const mine = load(); if (mine) { setOffers(mine); setSaved(true); } }, []);

  const save = (next: Offer[]) => {
    setOffers(next);
    setSaved(true);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: keep them for this page only */ }
  };
  const change = (i: number, part: Partial<Offer>) => save(offers.map((o, j) => (j === i ? { ...o, ...part } : o)));
  const reset = () => {
    setOffers(START);
    setSaved(false);
    try { localStorage.removeItem(KEY); } catch { /* nothing was stored */ }
  };

  const rows = offers.map((offer) => {
    const place = placeOf(offer.place)!;
    return { offer, ...place, ...offerResult(offer, { ...place, isEu, rates, taxRules }) };
  });
  type Result = (typeof rows)[number];
  const roomMissing = rows.filter((r) => r.room === 0);
  const anyOther = rows.some((r) => r.offer.other > 0);
  const table: { label: string; show: (r: Result) => React.ReactNode; value?: (r: Result) => number | null; low?: boolean }[] = [
    { label: 'Pay after tax', show: (r) => euro(r.net), value: (r) => r.net },
    { label: 'Compared with typical pay there', show: (r) => (Math.abs(r.net - r.typicalNet) < 10 ? 'About the same' : `${euro(Math.abs(r.net - r.typicalNet))} ${r.net > r.typicalNet ? 'more' : 'less'}`) },
    { label: 'Room', show: (r) => (r.room ? `${euro(r.room)}${r.roomShare ? `, ${r.roomShare}% of pay` : ''}` : 'Not filled in'), value: (r) => r.room || null, low: true },
    { label: 'Travel pass', show: (r) => (r.transport ? euro(r.transport) : r.offer.transport === 0 ? 'None' : r.city?.transport ? 'Free' : 'No data'), value: (r) => (r.city?.transport || r.offer.transport !== null ? r.transport : null), low: true },
    { label: 'University fees', show: (r) => (r.fees ? euro(r.fees / 12) : 'None') },
    ...(anyOther ? [{ label: 'Your other costs', show: (r: Result) => (r.offer.other ? euro(r.offer.other) : 'Not filled in') }] : []),
    { label: anyOther ? 'Left each month' : 'Left for food and everything else', show: (r) => euro(r.left), value: (r) => r.left },
    { label: 'The same at EU-average prices', show: (r) => euro(r.atEuPrices), value: (r) => r.atEuPrices },
    { label: 'Length', show: (r) => `${r.months} months` },
    { label: anyOther ? 'Left over the whole contract' : 'Before food, over the whole contract', show: (r) => euro(r.total), value: (r) => r.total },
  ];
  const isBest = (row: (typeof table)[number], r: Result) => {
    if (!row.value || rows.length < 2) return false;
    const values = rows.map(row.value).filter((v): v is number => v !== null);
    return row.value(r) === (row.low ? Math.min(...values) : Math.max(...values)) && values.some((v) => v !== values[0]);
  };

  return (
    <div className="offers">
      <form onSubmit={(e) => e.preventDefault()}>
        {rows.map((r, i) => {
          const { offer, country, city } = r;
          const id = (field: string) => `offer-${i + 1}-${field}`;
          return (
            <fieldset key={i} className="offer">
              <legend>Offer {i + 1}<span className="sr-only">: {r.name}</span></legend>
              <div className="field">
                <label htmlFor={id('place')}>Where</label>
                <select id={id('place')} className="select" value={offer.place} onChange={(e) => change(i, { ...blank(e.target.value), other: offer.other })}>
                  {byName.map((c) => (
                    <optgroup key={c.id} label={c.name}>
                      {citiesIn(c.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      <option value={`in:${c.id}`}>Elsewhere in {withThe(c.name)}</option>
                    </optgroup>
                  ))}
                </select>
              </div>
              <Amount
                id={id('pay')} label="Pay" currency={offer.currency} value={offer.pay ?? typicalPay(offer, { country, city, rates })} onChange={(pay) => change(i, { pay })}
                hint={payHint(r)}
              />
              {HAS_FIELDS.includes(country.id) && <p className="hint">Pay here can depend on your field. <a href={`${base}fields/`}>See how much</a></p>}
              <div className="choices">
                <div className="field">
                  <label htmlFor={id('tax')}>That is</label>
                  <select id={id('tax')} className="select" value={offer.beforeTax ? 'before' : 'after'} onChange={(e) => change(i, { beforeTax: e.target.value === 'before' })}>
                    <option value="after">After tax</option>
                    <option value="before">Before tax</option>
                  </select>
                </div>
                {country.currency !== 'EUR' && (
                  <div className="field">
                    <label htmlFor={id('currency')}>In</label>
                    <select id={id('currency')} className="select" value={offer.currency} onChange={(e) => change(i, { currency: e.target.value })}>
                      <option value="EUR">EUR</option>
                      <option value={country.currency}>{country.currency}</option>
                    </select>
                  </div>
                )}
              </div>
              <Amount id={id('room')} label="Room" value={r.room} onChange={(room) => change(i, { room })} hint={city ? (offer.room === null ? `A room in a shared flat in ${city.name}.` : undefined) : 'We have no price for this place, so fill in your own.'} />
              <Amount id={id('transport')} label="Travel pass" value={r.transport} onChange={(transport) => change(i, { transport })} hint={city?.transport ? <><a href={`${cityUrl(city.id)}#travel-pass`}>What it covers</a>. Set it to 0 if you walk or cycle.</> : 'We have no price for this place, so fill in your own.'} />
              <Amount id={id('other')} label="Food and the rest" value={offer.other} onChange={(other) => change(i, { other })} hint={`${foodPrices(country)} With rent and transport, living costs in ${withThe(country.name)} are put at ${euro(country.costOfLivingLow)}–${country.costOfLivingHigh.toLocaleString('en-GB')}.`} />
              <Amount id={id('fees')} label="University fees" per="a year" value={r.fees} onChange={(fees) => change(i, { fees })} />
              <Amount id={id('months')} label="Contract length" currency="" per="months" step={1} value={r.months} onChange={(months) => change(i, { months })} />
              {offers.length > 1 && <button type="button" className="remove" onClick={() => save(offers.filter((_, j) => j !== i))}>Remove<span className="sr-only"> offer {i + 1}, {r.name}</span></button>}
            </fieldset>
          );
        })}
      </form>
      <p className="actions">
        {offers.length < MAX && <button type="button" className="btn" onClick={() => save([...offers, blank(cities.find((c) => !offers.some((o) => o.place === c.id) && c.id === 'poznan')?.id ?? 'london')])}>Add an offer</button>}
        {saved && <button type="button" className="btn" onClick={reset}>Clear my offers</button>}
      </p>

      <section aria-labelledby="offers-result" className="compare">
        <h2 id="offers-result">Side by side</h2>
        <div className="scroller" role="region" aria-label="Your offers side by side" tabIndex={0}>
          <table style={{ minWidth: `${7 + rows.length * 7.4}rem` }}>
            <thead>
              <tr>
                <td></td>
                {rows.map((r, i) => <th key={i} scope="col"><img className="flag" src={flagUrl(r.country.code)} alt="" width="27" height="18" /><a href={r.url}>{r.name}</a></th>)}
              </tr>
            </thead>
            <tbody>
              {table.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {rows.map((r, i) => <td key={i} className={isBest(row, r) ? 'best' : undefined}>{row.show(r)}{isBest(row, r) && <span className="sr-only"> (best of these)</span>}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {roomMissing.length > 0 && <p><strong>{roomMissing.map((r) => r.name).join(' and ')}: add the room price</strong>, or the result looks better than it is.</p>}
        <p className="small muted">Euros a month unless it says otherwise. Bold with a blue bar marks the best figure in a row. The whole contract assumes the same pay, room and costs all the way through; most salaries and rents go up. The travel pass is what a resident pays for a month. EU-average prices use the Eurostat price level of the country, not the city.</p>
      </section>
    </div>
  );
}
