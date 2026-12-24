/** Shared by the refresh scripts: fetch with patience for rate limits and flaky public APIs. */
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function request(url, { retries = 3, headers } = {}) {
  let res;
  try {
    res = await fetch(url, { headers });
  } catch (err) {
    if (retries === 0) throw err;
    console.log(`  network error (${err.cause?.code || err.message}), retrying in 15 s ...`);
    await sleep(15_000);
    return request(url, { retries: retries - 1, headers });
  }
  // Open-Meteo's free tier rate-limits per minute and the OECD API returns sporadic
  // 5xx errors; wait and retry rather than fail the whole refresh.
  if ((res.status === 429 || res.status >= 500) && retries > 0) {
    const wait = res.status === 429 ? 65 : 15 * 2 ** (3 - retries); // 15, 30, 60 s
    console.log(`  HTTP ${res.status}, retrying in ${wait} s ...`);
    await sleep(wait * 1000);
    return request(url, { retries: retries - 1, headers });
  }
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res;
}

export const getJson = async (url, options) => (await request(url, options)).json();
export const getText = async (url, options) => (await request(url, options)).text();
