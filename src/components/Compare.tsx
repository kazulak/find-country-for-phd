import React, { useEffect, useState } from 'react';
import { countries, type Country } from '../data/countries';
import { countryUrl, euro, flagUrl, STATUS_LABEL } from '../lib/format';
import { leftOver } from '../../lib/score-engine.js';
import { usePassport } from '../lib/passport';
import './Compare.css';

const MAX = 4;
const byName = [...countries].sort((a, b) => a.name.localeCompare(b.name));
const find = (id: string) => countries.find((c) => c.id === id);

const PAY_RULE: Record<Country['payStructure'], string> = {
  steps: 'Rises or varies by contract',
  flat_rate: 'One flat national rate',
  minimum_only: 'Legal minimum, can be more',
  set_per_position: 'Set per position',
};
const perYear = (n: number) => (n === 0 ? 'None' : `${euro(n)} a year`);

interface Row {
  label: string;
  show: (c: Country, isEu: boolean) => React.ReactNode;
  /** Figure to compare; `best` says which end is better. Rows without one are not judged. */
  value?: (c: Country, isEu: boolean) => number | null;
  best?: 'high' | 'low';
}

const GROUPS: { title: string; rows: Row[] }[] = [
  {
    title: 'Money, per month',
    rows: [
      { label: 'Net pay, first year', show: (c) => euro(c.netIncome), value: (c) => c.netIncome, best: 'high' },
      { label: 'Net pay, all levels', show: (c) => (c.netIncomeMax > c.netIncomeMin ? `${euro(c.netIncomeMin)}–${c.netIncomeMax.toLocaleString('en-GB')}` : euro(c.netIncome)) },
      { label: 'Living costs', show: (c) => `${euro(c.costOfLivingLow)}–${c.costOfLivingHigh.toLocaleString('en-GB')}`, value: (c) => c.costOfLiving, best: 'low' },
      { label: 'Left over after costs and fees', show: (c, eu) => euro(leftOver(c, eu)), value: leftOver, best: 'high' },
    ],
  },
  {
    title: 'The position',
    rows: [
      { label: 'How you are paid', show: (c) => STATUS_LABEL[c.status] },
      { label: 'How pay is set', show: (c) => PAY_RULE[c.payStructure] },
      { label: 'Usual length', show: (c) => c.duration },
      { label: 'Fees if funded', show: (c, eu) => perYear(eu ? c.fundedFeesEU : c.fundedFeesNonEU), value: (c, eu) => (eu ? c.fundedFeesEU : c.fundedFeesNonEU), best: 'low' },
      { label: 'Fees at list price', show: (c, eu) => perYear(eu ? c.tuitionFeesEU : c.tuitionFeesNonEU), value: (c, eu) => (eu ? c.tuitionFeesEU : c.tuitionFeesNonEU), best: 'low' },
    ],
  },
  {
    title: 'Life there',
    rows: [
      { label: 'Stay after the PhD (non-EU)', show: (c) => `${c.postStudyVisaMonths} months`, value: (c) => c.postStudyVisaMonths, best: 'high' },
      { label: 'Prices (EU average is 100)', show: (c) => c.priceIndex, value: (c) => c.priceIndex, best: 'low' },
      { label: 'Life satisfaction (0–10)', show: (c) => c.happinessIndex ?? 'No data', value: (c) => c.happinessIndex, best: 'high' },
      { label: 'January / July in the capital', show: (c) => `${c.climate.winterC}°C / ${c.climate.summerC}°C`.replace('-', '−') },
    ],
  },
];

export default function Compare() {
  const passport = usePassport();
  const isEu = passport === 'eu';
  const [ids, setIds] = useState<string[]>(['germany', 'netherlands', 'united_kingdom']);

  useEffect(() => {
    const wanted = (new URLSearchParams(location.search).get('c') ?? '').split(',').filter((id, i, all) => find(id) && all.indexOf(id) === i);
    if (wanted.length) setIds(wanted.slice(0, MAX));
  }, []);

  const update = (next: string[]) => {
    setIds(next);
    history.replaceState(null, '', `?c=${next.join(',')}`);
  };
  const chosen = ids.map((id) => find(id)!);

  const isBest = (row: Row, c: Country) => {
    if (!row.value || chosen.length < 2) return false;
    const values = chosen.map((x) => row.value!(x, isEu)).filter((v): v is number => v !== null);
    const target = row.best === 'high' ? Math.max(...values) : Math.min(...values);
    // No winner to point at when everyone ties
    return row.value(c, isEu) === target && values.some((v) => v !== target);
  };

  return (
    <div className="compare">
      {ids.length < MAX && (
        <div className="field add">
          <label htmlFor="compare-add">Add a country</label>
          <select id="compare-add" className="select" value="" onChange={(e) => update([...ids, e.target.value])}>
            <option value="" disabled>Choose…</option>
            {byName.filter((c) => !ids.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      )}

      {chosen.length === 0 ? <p>Add a country to start.</p> : (
        <div className="scroller" role="region" aria-label="Comparison table" tabIndex={0}>
          <table style={{ minWidth: `${9 + chosen.length * 10}rem` }}>
            <thead>
              <tr>
                <td></td>
                {chosen.map((c) => (
                  <th key={c.id} scope="col">
                    <img className="flag" src={flagUrl(c.code)} alt="" width="27" height="18" />
                    <a href={countryUrl(c.id)}>{c.name}</a>
                    <button type="button" className="remove" onClick={() => update(ids.filter((id) => id !== c.id))}>Remove<span className="sr-only"> {c.name}</span></button>
                  </th>
                ))}
              </tr>
            </thead>
            {GROUPS.map((group) => (
              <tbody key={group.title}>
                <tr className="group"><th scope="rowgroup" colSpan={chosen.length + 1}><span>{group.title}</span></th></tr>
                {group.rows.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    {chosen.map((c) => (
                      <td key={c.id} className={isBest(row, c) ? 'best' : undefined}>
                        {row.show(c, isEu)}{isBest(row, c) && <span className="sr-only"> (best of these)</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
      <p className="small muted">Bold with a blue bar marks the best figure in a row. Fees and what is left over are for {isEu ? 'an EU, EEA or Swiss' : 'a non-EU'} passport; change it at the top of the page.</p>
    </div>
  );
}
