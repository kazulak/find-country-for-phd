/**
 * Counts current room adverts for cities where nobody publishes an average, and prints the median.
 * It only prints: copy the figures into data/cities/*.yaml with the date.
 * Only sites that allow scripts: if one starts to refuse (403), drop it, don't work around it.
 * Fewer than 20 adverts is too few to use; keep `kind: estimate` for that city.
 *
 * Usage: npm run data:count-rooms
 */
import { getText, sleep } from './http.js';

const MIN_ADVERTS = 20;

/** Page text with "|" where the tags were, so neighbouring fields stay apart. */
const flatten = (html) => html
  .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, '|')
  .replace(/&euro;/g, '€').replace(/&nbsp;|\u00a0/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
  .replace(/\s+/g, ' ').replace(/(\| ?)+/g, '|');

function report(city, currency, prices) {
  prices.sort((a, b) => a - b);
  const at = (share) => prices[Math.floor((prices.length - 1) * share)];
  const verdict = prices.length < MIN_ADVERTS ? '  TOO FEW TO USE' : '';
  console.log(`${city.padEnd(12)} ${String(prices.length).padStart(4)} adverts  median ${currency} ${at(0.5)}  middle half ${at(0.25)}–${at(0.75)}${verdict}`);
}

/** Flatfox has a public feed; SHARED is rooms in shared flats. */
async function flatfox(places) {
  const adverts = [];
  for (let url = 'https://flatfox.ch/api/v1/public-listing/?object_category=SHARED&limit=100'; url;) {
    const page = JSON.parse(await getText(url));
    adverts.push(...page.results);
    url = page.next;
  }
  for (const [city, from, to] of places) {
    report(city, 'CHF', adverts.filter((a) => a.zipcode >= from && a.zipcode <= to && a.price_unit === 'monthly')
      .map((a) => a.price_display).filter((p) => p >= 200 && p <= 4000));
  }
}

/** Skelbiu.lt long-term rooms; adverts whose title is a whole flat or house are left out. */
async function skelbiu(cities) {
  const adverts = new Map();
  for (let page = 1; page <= 10; page++) {
    const before = adverts.size;
    const text = flatten(await getText(`https://www.skelbiu.lt/skelbimai/nekilnojamasis-turtas/nuoma/ilgalaike/kambariu-nuoma/${page > 1 ? page : ''}`));
    for (const [key, title, price, place] of text.matchAll(/Rodyti\|([^|]+)\|([\d ]+) €\|\([^|]*\)\|(?:[\d,]+%\|)?([^|]+)\|/g)) {
      adverts.set(key, { title, place, price: Number(price.replace(/ /g, '')) });
    }
    if (adverts.size === before) break;
    await sleep(500);
  }
  for (const city of cities) {
    report(city, 'EUR', [...adverts.values()].filter((a) => a.place.startsWith(city) && a.price >= 80 && !/\b(butas|namas)\b/i.test(a.title)).map((a) => a.price));
  }
}

await Promise.all([
  flatfox([['Geneva', 1200, 1299], ['Lausanne', 1000, 1018], ['Zurich', 8000, 8064], ['Basel', 4000, 4059]]),
  skelbiu(['Vilnius', 'Kaunas']),
]);
