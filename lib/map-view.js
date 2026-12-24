/** Where to point the map. A view is [x, y, width, height] in map units, always in the map's own proportions. */
import { MAP_WIDTH, MAP_HEIGHT } from './projection.js';

export const FULL_VIEW = [0, 0, MAP_WIDTH, MAP_HEIGHT];
const MIN_WIDTH = 800; // Luxembourg and Malta keep some neighbours in sight

/** Smallest view that holds the box [x0, y0, x1, y1] and the given points, with room for labels. */
export function viewFor(box, points = [], padding = 0.06) {
  const x0 = Math.min(box[0], ...points.map((p) => p[0]));
  const y0 = Math.min(box[1], ...points.map((p) => p[1]));
  const x1 = Math.max(box[2], ...points.map((p) => p[0]));
  const y1 = Math.max(box[3], ...points.map((p) => p[1]));
  const ratio = MAP_HEIGHT / MAP_WIDTH;
  const width = Math.max(MIN_WIDTH, ((x1 - x0) * (1 + 2 * padding)), ((y1 - y0) * (1 + 2 * padding)) / ratio);
  const height = width * ratio;
  return [(x0 + x1 - width) / 2, (y0 + y1 - height) / 2, width, height].map(Math.round);
}

/** Largest cities first, skipping any that would sit on top of one already placed. */
export function spreadOut(cities, minDistance) {
  const placed = [];
  for (const city of [...cities].sort((a, b) => b.population - a.population)) {
    if (placed.every((p) => Math.hypot(p.x - city.x, p.y - city.y) >= minDistance)) placed.push(city);
  }
  return placed;
}

/**
 * Which side of its dot each label goes, so that labels in one view do not cover each other.
 * Sizes are fractions of the view: `w(city)` is the label's width, `h` its height. A label
 * that fits nowhere gets 'none': the dot stays, and the list next to the map has the name.
 * With `onlyLabelled`, cities whose label does not fit are left out altogether.
 */
export function placeLabels(cities, view, w, h, { onlyLabelled = false } = {}) {
  const boxes = [];
  const sides = {};
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const at = (c) => [(c.x - view[0]) / view[2], (c.y - view[1]) / view[3]];
  const dot = 0.012;
  const dotOf = (c) => { const [x, y] = at(c); return { id: c.id, x: x - dot, y: y - dot, w: 2 * dot, h: 2 * dot }; };
  const dots = onlyLabelled ? [] : cities.map(dotOf);
  for (const c of [...cities].sort((a, b) => b.population - a.population)) {
    const [x, y] = at(c);
    const width = w(c);
    const options = {
      right: { x: x + dot, y: y - h / 2, w: width, h },
      left: { x: x - dot - width, y: y - h / 2, w: width, h },
      top: { x: x - width / 2, y: y - dot - h, w: width, h },
      bottom: { x: x - width / 2, y: y + dot, w: width, h },
    };
    const fits = (b) => b.x >= 0 && b.x + b.w <= 1 && b.y >= 0 && b.y + b.h <= 1
      && !boxes.some((o) => overlaps(o, b)) && !dots.some((o) => o.id !== c.id && overlaps(o, b));
    const covered = onlyLabelled && boxes.some((o) => overlaps(o, dotOf(c)));
    const side = covered ? 'none' : Object.keys(options).find((s) => fits(options[s])) ?? 'none';
    if (onlyLabelled) {
      if (side === 'none') continue;
      dots.push(dotOf(c));
    }
    sides[c.id] = side;
    if (side !== 'none') boxes.push(options[side]);
  }
  return sides;
}
