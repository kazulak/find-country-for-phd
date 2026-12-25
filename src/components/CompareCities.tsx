import React from 'react';
import { BILLS, cities, degrees, hours, people, RENT_KIND, SURVEY, type City } from '../data/cities';
import { countries } from '../data/countries';
import { cityUrl, euro } from '../lib/format';
import { kmFrom, kmText, useHome } from '../lib/home';
import { leftAfterTravel } from '../../lib/score-engine.js';
import SideBySide, { type Group } from './SideBySide';

const share = (c: City) => Math.round((c.rent / c.netIncome) * 100);

const english = Object.fromEntries(countries.map((c) => [c.id, c.englishPercent]));

const GROUPS: Group<City>[] = [
  {
    title: 'Money, per month',
    rows: [
      { label: 'Room in a shared flat', show: (c) => euro(c.rent), value: (c) => c.rent, best: 'low' },
      { label: 'Net PhD pay, first year', show: (c) => euro(c.netIncome), value: (c) => c.netIncome, best: 'high' },
      { label: 'Travel pass', show: (c) => (c.transport ? (c.transport.eur ? euro(c.transport.eur) : 'Free') : 'No data'), value: (c) => c.transport?.eur ?? null, best: 'low' },
      { label: 'Left after the room, travel pass and fees', show: (c, eu) => (c.transport ? euro(leftAfterTravel(c, eu)) : 'No data'), value: (c, eu) => (c.transport ? leftAfterTravel(c, eu) : null), best: 'high' },
      { label: 'Share of pay on rent', show: (c) => `${share(c)}%`, value: share, best: 'low' },
      { label: 'Where the room price is from', show: (c) => `${RENT_KIND[c.rentKind].label}, ${BILLS[c.rentBills]}` },
    ],
  },
  {
    title: 'The city',
    rows: [
      { label: 'Country', show: (c) => c.countryName },
      { label: 'People', show: (c) => people(c.population) },
      { label: 'Students per 100 residents', show: (c) => c.students?.per100 ?? 'No data' },
      { label: 'Can hold a conversation in English, whole country', show: (c) => (english[c.countryId] === null ? 'No data' : `${english[c.countryId]}%`), value: (c) => english[c.countryId], best: 'high' },
      { label: 'Universities', show: (c) => c.universities.map((u) => u.name).join(', ') },
    ],
  },
  {
    title: 'What residents say',
    rows: Object.entries(SURVEY).map(([key, label]) => ({
      label,
      show: (c: City) => (c.survey ? `${c.survey[key as keyof typeof SURVEY]}%` : 'No data'),
      value: (c: City) => c.survey?.[key as keyof typeof SURVEY] ?? null,
      best: 'high' as const,
    })),
  },
  {
    title: 'Weather and daylight',
    rows: [
      { label: 'January average', show: (c) => degrees(c.climate.winterC) },
      { label: 'July average', show: (c) => degrees(c.climate.summerC) },
      { label: 'Daylight on the shortest day', show: (c) => hours(c.shortestDay) },
    ],
  },
];

export default function CompareCities() {
  const home = useHome();
  const groups = home ? GROUPS.map((g) => (g.title !== 'The city' ? g : {
    ...g,
    rows: [...g.rows, { label: `Distance from ${home.name}`, show: (c: City) => kmText(kmFrom(home, c)), value: (c: City) => kmFrom(home, c), best: 'low' as const }],
  })) : GROUPS;
  return (
    <SideBySide
      items={cities}
      groups={groups}
      start={['munich', 'london', 'delft', 'poznan']}
      noun="city"
      url={cityUrl}
      option={(c) => `${c.name}, ${c.countryName}`}
      note={() => 'Room prices come from different sources, so treat gaps under about €100 as a tie. Each city page links to its sources.'}
    />
  );
}
