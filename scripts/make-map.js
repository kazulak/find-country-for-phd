/**
 * Draws data/map.json, the country outlines behind the map: Natural Earth 1:50m borders
 * (public domain, from the world-atlas package) projected, simplified and cut to Europe.
 * Borders rarely change, so the result is committed; run this only to change the map.
 *
 * Usage: node scripts/make-map.js [path to a downloaded countries-50m.json]
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ISO_CODES } from '../lib/country-model.js';
import { project, MAP_WIDTH, MAP_HEIGHT } from '../lib/projection.js';

const SOURCE = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json';
const TOLERANCE = 1; // map units; under a pixel even on the most zoomed-in country
const MARGIN = 200; // outlines are cut this far outside the frame
const outPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/map.json');

// ISO 3166-1 numeric -> our ids
const NUMERIC = {
  AT: '040', BE: '056', BG: '100', HR: '191', CY: '196', CZ: '203', DK: '208', EE: '233', FI: '246', FR: '250',
  DE: '276', GR: '300', HU: '348', IE: '372', IT: '380', LV: '428', LT: '440', LU: '442', MT: '470', NL: '528',
  NO: '578', PL: '616', PT: '620', RO: '642', SK: '703', SI: '705', ES: '724', SE: '752', CH: '756', GB: '826',
};
const idByNumeric = Object.fromEntries(Object.entries(ISO_CODES).map(([id, iso]) => [NUMERIC[iso], id]));

/** Ramer-Douglas-Peucker. Run on shared arcs, so neighbouring countries keep the same border. */
function simplify(points) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points[points.length - 1]];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let worst = 0;
  let at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const d = length === 0
      ? Math.hypot(p[0] - a[0], p[1] - a[1])
      : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / length;
    if (d > worst) { worst = d; at = i; }
  }
  if (worst <= TOLERANCE) return [a, b];
  return [...simplify(points.slice(0, at + 1)), ...simplify(points.slice(at)).slice(1)];
}

/** Sutherland-Hodgman: cut a ring to the frame plus margin. */
function clip(ring) {
  const edges = [
    [0, -MARGIN, 1], [0, MAP_WIDTH + MARGIN, -1], [1, -MARGIN, 1], [1, MAP_HEIGHT + MARGIN, -1],
  ];
  let out = ring;
  for (const [axis, limit, sign] of edges) {
    const inside = (p) => (p[axis] - limit) * sign >= 0;
    const input = out;
    out = [];
    input.forEach((p, i) => {
      const q = input[(i + input.length - 1) % input.length];
      if (inside(p) !== inside(q)) {
        const t = (limit - q[axis]) / (p[axis] - q[axis]);
        out.push([q[0] + t * (p[0] - q[0]), q[1] + t * (p[1] - q[1])]);
      }
      if (inside(p)) out.push(p);
    });
    if (out.length === 0) return [];
  }
  return out;
}

const area = (ring) => Math.abs(ring.reduce((sum, p, i) => {
  const q = ring[(i + 1) % ring.length];
  return sum + p[0] * q[1] - q[0] * p[1];
}, 0)) / 2;

/** Relative whole-number coordinates keep the page small. */
function toPath(ring) {
  let [x, y] = ring[0].map(Math.round);
  let d = `M${x} ${y}l`;
  for (const p of ring.slice(1)) {
    const [nx, ny] = p.map(Math.round);
    if (nx === x && ny === y) continue;
    d += `${d.endsWith('l') || nx - x < 0 ? '' : ' '}${nx - x}${ny - y < 0 ? '' : ' '}${ny - y}`;
    [x, y] = [nx, ny];
  }
  return `${d}z`;
}

const topo = process.argv[2]
  ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
  : await (await fetch(SOURCE)).json();
const { scale, translate } = topo.transform;
const arcs = topo.arcs.map((arc) => {
  let [x, y] = [0, 0];
  const points = arc.map(([dx, dy]) => {
    x += dx; y += dy;
    return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
  });
  return {
    points: simplify(points.map(([lon, lat]) => project(lon, lat))),
    near: points.some(([lon, lat]) => lon > -30 && lon < 50 && lat > 28 && lat < 75),
  };
});
const ringOf = (indexes) => {
  const points = [];
  for (const i of indexes) {
    const arc = arcs[i < 0 ? ~i : i].points;
    points.push(...(i < 0 ? [...arc].reverse() : arc).slice(points.length ? 1 : 0));
  }
  return points;
};

const countries = {};
const around = [];
for (const g of topo.objects.countries.geometries) {
  const polygons = g.type === 'Polygon' ? [g.arcs] : g.arcs ?? [];
  const id = idByNumeric[g.id];
  const pieces = polygons
    .filter((rings) => rings[0].some((i) => arcs[i < 0 ? ~i : i].near)) // skip the far side of the globe
    .map((rings) => rings.map((r) => clip(ringOf(r))).filter((r) => r.length > 2))
    .filter((rings) => rings.length > 0)
    .map((rings) => ({ rings, size: area(rings[0]) }))
    .filter((p) => p.size > (id ? 60 : 400)) // specks
    .sort((a, b) => b.size - a.size);
  if (pieces.length === 0) continue;
  const d = pieces.map((p) => p.rings.map(toPath).join('')).join('');
  if (!id) { around.push(d); continue; }
  // Frame the mainland and large islands, not every far-off islet.
  const framed = pieces.filter((p) => p.size > pieces[0].size * 0.04).flatMap((p) => p.rings[0]);
  const xs = framed.map((p) => p[0]);
  const ys = framed.map((p) => p[1]);
  countries[id] = { d, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round) };
}

const missing = Object.keys(ISO_CODES).filter((id) => !countries[id]);
if (missing.length) throw new Error(`No outline for ${missing.join(', ')}`);
fs.writeFileSync(outPath, `${JSON.stringify({
  source: 'Natural Earth 1:50m, public domain, via world-atlas 2.0.2',
  countries: Object.fromEntries(Object.entries(countries).sort(([a], [b]) => a.localeCompare(b))),
  around: around.join(''),
}, null, 1)}\n`);
console.log(`Wrote data/map.json: ${Object.keys(countries).length} countries, ${Math.round(fs.statSync(outPath).size / 1024)} kB`);
