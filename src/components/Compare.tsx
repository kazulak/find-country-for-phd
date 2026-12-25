import React from 'react';
import { countries, type Country } from '../data/countries';
import { countryUrl, euro, STATUS_LABEL } from '../lib/format';
import { leftOver } from '../../lib/score-engine.js';
import SideBySide, { type Group } from './SideBySide';

const PAY_RULE: Record<Country['payStructure'], string> = {
  steps: 'Rises or varies by contract',
  flat_rate: 'One flat national rate',
  minimum_only: 'Legal minimum, can be more',
  set_per_position: 'Set per position',
};
const perYear = (n: number) => (n === 0 ? 'None' : `${euro(n)} a year`);

const GROUPS: Group<Country>[] = [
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
      { label: 'Food prices (EU average is 100)', show: (c) => `${c.foodIndex}${c.foodIndexYear < 2022 ? ` (${c.foodIndexYear})` : ''}`, value: (c) => c.foodIndex, best: 'low' },
      { label: 'Life satisfaction (0–10)', show: (c) => c.happinessIndex ?? 'No data', value: (c) => c.happinessIndex, best: 'high' },
      { label: 'Can hold a conversation in English', show: (c) => (c.englishPercent === null ? 'No data' : `${c.englishPercent}%`), value: (c) => c.englishPercent, best: 'high' },
      { label: 'PhD students from abroad', show: (c) => (c.phdFromAbroad ? `${c.phdFromAbroad.percent}%` : 'No data') },
      { label: 'January / July in the capital', show: (c) => `${c.climate.winterC}°C / ${c.climate.summerC}°C`.replace('-', '−') },
    ],
  },
];

export default function Compare() {
  return (
    <SideBySide
      items={countries}
      groups={GROUPS}
      start={['germany', 'netherlands', 'united_kingdom']}
      noun="country"
      url={countryUrl}
      note={(isEu) => `Fees and what is left over are for ${isEu ? 'an EU, EEA or Swiss' : 'a non-EU'} passport; change it at the top of the page.`}
    />
  );
}
