import { describe, expect, it } from 'vitest';
import {
  MoneyError,
  applyPercent,
  assertValidCents,
  clampCents,
  formatCents,
  roundCents,
  sumCents,
} from '../src/utils/money.js';

describe('assertValidCents', () => {
  it('returns the value for a valid amount', () => {
    expect(assertValidCents(1234)).toBe(1234);
    expect(assertValidCents(0)).toBe(0);
  });

  it('rejects non-finite values', () => {
    expect(() => assertValidCents(Number.NaN)).toThrow(MoneyError);
    expect(() => assertValidCents(Number.POSITIVE_INFINITY)).toThrow(/finite/);
  });

  it('rejects fractional cents', () => {
    expect(() => assertValidCents(10.5)).toThrow(/integer number of cents/);
  });

  it('rejects negative amounts and uses the label', () => {
    expect(() => assertValidCents(-1, 'price')).toThrow(/price must not be negative/);
  });
});

describe('roundCents', () => {
  it('rounds half away from zero', () => {
    expect(roundCents(2.5)).toBe(3);
    expect(roundCents(-2.5)).toBe(-3);
    expect(roundCents(2.4)).toBe(2);
    expect(roundCents(-2.4)).toBe(-2);
  });
});

describe('applyPercent', () => {
  it('computes a percentage of an amount', () => {
    expect(applyPercent(10000, 10)).toBe(1000);
    expect(applyPercent(3333, 33)).toBe(1100);
  });

  it('supports the boundary percentages', () => {
    expect(applyPercent(5000, 0)).toBe(0);
    expect(applyPercent(5000, 100)).toBe(5000);
  });

  it('rejects out-of-range percentages', () => {
    expect(() => applyPercent(100, -1)).toThrow(MoneyError);
    expect(() => applyPercent(100, 101)).toThrow(/between 0 and 100/);
  });
});

describe('sumCents', () => {
  it('sums a list and returns 0 for an empty one', () => {
    expect(sumCents([100, 200, 300])).toBe(600);
    expect(sumCents([])).toBe(0);
  });
});

describe('clampCents', () => {
  it('clamps to the range', () => {
    expect(clampCents(50, 0, 100)).toBe(50);
    expect(clampCents(-10, 0, 100)).toBe(0);
    expect(clampCents(150, 0, 100)).toBe(100);
  });

  it('rejects an inverted range', () => {
    expect(() => clampCents(5, 100, 0)).toThrow(/inverted/);
  });
});

describe('formatCents', () => {
  it('formats per region', () => {
    expect(formatCents(123456, 'US')).toBe('$1,234.56');
    expect(formatCents(123456, 'BR')).toMatch(/1\.234,56/);
    expect(formatCents(123456, 'EU')).toMatch(/1\.234,56/);
  });
});
