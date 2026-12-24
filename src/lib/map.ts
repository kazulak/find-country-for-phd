import map from '../../data/map.json';
import type { City } from '../data/cities';
import { project } from '../../lib/projection.js';
import { FULL_VIEW, placeLabels, spreadOut, viewFor } from '../../lib/map-view.js';

export type View = [number, number, number, number];
export type Placed = City & { x: number; y: number };

export const outlines = map.countries as unknown as Record<string, { d: string; box: number[] }>;
export const around = map.around;

export const place = (city: City): Placed => {
  const [x, y] = project(city.lon, city.lat).map(Math.round);
  return { ...city, x, y };
};
export const viewOf = (countryId: string, cities: Placed[]) =>
  viewFor(outlines[countryId].box, cities.map((c) => [c.x, c.y])) as View;

// Rough sizes in pixels, for a wide map and a phone-sized one (country pages use the small one everywhere).
const FRAMES = { wide: { px: 640, char: 7.6, line: 21 }, phone: { px: 320, char: 7.4, line: 21 } };
const TAP = 24.5; // WCAG 2.2 asks for 24 px tap targets

/**
 * For each city: which side its label goes on, 'none' if the label would cover another, or
 * 'off' if even the dot is too close to a bigger city to tap. The lists always have them all.
 */
export function labelSides(cities: Placed[], view: readonly number[], frame: keyof typeof FRAMES, text: (c: Placed) => string) {
  const { px, char, line } = FRAMES[frame];
  const shown = spreadOut(cities, (TAP / px) * view[2]) as Placed[];
  const sides = placeLabels(shown, view, (c: Placed) => (text(c).length * char + 10) / px, line / (px * 0.97)) as Record<string, string>;
  return Object.fromEntries(cities.map((c) => [c.id, sides[c.id] ?? 'off']));
}

/** The whole-Europe view: the largest cities, as many as fit with their names. */
export function overviewSides(cities: Placed[], minDistance: number) {
  const { px, char, line } = FRAMES.wide;
  return placeLabels(spreadOut(cities, minDistance), FULL_VIEW, (c: Placed) => (c.name.length * char + 10) / px, line / (px * 0.97), { onlyLabelled: true }) as Record<string, string>;
}

export { FULL_VIEW };
