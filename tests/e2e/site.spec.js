import fs from 'fs';
import { test, expect } from '@playwright/test';

const BASE = '/find-country-for-phd/';
const countries = JSON.parse(fs.readFileSync('public/data/countries.json', 'utf8'));
const cities = JSON.parse(fs.readFileSync('public/data/cities.json', 'utf8'));
const byId = Object.fromEntries(countries.map((c) => [c.id, c]));
const applyBy = JSON.parse(fs.readFileSync('public/data/apply.json', 'utf8')).countries;

// React tools are usable once their island has hydrated.
async function open(page, path) {
  await page.goto(BASE + path);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}
const amount = (text) => Number(text.replace(/−/g, '-').replace(/[^\d-]/g, ''));

test.describe('map', () => {
  const land = (page, name) => page.locator(`.land[aria-label="${name}"]`);
  const dots = (page) => page.locator('.dot a:visible');
  const view = (page) => page.locator('.map svg').getAttribute('viewBox');

  test('picking a country zooms in and shows its figures and cities', async ({ page }) => {
    await page.goto(BASE);
    const whole = await view(page);
    await expect(page.locator('.intro')).toBeVisible();
    await land(page, 'Poland').locator('path').click();
    await expect(page).toHaveURL(/#poland$/);
    const panel = page.locator('#poland');
    await expect(panel).toBeVisible();
    await expect(page.locator('.intro')).toBeHidden();
    const polish = cities.filter((c) => c.countryId === 'poland');
    await expect(dots(page)).toHaveCount(polish.length);
    for (const c of polish) await expect(panel.getByRole('link', { name: c.name, exact: true })).toHaveAttribute('href', `${BASE}cities/${c.id}/`);
    await expect.poll(() => view(page)).not.toBe(whole);
    await expect(panel.getByRole('link', { name: 'More about Poland' })).toHaveAttribute('href', `${BASE}countries/poland/`);

    await panel.getByRole('link', { name: 'All of Europe' }).click();
    await expect(page.locator('.intro')).toBeVisible();
    await expect.poll(() => view(page)).toBe(whole);
  });

  test('a city dot leads to its page, and Back returns to the country', async ({ page }) => {
    await page.goto(`${BASE}#netherlands`);
    await expect(page.locator('#netherlands')).toBeVisible();
    await dots(page).filter({ hasText: 'Delft' }).click();
    await expect(page.locator('h1')).toHaveText('Delft');
    await page.goBack();
    await expect(page.locator('#netherlands')).toBeVisible();
  });

  test('works from the keyboard and moves focus to the figures', async ({ page }) => {
    await page.goto(BASE);
    await land(page, 'Malta').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#malta-title')).toBeFocused();
    await expect(page.locator('#map-status')).toContainText('Malta');
  });

  test('the list picks a country too, and the legend follows the chosen figure', async ({ page }) => {
    await page.goto(BASE);
    await page.getByLabel('Go to a country on the map').selectOption('luxembourg');
    await expect(page.locator('#luxembourg')).toBeVisible();
    const fill = () => land(page, 'Luxembourg').locator('path').evaluate((el) => getComputedStyle(el).fill);
    const money = await fill();
    await page.getByRole('radio', { name: 'English' }).check();
    await expect(page.locator('.key[data-for="english"]')).toContainText('No data for Norway and Switzerland');
    await expect(land(page, 'Sweden')).toHaveAttribute('data-english', '91% speak English');
    await page.getByRole('radio', { name: 'January weather' }).check();
    expect(await fill()).not.toBe(money);
    await expect(page.locator('.key:visible')).toContainText('January weather');
  });

  test('hovering names the country and its figure for the chosen passport', async ({ page }) => {
    await page.goto(BASE);
    const malta = byId.malta;
    expect(malta.fundedFeesEU).not.toBe(malta.fundedFeesNonEU);
    await land(page, 'Finland').locator('path').hover(); // no city dot in the middle of it
    await expect(page.locator('.tip')).toHaveText(/Finland €[\d,]+ left/);
    const eu = await land(page, 'Malta').getAttribute('data-left-eu');
    expect(await land(page, 'Malta').getAttribute('data-left-noneu')).not.toBe(eu);
  });

  test('the most and least left lists follow the passport', async ({ page }) => {
    await page.goto(BASE);
    const last = (isEu) => cities.map((c) => ({ name: c.name, left: Math.round(c.netIncome - c.rent - (isEu ? c.fundedFeesEU : c.fundedFeesNonEU) / 12) })).sort((a, b) => a.left - b.left)[0];
    const shown = () => page.locator('.intro .rows:visible').nth(1).locator('li').first();
    await expect(shown()).toContainText(last(true).name);
    await page.getByLabel('Passport').selectOption('noneu');
    await expect(shown()).toContainText(last(false).name);
    expect(last(true).name).not.toBe(last(false).name);
  });

  test('without JavaScript the map still leads to every country', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(BASE);
    await land(page, 'Spain').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#spain')).toBeVisible();
    await page.locator('#spain').getByRole('link', { name: 'More about Spain' }).click();
    await expect(page.locator('h1')).toHaveText('PhD in Spain');
    await context.close();
  });
});

test.describe('cities', () => {
  const names = (page) => page.locator('.city-row:visible .city-link').allInnerTexts();

  test('the list links to every city page', async ({ page }) => {
    await page.goto(`${BASE}cities/`);
    const links = await page.locator('.city-link').evaluateAll((all) => all.map((a) => a.getAttribute('href')));
    expect(links.sort()).toEqual(cities.map((c) => `${BASE}cities/${c.id}/`).sort());
  });

  test('search ignores accents; filters and sorting work', async ({ page }) => {
    await page.goto(`${BASE}cities/`);
    await page.getByLabel('Find a city').fill('poznan');
    expect(await names(page)).toEqual(['Poznań']);
    await page.getByLabel('Find a city').fill('wroclaw');
    expect(await names(page)).toEqual(['Wrocław']);
    await page.getByLabel('Find a city').fill('atlantis');
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await page.getByLabel('Country', { exact: true }).selectOption('Netherlands');
    await page.getByLabel('Sort by').selectOption('rent');
    const dutch = cities.filter((c) => c.countryName === 'Netherlands').sort((a, b) => a.rent - b.rent);
    expect(await names(page)).toEqual(dutch.map((c) => c.name));
  });

  test('a city page shows the rent, what is left and where the figure is from', async ({ page }) => {
    for (const id of ['munich', 'poznan', 'delft']) {
      const c = cities.find((x) => x.id === id);
      await page.goto(`${BASE}cities/${id}/`);
      const figures = await page.locator('.figures dd.num:visible').allInnerTexts();
      expect(figures.map(amount)).toEqual([c.rent, c.transport.eur, c.netIncome, Math.round(c.netIncome - c.rent - c.fundedFeesEU / 12) - c.transport.eur]);
      await expect(page.locator('.rent-source a')).toHaveAttribute('href', c.rentSource.url);
      if (!c.survey) await expect(page.getByText('No data. Eurostat')).toBeVisible();
    }
  });

  test('picked cities open side by side', async ({ page }) => {
    await page.goto(`${BASE}cities/`);
    for (const id of ['munich', 'delft']) await page.locator(`.city-row[data-id="${id}"] .pick label`).click();
    await page.locator('#compare-link').click();
    await expect(page).toHaveURL(/compare\/cities\/\?c=/);
    await expect(page.locator('.compare thead th a')).toHaveCount(2);
    await page.getByLabel('Add a city').selectOption('poznan');
    await expect(page).toHaveURL(/poznan/);
    await expect(page.locator('.compare thead')).toContainText('Poznań');
  });

  test('country pages list their cities', async ({ page }) => {
    await page.goto(`${BASE}countries/poland/`);
    await expect(page.locator('.city-table tbody a')).toHaveCount(cities.filter((c) => c.countryId === 'poland').length);
  });
});

test.describe('home table', () => {
  const rows = (page) => page.locator('.country-row:visible');
  const names = (page) => page.locator('.country-row:visible .country-link').allInnerTexts();

  test('lists every country with a plain link to its page', async ({ page }) => {
    await page.goto(BASE);
    await expect(rows(page)).toHaveCount(countries.length);
    for (const c of countries) {
      await expect(page.locator(`.country-row[data-id="${c.id}"] .country-link`)).toHaveAttribute('href', `${BASE}countries/${c.id}/`);
    }
  });

  test('links work without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(BASE);
    await page.locator('#country-table').getByRole('link', { name: 'Austria', exact: true }).click();
    await expect(page.locator('h1.country-title')).toHaveText('PhD in Austria');
    await page.locator('.back-link').click();
    await expect(page).toHaveURL(/\/find-country-for-phd\/$/);
    await context.close();
  });

  test('filters by name, contract and shortfall, and can be cleared', async ({ page }) => {
    await page.goto(BASE);
    await page.getByLabel('Find a country').fill('germ');
    expect(await names(page)).toEqual(['Germany']);
    await expect(page.locator('#count')).toHaveText(`1 of ${countries.length} countries`);
    await page.getByLabel('Find a country').fill('atlantis');
    await expect(page.locator('#no-results')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await page.getByLabel('How you are paid').selectOption('Student');
    await expect(rows(page)).toHaveCount(countries.filter((c) => c.status === 'Student').length);
    await page.getByLabel('How you are paid').selectOption('');
    await page.getByLabel('Only where pay covers living costs').check();
    const count = await rows(page).count();
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(countries.length);
    for (const text of await page.locator('.country-row:visible .left .only-eu strong').allInnerTexts()) expect(amount(text)).toBeGreaterThanOrEqual(0);
  });

  test('sorts by the chosen figure', async ({ page }) => {
    await page.goto(BASE);
    const top = async (by) => (await page.getByLabel('Sort by').selectOption(by), (await names(page))[0]);
    expect(await top('name')).toBe('Austria');
    const highest = await top('pay');
    expect(countries.find((c) => c.name === highest).netIncome).toBe(Math.max(...countries.map((c) => c.netIncome)));
    const cheapest = await top('cost');
    expect(countries.find((c) => c.name === cheapest).costOfLiving).toBe(Math.min(...countries.map((c) => c.costOfLiving)));
  });

  test('the passport setting changes the figures and is remembered', async ({ page }) => {
    await page.goto(BASE);
    const changed = countries.find((c) => c.fundedFeesEU !== c.fundedFeesNonEU);
    const cell = page.locator(`.country-row[data-id="${changed.id}"] .left strong:visible`);
    const before = await cell.innerText();
    await page.getByLabel('Passport').selectOption('noneu');
    await expect(cell).not.toHaveText(before);
    await page.goto(`${BASE}countries/${changed.id}/`);
    await expect(page.getByLabel('Passport')).toHaveValue('noneu');
    await expect(page.locator('.figures .only-eu')).toBeHidden();
    await expect(page.locator('.figures .only-noneu')).toBeVisible();
  });

  test('picked countries open side by side, up to four', async ({ page }) => {
    await page.goto(BASE);
    for (const name of ['Austria', 'Belgium', 'Denmark', 'Spain']) await page.getByLabel(`Compare ${name}`).check();
    await expect(page.getByLabel('Compare Sweden')).toBeDisabled();
    await page.locator('#compare-link').click();
    await expect(page).toHaveURL(/\/compare\/\?c=/);
    await expect(page.locator('thead th')).toHaveCount(4);
  });
});

test.describe('country pages', () => {
  test('list the portals and visa rules from the dataset', async ({ page }) => {
    await page.goto(`${BASE}countries/germany/`);
    const portals = page.locator('.portal-link-item');
    // Job sites from data/apply.yaml first, then the country's own portals
    const expected = [...applyBy.germany.where, ...byId.germany.portals].map((p) => p.url);
    expect(expected).toContain('https://www.research-in-germany.org');
    expect(await portals.evaluateAll((links) => links.map((a) => a.getAttribute('href')))).toEqual(expected);
    await expect(page.locator('.overview-text')).not.toBeEmpty();
    await expect(page.getByText('Up to 18 months to stay and look for work')).toBeVisible();
  });

  test('cite sources and explain the pay figure', async ({ page }) => {
    await page.goto(`${BASE}countries/germany/`);
    expect(await page.locator('.source-list li').count()).toBeGreaterThanOrEqual(3);
    await expect(page.locator('.source-list a[href*="oeffentlichen-dienst.de"]')).toHaveCount(1);
    await expect(page.locator('.source-list a[href*="lmu.de"]')).toHaveCount(1);
    await expect(page.getByText(/65% of TV-L E13 step 1/)).toBeVisible();
    await expect(page.getByText(/gross minus about \d+(\.\d)?% income tax/)).toBeVisible();
    await expect(page.locator('.figures')).toContainText('€992–1,500');
    await expect(page.getByText(/Net is worked out for each row with the 20\d\d tax rules/)).toBeVisible();
    await expect(page.getByText(/Tax class I, average public health insurance/)).toBeVisible();
    await page.goto(`${BASE}countries/cyprus/`);
    await expect(page.getByText(/Scholarships are not taxed. Net for the taxed jobs/)).toBeVisible();
  });

  test('show how pay changes by year and contract', async ({ page }) => {
    await page.goto(`${BASE}countries/germany/`);
    await expect(page.locator('.pay-table tbody tr')).toHaveCount(8);
    await expect(page.locator('.pay-table')).toContainText('100% contract, year 1');
    await expect(page.locator('.pay-table')).toContainText('EUR 4,759.37 / month');
    await page.goto(`${BASE}countries/netherlands/`);
    await expect(page.locator('.pay-table tbody tr')).toHaveCount(4);
    await expect(page.locator('.pay-table')).toContainText('Year 4 (P3)');
  });

  test('say how pay is set and what a funded candidate pays in fees', async ({ page }) => {
    await page.goto(`${BASE}countries/portugal/`);
    await expect(page.getByText(/One national rate, the same in every year/)).toBeVisible();
    await page.goto(`${BASE}countries/france/`);
    await expect(page.getByText(/The first row is a legal minimum/)).toBeVisible();
    await page.goto(`${BASE}countries/malta/`);
    await expect(page.getByText(/There is no national rate/)).toBeVisible();
    await expect(page.getByText(/scholarships do not cover fees/)).toBeVisible();
  });

  test('state a shortfall plainly', async ({ page }) => {
    await page.goto(`${BASE}countries/hungary/`);
    await expect(page.locator('.figures')).toContainText('Falls short by');
    await expect(page.getByText(/doesn't cover the estimated living costs/)).toBeVisible();
  });

  test('UK page does not promise EU free movement', async ({ page }) => {
    await page.goto(`${BASE}countries/united_kingdom/`);
    await expect(page.getByText('Student visa required (no EU free movement)')).toBeVisible();
    await expect(page.getByText('None (free movement)')).toHaveCount(0);
  });

  test('hand over to the budget and compare pages', async ({ page }) => {
    await page.goto(`${BASE}countries/spain/`);
    await page.getByRole('link', { name: 'Try it with your own numbers' }).click();
    await expect(page.locator('#budget-country')).toHaveValue('spain');
    await page.goBack();
    await page.getByRole('link', { name: 'Compare with others' }).click();
    await expect(page.locator('thead th')).toHaveText([/Spain/]);
  });
});

test.describe('shortlist', () => {
  const first = (page) => page.locator('.result h3').first();

  test('priorities change the ranking straight away', async ({ page }) => {
    await open(page, 'shortlist/');
    const before = await first(page).innerText();
    await page.getByRole('group', { name: 'Mild winters' }).getByLabel('A lot').check();
    await page.getByRole('group', { name: 'Money left each month' }).getByLabel('Skip').check();
    await expect(first(page)).not.toHaveText(before);
    await first(page).getByRole('link').click();
    await expect(page).toHaveURL(/\/countries\/[a-z_]+\/$/);
  });

  test('must-haves explain every country they rule out', async ({ page }) => {
    await open(page, 'shortlist/');
    await expect(page.getByText(/ruled out by/)).toHaveCount(0);
    await page.getByLabel('An employment contract').check();
    const out = countries.filter((c) => c.status !== 'Employed').length;
    await page.getByText(`${out} ruled out by your must-haves`).click();
    await expect(page.locator('.excluded li')).toHaveCount(out);
    await expect(page.locator('.excluded li').first()).toContainText('stipend');
  });

  test('visa questions only appear for non-EU passports', async ({ page }) => {
    await open(page, 'shortlist/');
    await expect(page.getByText('Time to find a job afterwards')).toHaveCount(0);
    await page.getByRole('radio', { name: 'Non-EU' }).check();
    await expect(page.locator('#passport-select')).toHaveValue('noneu');
    await expect(page.getByRole('group', { name: 'Time to find a job afterwards' })).toBeVisible();
  });

  test('answers survive a reload and a shared link', async ({ page, context }) => {
    await open(page, 'shortlist/');
    await page.getByLabel('Pay that covers living costs').check();
    await page.getByRole('group', { name: 'Life satisfaction' }).getByLabel('A lot').check();
    await expect(page).toHaveURL(/must=covers&happiness=3/);
    const top = await first(page).innerText();
    const other = await context.newPage();
    await other.goto(page.url());
    await expect(other.getByLabel('Pay that covers living costs')).toBeChecked();
    await expect(first(other)).toHaveText(top);
  });
});

test.describe('budget', () => {
  test('starts from the same figure as the country page', async ({ page }) => {
    for (const id of ['germany', 'hungary', 'netherlands']) {
      const c = byId[id];
      await open(page, `budget/?c=${id}`);
      await expect(page.locator('#budget-country')).toHaveValue(id);
      const expected = Math.abs(Math.round(c.netIncome - c.costOfLiving - c.fundedFeesEU / 12));
      await expect.poll(async () => amount(await page.locator('#budget-left').innerText())).toBe(expected);
    }
  });

  test('switches pay level, city and who pays the fees', async ({ page }) => {
    await open(page, 'budget/');
    await page.locator('#budget-country').selectOption('netherlands');
    const pay = page.locator('#budget-pay');
    await expect(pay).toHaveValue(String(byId.netherlands.netIncome));
    await page.locator('#budget-step').selectOption({ index: 3 });
    await expect(pay).toHaveValue(String(byId.netherlands.payScale[3].netMonthly));
    await page.getByRole('button', { name: /Pricier city/ }).click();
    await expect(page.locator('#budget-living')).toHaveValue(String(byId.netherlands.costOfLivingHigh));

    await page.locator('#budget-country').selectOption('united_kingdom');
    await expect(page.locator('#budget-fees')).toHaveValue('');
    await page.getByRole('button', { name: /list price/ }).click();
    await expect(page.locator('#budget-fees')).toHaveValue(String(byId.united_kingdom.tuitionFeesEU));
  });

  test('a city fills in its room price and pay', async ({ page }) => {
    const london = cities.find((c) => c.id === 'london');
    await page.goto(`${BASE}cities/london/`);
    await page.getByRole('link', { name: 'Work out a budget' }).click();
    await expect(page.locator('#budget-city')).toHaveValue('london');
    await expect(page.locator('#budget-room')).toHaveValue(String(london.rent));
    await expect(page.locator('#budget-pay')).toHaveValue(String(london.netIncome));
    await expect(page.locator('#budget-transport')).toHaveValue(String(london.transport.eur));
    await expect(page.locator('#outcome-title')).toHaveText('Left for food and everything else');
    await page.locator('#budget-other').fill('300');
    await expect(page.locator('#outcome-title')).toHaveText('Left each month');
    await expect.poll(async () => amount(await page.locator('#budget-left').innerText()))
      .toBe(Math.abs(Math.round(london.netIncome - london.rent - london.transport.eur - 300 - Math.round(london.fundedFeesEU / 12))));
    await page.locator('#budget-city').selectOption('');
    await expect(page.locator('#budget-living')).toHaveValue(String(byId.united_kingdom.costOfLiving));
    await expect(page).toHaveURL(/c=united_kingdom$/);
  });
});

test.describe('travel passes', () => {
  test('a city page counts the pass and names its source', async ({ page }) => {
    const zurich = cities.find((c) => c.id === 'zurich');
    await page.goto(`${BASE}cities/zurich/`);
    const figure = (name) => page.locator('.figures > div', { hasText: name }).filter({ visible: true }).locator('.num');
    expect(amount(await figure('Monthly travel pass').innerText())).toBe(zurich.transport.eur);
    expect(amount(await figure('Left after both').innerText())).toBe(Math.round(zurich.netIncome - zurich.rent - zurich.fundedFeesEU / 12) - zurich.transport.eur);
    await expect(page.locator('#travel-pass a')).toHaveAttribute('href', zurich.transport.source.url);
    await expect(page.locator('#travel-pass')).toContainText(zurich.transport.published);
  });

  test('a free pass and a missing one are not mixed up', async ({ page }) => {
    const pass = page.locator('.figures > div', { hasText: 'Monthly travel pass' }).locator('.num');
    await page.goto(`${BASE}cities/tallinn/`);
    await expect(pass).toHaveText('Free');
    const without = cities.find((c) => !c.transport);
    await page.goto(`${BASE}cities/${without.id}/`);
    await expect(pass).toHaveText('No data');
    await expect(page.locator('.figures')).toContainText('For food, transport and everything else');
  });
});

test.describe('offers', () => {
  const cell = (page, row, column) => page.locator('.compare tbody tr', { hasText: row }).locator('td').nth(column);

  test('starts from sourced figures and follows what is typed in', async ({ page }) => {
    await open(page, 'budget/offers/');
    const munich = cities.find((c) => c.id === 'munich');
    await expect(page.locator('#offer-1-room')).toHaveValue(String(munich.rent));
    await page.locator('#offer-1-pay').fill('2000');
    await page.locator('#offer-1-room').fill('500');
    await page.locator('#offer-1-fees').fill('0');
    await page.locator('#offer-1-months').fill('36');
    await expect(page.locator('#offer-1-transport')).toHaveValue(String(munich.transport.eur));
    await page.locator('#offer-1-transport').fill('50');
    await page.locator('#offer-1-other').fill('350');
    expect(amount(await cell(page, 'Left each month', 0).innerText())).toBe(1100);
    expect(amount(await cell(page, 'Left over the whole contract', 0).innerText().then((t) => t.split('(')[0]))).toBe(39600);
  });

  test('takes local currency, and keeps offers in this browser until cleared', async ({ page }) => {
    await open(page, 'budget/offers/');
    await page.locator('#offer-2-place').selectOption('zurich');
    await page.locator('#offer-2-currency').selectOption('CHF');
    await page.locator('#offer-2-pay').fill('937');
    await expect(cell(page, 'Pay after tax', 1)).toContainText('€1,000');
    await page.getByRole('button', { name: 'Add an offer' }).click();
    await expect(page.getByRole('button', { name: 'Add an offer' })).toHaveCount(0);
    await page.reload();
    await expect(page.locator('#offer-2-pay')).toHaveValue('937');
    await expect(page.locator('.offer')).toHaveCount(3);
    await page.getByRole('button', { name: /Remove offer 3/ }).click();
    await page.getByRole('button', { name: 'Clear my offers' }).click();
    await expect(page.locator('#offer-2-place')).toHaveValue('delft');
  });

  test('does not count travel twice in offers saved before it had its own field', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('offers', '[{"place":"munich","pay":2000,"currency":"EUR","months":36,"room":500,"other":400,"fees":0}]'));
    await open(page, 'budget/offers/');
    await expect(page.locator('#offer-1-pay')).toHaveValue('2000');
    expect(amount(await cell(page, 'Left each month', 0).innerText())).toBe(1100);
  });

  test('works out tax at the pay that is typed in', async ({ page }) => {
    await open(page, 'budget/offers/');
    const rate = async (pay) => {
      await page.locator('#offer-1-pay').fill(String(pay));
      const text = await page.locator('.offer').first().getByText(/Tax and contributions take about/).innerText();
      return Number(text.match(/about ([\d.]+)%/)[1]);
    };
    await page.locator('#offer-1-tax').selectOption('before');
    const [low, high] = [await rate(2000), await rate(5000)];
    expect(high).toBeGreaterThan(low + 8);
    await expect.poll(async () => amount(await cell(page, 'Pay after tax', 0).innerText())).toBeLessThan(3200);
    await page.locator('#offer-1-place').selectOption('in:cyprus');
    await page.locator('#offer-1-tax').selectOption('before');
    await expect(page.getByText(/PhD stipends here are not taxed/)).toBeVisible();
  });

  test('says so when a place has no room price, and survives broken saved data', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('offers', '[{"place":"nowhere"},{"place":"in:poland","pay":"<b>"},7]'));
    await open(page, 'budget/offers/');
    await expect(page.locator('h2', { hasText: 'Side by side' })).toBeVisible();
    await expect(page.locator('#offer-1-place')).toHaveValue('munich');
    await page.locator('#offer-1-place').selectOption('in:poland');
    await expect(page.getByText('add the room price')).toBeVisible();
  });
});

test.describe('navigation', () => {
  test('tools are real pages, so Back works', async ({ page }) => {
    await page.goto(`${BASE}countries/poland/`);
    const nav = page.getByRole('navigation', { name: 'Main' });
    for (const [label, path] of [['Shortlist', 'shortlist'], ['Budget', 'budget'], ['Compare', 'compare']]) {
      await nav.getByRole('link', { name: label }).click();
      await expect(page).toHaveURL(new RegExp(`/${path}/`));
      await expect(nav.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
    }
    await page.goBack();
    await expect(page).toHaveURL(/\/budget\//);
  });

  test('old tab links still arrive at the right page', async ({ page }) => {
    for (const [hash, path] of [['quiz', 'shortlist'], ['calculator', 'budget'], ['comparison', 'compare']]) {
      await page.goto('about:blank');
      await page.goto(`${BASE}#${hash}`);
      await expect(page).toHaveURL(new RegExp(`/find-country-for-phd/${path}/`));
    }
  });

  test('comparison state lives in the address', async ({ page }) => {
    await open(page, 'compare/?c=denmark,nowhere,italy');
    await expect(page.locator('thead th')).toHaveText([/Denmark/, /Italy/]);
    await page.getByLabel('Add a country').selectOption('norway');
    await expect(page).toHaveURL(/c=denmark,italy,norway/);
    await page.getByRole('button', { name: 'Remove Denmark' }).click();
    await expect(page).toHaveURL(/c=italy,norway/);
  });

  test('pages load without errors and without calling other sites', async ({ page }) => {
    const problems = [];
    page.on('console', (msg) => { if (msg.type() === 'error' || msg.type() === 'warning') problems.push(msg.text()); });
    page.on('pageerror', (err) => problems.push(String(err)));
    page.on('request', (r) => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) problems.push(`external request: ${r.url()}`); });
    for (const path of ['', 'shortlist/', 'budget/', 'budget/offers/', 'fields/', 'apply/', 'compare/', 'countries/spain/', 'cities/', 'cities/poznan/', 'compare/cities/']) {
      await page.goto(BASE + path, { waitUntil: 'networkidle' });
    }
    expect(problems).toEqual([]);
  });
});

test.describe('distance from home', () => {
  test('sorts cities, and carries over to city and compare pages', async ({ page }) => {
    await page.goto(`${BASE}cities/`);
    await expect(page.locator('#sort-home')).toBeDisabled();
    await page.locator('#home-city').fill('Poznan');
    await page.locator('#home-city').blur();
    await expect(page.locator('#home-city')).toHaveValue('Poznań, Poland');
    await page.locator('#sort').selectOption('home');
    await expect(page.locator('.city-row').first()).toHaveAttribute('data-id', 'poznan');
    await expect(page.locator('.city-row[data-id="berlin"] .km')).toHaveText(', 240 km from home');

    await page.goto(`${BASE}cities/munich/`);
    await expect(page.locator('#home-km')).toHaveText(/^Munich is about \d+ km from Poznań\.$/);
    await expect(page.locator('#home-route a')).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=Pozna.*&destination=Munich.*transit$/);

    await open(page, 'compare/cities/?c=munich,berlin');
    await expect(page.locator('tr', { hasText: 'Distance from Poznań' }).locator('td.best')).toContainText('240 km');
  });

  test('explains an unknown place and can be cleared', async ({ page }) => {
    await page.goto(`${BASE}cities/`);
    await page.locator('#home-city').fill('Nowhereville');
    await page.locator('#home-city').blur();
    await expect(page.locator('#home-hint')).toContainText('Not on the list');
    await page.locator('#home-city').fill('Warsaw, Poland');
    await expect(page.locator('.city-row[data-id="warsaw"] .km')).toHaveText(', home');
    await page.locator('#home-city').fill('');
    await expect(page.locator('.city-row[data-id="warsaw"] .km')).toHaveText('');
  });
});

test('pay by field leads from the table to a budget', async ({ page }) => {
  await page.goto(`${BASE}countries/germany/`);
  await page.getByRole('link', { name: 'see pay by field' }).click();
  const row = page.locator('.contracts tbody tr', { hasText: 'Computer science' });
  const full = byId.germany.payScale.findIndex((s) => s.label.startsWith('100% contract, year 1'));
  expect(amount(await row.locator('strong').innerText())).toBe(byId.germany.payScale[full].netMonthly);
  await row.getByRole('link', { name: /Budget/ }).click();
  await expect(page.locator('#budget-field')).toHaveValue('computing');
  await expect(page.locator('#budget-step')).toHaveValue(String(full));
  await page.locator('#budget-field').selectOption('biology');
  await expect(page.locator('#budget-pay')).toHaveValue(String(byId.germany.netIncome));
  await page.locator('#budget-country').selectOption('spain');
  await expect(page.locator('#budget-field')).toHaveCount(0);
});

test('the apply page leads from a deadline to the country, and back', async ({ page }) => {
  await page.goto(BASE);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Apply' }).click();
  await expect(page.locator('.routes tbody tr')).toHaveCount(Object.keys(byId).length);
  const february = page.locator('.month', { hasText: 'FWO' });
  await february.getByRole('link', { name: 'Belgium' }).first().click();
  await expect(page).toHaveURL(/countries\/belgium\/#apply$/);
  await expect(page.locator('#apply')).toContainText('1 March 2027');
  await page.locator('#apply').getByRole('link', { name: 'All countries and dates' }).click();
  await expect(page).toHaveURL(/\/apply\/$/);
});

test('closing dates that have passed are marked, future ones are not', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-20T12:00:00'));
  await page.goto(`${BASE}countries/belgium/`);
  await expect(page.locator('#apply li', { hasText: 'FNRS' })).toContainText('16 February 2027 (last round)');
  await expect(page.locator('#apply li', { hasText: 'FWO PhD' })).not.toContainText('last round');
});
