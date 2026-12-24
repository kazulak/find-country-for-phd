import React, { useEffect, useMemo, useState } from 'react';
import { countries } from '../data/countries';
import { MUST_HAVES, PRIORITIES, rankCountries, needsPermit } from '../../lib/score-engine.js';
import { base, countryUrl, flagUrl } from '../lib/format';
import { usePassport, setPassport, type Passport } from '../lib/passport';
import './Shortlist.css';

type Key = keyof typeof PRIORITIES;
type Must = keyof typeof MUST_HAVES;
type Weights = Record<Key, number>;

const LEVELS = [
  { value: 0, label: 'Skip' },
  { value: 1, label: 'A bit' },
  { value: 3, label: 'A lot' },
];
const DEFAULTS: Weights = { money: 3, security: 1, stay: 1, happiness: 1, english: 0, winters: 0, length: 0 };
const PRIORITY_KEYS = Object.keys(PRIORITIES) as Key[];
const MUST_KEYS = Object.keys(MUST_HAVES) as Must[];
const DETAILED = 5;

/** The answers live in the URL, so a shortlist can be bookmarked or sent to a friend. */
function readUrl(): { must: Must[]; weights: Weights; passport: Passport | null } {
  const params = new URLSearchParams(location.search);
  const weights = { ...DEFAULTS };
  for (const key of PRIORITY_KEYS) {
    const value = Number(params.get(key) ?? NaN);
    if (LEVELS.some((l) => l.value === value)) weights[key] = value;
  }
  const passport = params.get('passport');
  return {
    must: (params.get('must') ?? '').split(',').filter((k): k is Must => MUST_KEYS.includes(k as Must)),
    weights,
    passport: passport === 'eu' || passport === 'noneu' ? passport : null,
  };
}

export default function Shortlist() {
  const passport = usePassport();
  const isEu = passport === 'eu';
  const [must, setMust] = useState<Must[]>([]);
  const [weights, setWeights] = useState<Weights>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const saved = readUrl();
    setMust(saved.must);
    setWeights(saved.weights);
    if (saved.passport) setPassport(saved.passport);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams({ passport });
    if (must.length) params.set('must', must.join(','));
    for (const key of PRIORITY_KEYS) if (weights[key] !== DEFAULTS[key]) params.set(key, String(weights[key]));
    history.replaceState(null, '', `?${params.toString().replace(/%2C/g, ',')}`);
    setCopied(false);
  }, [ready, passport, must, weights]);

  const { ranked, excluded, closeCalls } = useMemo(
    () => rankCountries(countries, { isEu, mustHaves: must, weights }),
    [isEu, must, weights],
  );
  const hasPriorities = ranked[0]?.points != null;
  const top = ranked.slice(0, DETAILED);
  const rest = ranked.slice(DETAILED);

  const summary = ranked.length === 0
    ? 'No country meets all of your must-haves.'
    : !hasPriorities
      ? `${ranked.length} countries meet your must-haves. Set a priority to rank them.`
      : closeCalls > 1
        ? `${ranked[0].country.name} comes first, but the top ${closeCalls} are too close to call. Treat them as equals.`
        : `${ranked[0].country.name} comes first by a clear margin.`;

  const share = async () => {
    try { await navigator.clipboard.writeText(location.href); setCopied(true); } catch { /* the address bar has the same link */ }
  };

  return (
    <div className="shortlist">
      <form className="answers" onSubmit={(e) => e.preventDefault()}>
        <fieldset>
          <legend>Your passport</legend>
          <div className="choices two">
            {([['eu', 'EU / EEA / Swiss'], ['noneu', 'Non-EU']] as const).map(([value, label]) => (
              <label key={value}>
                <input type="radio" name="passport" value={value} checked={passport === value} onChange={() => setPassport(value)} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Must-haves</legend>
          <p className="hint">These rule countries out.</p>
          {MUST_KEYS.filter((key) => !(isEu && 'nonEuOnly' in MUST_HAVES[key])).map((key) => (
            <label key={key} className="check">
              <input
                type="checkbox"
                name={`must-${key}`}
                checked={must.includes(key)}
                onChange={(e) => setMust(e.target.checked ? [...must, key] : must.filter((k) => k !== key))}
              />
              <span>{MUST_HAVES[key].label}</span>
            </label>
          ))}
        </fieldset>

        <div role="group" aria-labelledby="priorities-title" className="priorities">
          <h2 id="priorities-title">Priorities</h2>
          <p className="hint">These only change the order.</p>
          {PRIORITY_KEYS.filter((key) => !(isEu && 'nonEuOnly' in PRIORITIES[key])).map((key) => (
            <fieldset key={key}>
              <legend>{PRIORITIES[key].label}</legend>
              <p className="hint">{PRIORITIES[key].hint}</p>
              <div className="choices">
                {LEVELS.map((level) => (
                  <label key={level.value}>
                    <input
                      type="radio"
                      name={key}
                      value={level.value}
                      checked={weights[key] === level.value}
                      onChange={() => setWeights({ ...weights, [key]: level.value })}
                    />
                    <span>{level.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <a className="peek" href="#results">
          <strong>{ranked.length === 0 ? 'No country left' : hasPriorities ? `First: ${ranked[0].country.name}` : `${ranked.length} countries`}</strong><span>See the ranking</span>
        </a>
      </form>

      <section id="results" className="results" tabIndex={-1} aria-labelledby="results-title">
        <div className="results-head">
          <h2 id="results-title">Your ranking</h2>
          <button type="button" className="btn" onClick={share}>{copied ? 'Link copied' : 'Copy link'}</button>
        </div>
        <p className="summary" role="status">{summary}</p>

        <ol className="top plain-list">
          {top.map(({ country, parts }, i) => (
            <li key={country.id} className="result">
              <div className="result-head">
                {hasPriorities && <span className="place num">{i + 1}</span>}
                <img className="flag" src={flagUrl(country.code)} alt="" width="27" height="18" />
                <h3><a href={countryUrl(country.id)}>{country.name}</a></h3>
              </div>
              {parts.length > 0 && (
                <dl>
                  {parts.map((part) => (
                    <div key={part.key}>
                      <dt>{part.label}</dt>
                      <dd>
                        <span className="meter" aria-hidden="true"><span style={{ width: `${part.score}%` }} /></span>
                        <span className="num">{part.text}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {isEu && needsPermit(country, true) && (
                <p className="small muted">EU citizens need a visa here, and may stay {country.postStudyVisaMonths} months to look for work afterwards.</p>
              )}
            </li>
          ))}
        </ol>

        {rest.length > 0 && (
          <ol className="rest plain-list" start={DETAILED + 1}>
            {rest.map(({ country }, i) => (
              <li key={country.id}>
                {hasPriorities && <span className="place num">{i + DETAILED + 1}</span>}
                <img className="flag" src={flagUrl(country.code)} alt="" width="27" height="18" />
                <a href={countryUrl(country.id)}>{country.name}</a>
              </li>
            ))}
          </ol>
        )}

        {ranked.length > 1 && (
          <p><a className="btn btn-primary" href={`${base}compare/?c=${ranked.slice(0, 3).map((r) => r.country.id).join(',')}`}>Compare the first {Math.min(3, ranked.length)}</a></p>
        )}

        {excluded.length > 0 && (
          <details>
            <summary>{excluded.length} ruled out by your must-haves</summary>
            <ul className="excluded plain-list">
              {excluded.map(({ country, reasons }) => (
                <li key={country.id}><a href={countryUrl(country.id)}>{country.name}</a><span>{reasons.join('. ')}.</span></li>
              ))}
            </ul>
          </details>
        )}

        <details>
          <summary>How the ranking works</summary>
          <p>Each bar runs from the weakest of the {countries.length} countries (empty) to the strongest (full). For money, empty means nothing is left at the end of the month. "A lot" counts three times as much as "A bit", and the order is the weighted average.</p>
          <p>Within 5 points of the first place, the data is too rough to separate countries, so those count as a tie.</p>
        </details>

        <div className="note">
          <p><strong>What this can't see:</strong> your field, the supervisor, the project, the city and the local language. Use it to decide where to look first, then judge the actual position.</p>
        </div>
      </section>
    </div>
  );
}
