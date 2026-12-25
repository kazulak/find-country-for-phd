import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const BASE = '/find-country-for-phd/';
const PAGES = {
  home: '',
  'map zoomed in': '#netherlands',
  cities: 'cities/',
  'city page': 'cities/munich/',
  'city page without a survey': 'cities/delft/',
  'compare cities': 'compare/cities/',
  'shortlist, EU': 'shortlist/',
  'shortlist, non-EU with every must-have': 'shortlist/?passport=noneu&must=contract,covers,stay12&winters=3',
  budget: 'budget/',
  'budget for a city': 'budget/?city=poznan',
  offers: 'budget/offers/',
  fields: 'fields/',
  apply: 'apply/',
  compare: 'compare/?c=denmark,germany,italy,poland',
  'country page': 'countries/germany/',
  'country page with a shortfall': 'countries/poland/',
};
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

for (const theme of ['light', 'dark']) {
  for (const width of [1280, 375]) {
    for (const [name, path] of Object.entries(PAGES)) {
      test(`${name} meets WCAG 2.2 AA (${theme}, ${width}px)`, async ({ page }) => {
        // Tall enough to show the whole page, so a sticky bar isn't reported as covering what it scrolls past
        await page.setViewportSize({ width, height: 6000 });
        await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
        await page.goto(BASE + path);
        // Scan the interactive version, with everything folded open
        await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
        await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
        const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
        expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target} ${n.any[0]?.message ?? ''}`))).toEqual([]);
        // Wide content scrolls inside its own box, never the page
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      });
    }
  }
}

test('a skip link jumps past the header', async ({ page }) => {
  await page.goto(BASE);
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});

test('the shortlist works from the keyboard and shows focus', async ({ page }) => {
  await page.goto(`${BASE}shortlist/`);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  const skip = page.locator('input[name="money"][value="0"]');
  await page.locator('input[name="money"][value="3"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(skip).toBeChecked();
  expect(await skip.evaluate((el) => getComputedStyle(el.nextElementSibling).outlineStyle)).toBe('solid');
});
