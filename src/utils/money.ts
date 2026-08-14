/**
 * All money in this codebase is integer cents. Never floats — rounding drift in
 * a pricing engine is the kind of bug that only shows up in production invoices.
 */

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}

export function assertValidCents(value: number, label = 'amount'): number {
  if (!Number.isFinite(value)) {
    throw new MoneyError(`${label} must be a finite number, got ${String(value)}`);
  }
  if (!Number.isInteger(value)) {
    throw new MoneyError(`${label} must be an integer number of cents, got ${value}`);
  }
  if (value < 0) {
    throw new MoneyError(`${label} must not be negative, got ${value}`);
  }
  return value;
}

/** Half-up rounding, which is what accountants expect (and Math.round is not, for negatives). */
export function roundCents(value: number): number {
  return value >= 0 ? Math.floor(value + 0.5) : -Math.floor(-value + 0.5);
}

export function applyPercent(cents: number, percent: number): number {
  if (percent < 0 || percent > 100) {
    throw new MoneyError(`percent must be between 0 and 100, got ${percent}`);
  }
  return roundCents((cents * percent) / 100);
}

export function sumCents(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function clampCents(value: number, min: number, max: number): number {
  if (min > max) {
    throw new MoneyError(`clamp range is inverted: min=${min} max=${max}`);
  }
  return Math.min(Math.max(value, min), max);
}

export function formatCents(cents: number, region: 'BR' | 'US' | 'EU'): string {
  const locales = { BR: 'pt-BR', US: 'en-US', EU: 'de-DE' } as const;
  const currencies = { BR: 'BRL', US: 'USD', EU: 'EUR' } as const;
  return new Intl.NumberFormat(locales[region], {
    style: 'currency',
    currency: currencies[region],
  }).format(cents / 100);
}
