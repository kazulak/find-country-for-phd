import React, { useEffect, useState } from 'react';
import { flagUrl } from '../lib/format';
import { usePassport } from '../lib/passport';
import './SideBySide.css';

const MAX = 4;

export interface Row<T> {
  label: string;
  show: (item: T, isEu: boolean) => React.ReactNode;
  /** Figure to compare; `best` says which end is better. Rows without one are not judged. */
  value?: (item: T, isEu: boolean) => number | null;
  best?: 'high' | 'low';
}
export interface Group<T> { title: string; rows: Row<T>[] }

interface Props<T> {
  items: T[];
  groups: Group<T>[];
  start: string[]; // ids shown first
  noun: 'country' | 'city';
  url: (id: string) => string;
  option?: (item: T) => string;
  note: (isEu: boolean) => string;
}

/** Up to four countries or cities next to each other; the choice lives in the page address. */
export default function SideBySide<T extends { id: string; name: string; code: string }>({ items, groups, start, noun, url, option, note }: Props<T>) {
  const isEu = usePassport() === 'eu';
  const [ids, setIds] = useState(start);
  const find = (id: string) => items.find((c) => c.id === id);

  useEffect(() => {
    const wanted = (new URLSearchParams(location.search).get('c') ?? '').split(',').filter((id, i, all) => find(id) && all.indexOf(id) === i);
    if (wanted.length) setIds(wanted.slice(0, MAX));
  }, []);

  const update = (next: string[]) => {
    setIds(next);
    history.replaceState(null, '', `?c=${next.join(',')}`);
  };
  const chosen = ids.map((id) => find(id)!);

  const isBest = (row: Row<T>, item: T) => {
    if (!row.value || chosen.length < 2) return false;
    const values = chosen.map((x) => row.value!(x, isEu)).filter((v): v is number => v !== null);
    const target = row.best === 'high' ? Math.max(...values) : Math.min(...values);
    // No winner to point at when everyone ties
    return row.value(item, isEu) === target && values.some((v) => v !== target);
  };

  return (
    <div className="compare">
      {ids.length < MAX && (
        <div className="field add">
          <label htmlFor="compare-add">Add a {noun}</label>
          <select id="compare-add" className="select" value="" onChange={(e) => update([...ids, e.target.value])}>
            <option value="" disabled>Choose…</option>
            {[...items].sort((a, b) => a.name.localeCompare(b.name)).filter((c) => !ids.includes(c.id))
              .map((c) => <option key={c.id} value={c.id}>{option ? option(c) : c.name}</option>)}
          </select>
        </div>
      )}

      {chosen.length === 0 ? <p>Add a {noun} to start.</p> : (
        <div className="scroller" role="region" aria-label="Comparison table" tabIndex={0}>
          <table style={{ minWidth: `${9 + chosen.length * 10}rem` }}>
            <thead>
              <tr>
                <td></td>
                {chosen.map((c) => (
                  <th key={c.id} scope="col">
                    <img className="flag" src={flagUrl(c.code)} alt="" width="27" height="18" />
                    <a href={url(c.id)}>{c.name}</a>
                    <button type="button" className="remove" onClick={() => update(ids.filter((id) => id !== c.id))}>Remove<span className="sr-only"> {c.name}</span></button>
                  </th>
                ))}
              </tr>
            </thead>
            {groups.map((group) => (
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
      <p className="small muted">Bold with a blue bar marks the best figure in a row. {note(isEu)}</p>
    </div>
  );
}
