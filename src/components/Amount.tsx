import React from 'react';

const SYMBOL: Record<string, string> = { EUR: '€', GBP: '£' };

interface Props { id: string; label: string; hint?: React.ReactNode; value: number; onChange: (n: number) => void; per?: string; currency?: string; step?: number }

/** A money (or number) field: empty means zero. */
export default function Amount({ id, label, hint, value, onChange, per = 'a month', currency = 'EUR', step = 10 }: Props) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="amount">
        {currency && <span aria-hidden="true">{SYMBOL[currency] ?? currency}</span>}
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min="0"
          step={step}
          value={value === 0 ? '' : value}
          placeholder="0"
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
        />
        <span>{per}</span>
      </div>
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}
