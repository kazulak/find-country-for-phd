import { useEffect, useState } from 'react';
import { distanceKm, roundKm } from '../../lib/distance.js';

/** The city someone would travel back to. Optional, kept in this browser, used for distances only. */
export interface Home { name: string; country: string; lat: number; lon: number }

const KEY = 'home';
const EVENT = 'homechange';
let current: Home | null | undefined;

export function getHome(): Home | null {
  if (current === undefined) {
    current = null;
    try {
      const h = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (h && typeof h.name === 'string' && typeof h.country === 'string' && Math.abs(h.lat) <= 90 && Math.abs(h.lon) <= 180) current = h;
    } catch { /* private mode or broken data: no home */ }
  }
  return current ?? null;
}

export function setHome(home: Home | null) {
  current = home;
  try {
    if (home) localStorage.setItem(KEY, JSON.stringify(home));
    else localStorage.removeItem(KEY);
  } catch { /* private mode: keep it for this page only */ }
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function onHomeChange(callback: () => void) {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}

export function useHome(): Home | null {
  const [home, set] = useState<Home | null>(null);
  useEffect(() => {
    const sync = () => set(getHome());
    sync();
    return onHomeChange(sync);
  }, []);
  return home;
}

export const kmFrom = (home: Home, place: { lat: number; lon: number }) => roundKm(distanceKm(home, place));
export const kmText = (km: number) => (km === 0 ? 'Home' : `${km.toLocaleString('en-GB')} km`);

/** Documented Google Maps link: https://developers.google.com/maps/documentation/urls/get-started */
export const routeUrl = (home: Home, city: { name: string; countryName: string }) =>
  `https://www.google.com/maps/dir/?${new URLSearchParams({
    api: '1', origin: `${home.name}, ${home.country}`, destination: `${city.name}, ${city.countryName}`, travelmode: 'transit',
  })}`;
