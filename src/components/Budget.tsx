import React, { useEffect, useState } from 'react';
import { countries, type Country } from '../data/countries';
import { cities, citiesIn, type City } from '../data/cities';
import { fieldPay } from '../data/fields';
import { base, cityUrl, countryUrl, euro, foodPrices, withThe } from '../lib/format';
import { usePassport, type Passport } from '../lib/passport';
import Amount from './Amount';
import './Budget.css';

const fundedFee = (c: Country, p: Passport) => (p === 'eu' ? c.fundedFeesEU : c.fundedFeesNonEU);
const listFee = (c: Country, p: Passport) => (p === 'eu' ? c.tuitionFeesEU : c.tuitionFeesNonEU);
const byName = [...countries].sort((a, b) => a.name.localeCompare(b.name));

export default function Budget() {
  const passport = usePassport();
  const [country, setCountry] = useState<Country>(byName.find((c) => c.id === 'germany') ?? byName[0]);
  const [step, setStep] = useState(0);
  const [pay, setPay] = useState(country.netIncome);
  const [field, setField] = useState(''); // only where pay depends on it
  const [city, setCity] = useState<City | null>(null); // null = living costs for the country as a whole
  const [room, setRoom] = useState(0);
  const [transport, setTransport] = useState(0);
  const [other, setOther] = useState(0); // food and the rest, when a city is picked
  const [living, setLiving] = useState(country.costOfLiving);
  const [ownFees, setFees] = useState<number | null>(null); // null = the funded fee for this country and passport
  const [extraIn, setExtraIn] = useState(0);
  const [extraOut, setExtraOut] = useState(0);

  function pick(next: Country, town: City | null = null) {
    const level = town?.payStep ? next.payScale.findIndex((s) => s.label === town.payStep) : 0;
    setCountry(next);
    setCity(town);
    setRoom(town?.rent ?? 0);
    setTransport(town?.transport?.eur ?? 0);
    setField('');
    setStep(level);
    setPay(next.payScale[level].netMonthly);
    setLiving(next.costOfLiving);
    setFees(null);
  }

  function pickField(id: string) {
    const found = fieldPay.germany.fields.find((f) => f.id === id);
    const germany = countries.find((c) => c.id === 'germany')!;
    setField(found?.id ?? '');
    setStep(found?.step ?? 0);
    setPay(germany.payScale[found?.step ?? 0].netMonthly);
  }

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const town = cities.find((c) => c.id === query.get('city')) ?? null;
    const wanted = countries.find((c) => c.id === (town?.countryId ?? query.get('c')));
    if (wanted) pick(wanted, town);
    if (wanted?.id === 'germany' && query.get('field')) pickField(query.get('field')!);
  }, []);
  useEffect(() => { setFees(null); }, [passport]);

  const fees = ownFees ?? fundedFee(country, passport);
  const feesMonthly = Math.round(fees / 12);
  const basics = city ? room + transport + other : living;
  const left = pay + extraIn - basics - feesMonthly - extraOut;
  // Without food the result is not what is left at the end of the month, so don't call it that
  const unfinished = city !== null && other === 0;
  const income = pay + extraIn;
  const spent = [
    ...(city
      ? [{ key: 'living', label: 'Room', amount: room }, { key: 'transport', label: 'Travel pass', amount: transport }, { key: 'other', label: 'Food and the rest', amount: other }]
      : [{ key: 'living', label: 'Living costs', amount: living }]),
    { key: 'fees', label: 'University fees', amount: feesMonthly },
    { key: 'extra', label: 'Your extra costs', amount: extraOut },
  ].filter((s) => s.amount > 0);
  const presets = [
    { label: 'Cheaper city', amount: country.costOfLivingLow },
    { label: 'Middle', amount: country.costOfLiving },
    { label: 'Pricier city', amount: country.costOfLivingHigh },
  ];
  const funded = fundedFee(country, passport);
  const list = listFee(country, passport);

  return (
    <div className="budget">
      <form onSubmit={(e) => e.preventDefault()}>
        <div className="field">
          <label htmlFor="budget-country">Country</label>
          <select
            id="budget-country"
            className="select"
            value={country.id}
            onChange={(e) => {
              pick(countries.find((c) => c.id === e.target.value)!);
              history.replaceState(null, '', `?c=${e.target.value}`);
            }}
          >
            {byName.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>

        <div className="field">
          <label htmlFor="budget-city">City</label>
          <select
            id="budget-city"
            className="select"
            value={city?.id ?? ''}
            aria-describedby="budget-city-hint"
            onChange={(e) => {
              const town = cities.find((c) => c.id === e.target.value) ?? null;
              pick(country, town);
              history.replaceState(null, '', `?c=${country.id}${town ? `&city=${town.id}` : ''}`);
            }}
          >
            <option value="">Not sure yet</option>
            {citiesIn(country.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <p id="budget-city-hint" className="hint">Pick one to use what a room costs there.</p>
        </div>

        <fieldset>
          <legend>Coming in</legend>
          {country.id === 'germany' && (
            <div className="field">
              <label htmlFor="budget-field">Your field</label>
              <select id="budget-field" className="select" value={field} aria-describedby="budget-field-hint" onChange={(e) => pickField(e.target.value)}>
                <option value="">Not chosen</option>
                {fieldPay.germany.fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              <p id="budget-field-hint" className="hint">Sets the most common contract size in DFG projects. <a href={`${base}fields/`}>Pay by field</a></p>
            </div>
          )}
          {country.payScale.length > 1 && (
            <div className="field">
              <label htmlFor="budget-step">Pay level</label>
              <select
                id="budget-step"
                className="select"
                value={step}
                onChange={(e) => { setStep(Number(e.target.value)); setPay(country.payScale[Number(e.target.value)].netMonthly); }}
              >
                {country.payScale.map((s, i) => <option key={s.label} value={i}>{s.label}: {euro(s.netMonthly)}</option>)}
              </select>
            </div>
          )}
          <Amount id="budget-pay" label="Net pay" value={pay} onChange={setPay} hint={(country.payScale[step]?.percent ?? country.deductionsPercent) > 0 ? 'After estimated tax and contributions.' : 'Nothing is deducted from this stipend.'} />
          <Amount id="budget-extra-in" label="Other income" value={extraIn} onChange={setExtraIn} hint="Teaching, savings or family support." />
        </fieldset>

        <fieldset>
          <legend>Going out</legend>
          {city ? (
            <>
              <Amount id="budget-room" label="Room" value={room} onChange={setRoom} hint={<>A room in a shared flat. <a href={cityUrl(city.id)}>Where the {city.name} price comes from</a></>} />
              <Amount id="budget-transport" label="Travel pass" value={transport} onChange={setTransport} hint={city.transport ? <><a href={`${cityUrl(city.id)}#travel-pass`}>What it covers in {city.name}</a>. Set it to 0 if you walk or cycle.</> : 'We have no price for this city, so fill in your own.'} />
              <Amount id="budget-other" label="Food and the rest" value={other} onChange={setOther} hint={`Fill in your own. ${foodPrices(country)} With rent and transport, living costs in ${withThe(country.name)} are put at ${euro(country.costOfLivingLow)}–${country.costOfLivingHigh.toLocaleString('en-GB')}.`} />
            </>
          ) : (
            <>
              <Amount id="budget-living" label="Living costs" value={living} onChange={setLiving} hint="Rent, food, transport and other basics on a student-style budget." />
              <div className="presets" role="group" aria-label="Fill in living costs">
                {presets.map((p) => (
                  <button key={p.label} type="button" className="btn" aria-pressed={living === p.amount} onClick={() => setLiving(p.amount)}>
                    {p.label} <span className="num">{euro(p.amount)}</span>
                  </button>
                ))}
              </div>
              <p className="hint">Rooms alone, for scale: {citiesIn(country.id).map((c, i) => (
                <React.Fragment key={c.id}>{i > 0 && ', '}<a href={cityUrl(c.id)}>{c.name}</a> {euro(c.rent)}</React.Fragment>
              ))}.</p>
            </>
          )}
          <Amount id="budget-fees" label="University fees" per="a year" value={fees} onChange={setFees} hint={`${country.fundedFeesBasis.replace(/\.$/, '')}.`} />
          {list !== funded && (
            <button type="button" className="btn fee-switch" onClick={() => setFees(fees === list ? funded : list)}>
              {fees === list ? `Use the funded fee, ${euro(funded)}` : `Use the list price, ${euro(list)}`}
            </button>
          )}
          <Amount id="budget-extra-out" label="Extra costs" value={extraOut} onChange={setExtraOut} hint="Anything the living costs leave out: flights home, visa fees, a flat of your own." />
        </fieldset>
        <a className="peek" href="#outcome"><strong className="num">{euro(Math.abs(left))} {left < 0 ? 'short each month' : unfinished ? 'left for food and the rest' : 'left each month'}</strong><span>Details</span></a>
      </form>

      <section id="outcome" className="outcome" tabIndex={-1} aria-labelledby="outcome-title">
        <h2 id="outcome-title">{left < 0 ? 'Short each month' : unfinished ? 'Left for food and everything else' : 'Left each month'}</h2>
        <p id="budget-left" className="big num" role="status">{euro(Math.abs(left))}</p>
        <p className="muted">{left >= 0 ? (unfinished ? 'Add food and the rest to see what really stays with you.' : `About ${euro(left * 12)} over a year.`) : `You would need ${euro(-left * 12)} a year from somewhere else.`}</p>

        {income > 0 && (
          <div className="split" aria-hidden="true">
            {spent.map((s) => <span key={s.key} className={`part-${s.key}`} style={{ flexGrow: s.amount }} />)}
            {left > 0 && <span className="part-left" style={{ flexGrow: left }} />}
          </div>
        )}

        <table>
          <tbody>
            <tr><th scope="row">Net pay{extraIn > 0 ? ' and other income' : ''}</th><td className="num">{euro(income)}</td></tr>
            {spent.map((s) => <tr key={s.key}><th scope="row"><i className={`part-${s.key}`} />{s.label}</th><td className="num">{euro(-s.amount)}</td></tr>)}
            <tr className="total"><th scope="row"><i className={left >= 0 ? 'part-left' : 'part-short'} />{left < 0 ? 'Shortfall' : unfinished ? 'Left for the rest' : 'Left over'}</th><td className="num">{euro(left)}</td></tr>
          </tbody>
        </table>
        <p><a href={countryUrl(country.id)}>Where the figures for {withThe(country.name)} come from</a></p>
      </section>
    </div>
  );
}
