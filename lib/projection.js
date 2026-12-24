/**
 * Map projection shared by the outlines (scripts/make-map.js) and the city dots:
 * Lambert azimuthal equal-area centred on 52N 10E, the one Eurostat uses for Europe.
 * Units: 10,000 map units across, y pointing down.
 */
const RAD = Math.PI / 180;
const LAT0 = 52 * RAD;
const LON0 = 10 * RAD;
export const MAP_WIDTH = 10_000;
export const MAP_HEIGHT = 9_700;
// Tuned so that Portugal, Cyprus, Crete and the North Cape all fit.
const SCALE = 15_350;
const OFFSET_X = 4_130;
const OFFSET_Y = 5_330;

export function project(lon, lat) {
  const phi = lat * RAD;
  const dl = lon * RAD - LON0;
  const k = Math.sqrt(2 / (1 + Math.sin(LAT0) * Math.sin(phi) + Math.cos(LAT0) * Math.cos(phi) * Math.cos(dl)));
  return [
    OFFSET_X + SCALE * k * Math.cos(phi) * Math.sin(dl),
    OFFSET_Y - SCALE * k * (Math.cos(LAT0) * Math.sin(phi) - Math.sin(LAT0) * Math.cos(phi) * Math.cos(dl)),
  ];
}
