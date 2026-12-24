import { useEffect, useState } from 'react';

/** 'eu' covers EU, EEA and Swiss citizens. Set once in the header, used on every page. */
export type Passport = 'eu' | 'noneu';

const EVENT = 'passportchange';

export const getPassport = (): Passport =>
  document.documentElement.dataset.passport === 'noneu' ? 'noneu' : 'eu';

export function setPassport(value: Passport) {
  document.documentElement.dataset.passport = value;
  try { localStorage.setItem('passport', value); } catch { /* private mode: keep it for this page only */ }
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function onPassportChange(callback: () => void) {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}

/** Renders as 'eu' on the server, then follows the header switch. */
export function usePassport(): Passport {
  const [passport, set] = useState<Passport>('eu');
  useEffect(() => {
    const sync = () => set(getPassport());
    sync();
    return onPassportChange(sync);
  }, []);
  return passport;
}
