import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const BASE = '/find-country-for-phd/';
const PAGES = {
  explorer: '',
  quiz: '#quiz',
  calculator: '#calculator',
  comparison: '#comparison',
  'country page': 'countries/germany/',
  'country page with a shortfall': 'countries/poland/',
};

// Colours are only final once fade-ins have finished.
const settled = (page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));

for (const theme of ['light', 'dark']) {
  for (const [name, path] of Object.entries(PAGES)) {
    test(`${name} meets WCAG 2.2 AA (${theme} theme)`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
      await page.goto(BASE + path);
      await settled(page);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const summary = violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target} ${n.any[0]?.message ?? ''}`));
      expect(summary).toEqual([]);
    });
  }

  test(`quiz questions and results meet WCAG 2.2 AA (${theme} theme)`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
    await page.goto(`${BASE}#quiz`);
    await page.locator('#start-quiz-btn').click();
    const scan = async () => (await settled(page), await new AxeBuilder({ page }).include('#quiz-tab').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze())
      .violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target} ${n.any[0]?.message ?? ''}`));
    expect(await scan()).toEqual([]);
    for (const [q, v] of [['citizenship', 'eu'], ['finance', 'salary'], ['duration', 'any'], ['lifestyle', 'wlb']]) {
      await page.locator(`input[name="q-${q}"][value="${v}"]`).click();
      await page.locator('#next-step-btn').click();
    }
    await expect(page.locator('#quiz-results')).toBeVisible();
    expect(await scan()).toEqual([]);
  });
}

test('quiz moves keyboard focus to each question and to the results', async ({ page }) => {
  await page.goto(`${BASE}#quiz`);
  await page.locator('#start-quiz-btn').click();
  for (const [i, [q, v]] of [['citizenship', 'eu'], ['finance', 'living'], ['duration', 'any'], ['lifestyle', 'wlb']].entries()) {
    await expect(page.locator(`#step-${i + 1} .step-title`)).toBeFocused();
    await page.locator(`input[name="q-${q}"][value="${v}"]`).click();
    await page.locator('#next-step-btn').click();
  }
  await expect(page.locator('#results-title')).toBeFocused();
});
