import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import * as yaml from 'js-yaml';
import { applyProblems, dateText, toApply } from '../../lib/apply-model.js';

const root = new URL('../../data/', import.meta.url);
const data = yaml.load(fs.readFileSync(new URL('apply.yaml', root), 'utf8'));
const ids = fs.readdirSync(new URL('countries/', root)).filter((f) => f.endsWith('.yaml')).map((f) => f.replace('.yaml', ''));

describe('how to apply', () => {
  test('every country has a valid entry', () => {
    assert.deepEqual(applyProblems(data, ids), []);
  });

  test('bad entries are caught', () => {
    const broken = (patch) => applyProblems({ ...data, austria: { ...data.austria, ...patch } }, ids).length;
    assert.ok(broken({ route: 'letter' }));
    assert.ok(broken({ supervisor: true })); // an unquoted yes in some YAML readers
    assert.ok(broken({ dates: [{ date: '2027-02-30', what: 'x', url: 'https://example.org' }] }));
    assert.ok(broken({ dates: [{ date: 'spring', what: 'x', url: 'https://example.org' }] }));
    assert.ok(broken({ dates: [], sources: [] }));
    const { austria, ...rest } = data;
    assert.deepEqual(applyProblems(rest, ids), ['austria is missing']);
  });

  test('the calendar holds every date once, in order within a month', () => {
    const { calendar, countries } = toApply(data, ids);
    const dates = calendar.flatMap((m) => m.dates);
    assert.equal(dates.length, Object.values(countries).reduce((n, c) => n + c.dates.length, 0));
    for (const m of calendar) {
      const days = m.dates.map((d) => Number(d.date.slice(8) || 99));
      assert.deepEqual(days, [...days].sort((a, b) => a - b), m.month);
      for (const d of m.dates) assert.ok(d.text.includes(m.month));
    }
  });

  test('dates read naturally', () => {
    assert.equal(dateText('2027-03-01'), '1 March 2027');
    assert.equal(dateText('2026-10'), 'October 2026');
  });
});
