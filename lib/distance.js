/** Straight-line distance over the ground in km (haversine, mean Earth radius). */
export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** City centres are approximate, so nothing finer than 10 km. Under 25 km it is the same place. */
export const roundKm = (km) => (km < 25 ? 0 : Math.round(km / 10) * 10);
