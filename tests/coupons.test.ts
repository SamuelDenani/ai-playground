import { describe, expect, it } from 'vitest';
import type { Coupon } from '../src/domain/types.js';
import { addLine, createCart } from '../src/cart/cart.js';
import { CouponError, redeemCoupon } from '../src/pricing/coupons.js';
import { coffee, headphones, novel } from './fixtures.js';

const NOW = 1_700_000_000_000;
const DAY = 86_400_000;

describe('redeemCoupon — percentage happy path', () => {
  it('applies 50% to a single-line cart with no category', () => {
    const cart = addLine(createCart(), headphones, 1); // 29900
    const coupon: Coupon = { code: 'HALF', kind: 'percentage', percent: 50, stacking: 'stacks' };
    const outcome = redeemCoupon(cart, [coupon], 'HALF', NOW);
    expect(outcome).toEqual({
      applied: true,
      code: 'HALF',
      amountCents: 14950, // 50% of 29900
      eligibleSkus: ['ELEC-HEADPHONES'],
      suppressedCodes: [],
    });
  });

  it('lists every SKU in cart order when there is no category', () => {
    const cart = addLine(addLine(createCart(), headphones, 1), coffee, 1); // 29900 + 4500
    const coupon: Coupon = { code: 'HALF', kind: 'percentage', percent: 50, stacking: 'stacks' };
    const outcome = redeemCoupon(cart, [coupon], 'HALF', NOW);
    expect(outcome.applied).toBe(true);
    expect(outcome.applied && outcome.eligibleSkus).toEqual(['ELEC-HEADPHONES', 'FOOD-COFFEE']);
  });

  it('percent: 100 equals the whole eligible base', () => {
    const cart = addLine(createCart(), headphones, 1); // 29900
    const coupon: Coupon = { code: 'FULL', kind: 'percentage', percent: 100, stacking: 'stacks' };
    const outcome = redeemCoupon(cart, [coupon], 'FULL', NOW);
    expect(outcome.applied).toBe(true);
    expect(outcome.applied && outcome.amountCents).toBe(29900);
  });
});

describe('redeemCoupon — fixed happy path', () => {
  it('applies a flat amount with no category', () => {
    const cart = addLine(addLine(createCart(), headphones, 1), coffee, 1); // 29900 + 4500 = 34400
    const coupon: Coupon = { code: 'FLAT20', kind: 'fixed', amountCents: 2000, stacking: 'stacks' };
    const outcome = redeemCoupon(cart, [coupon], 'FLAT20', NOW);
    expect(outcome.applied).toBe(true);
    expect(outcome.applied && outcome.amountCents).toBe(2000);
  });

  it('clamps a fixed amount to the eligible category base, not the cart subtotal', () => {
    const cart = addLine(addLine(createCart(), novel, 1), headphones, 1); // book 3200 + electronics 29900
    const coupon: Coupon = { code: 'BOOK100', kind: 'fixed', amountCents: 10000, stacking: 'stacks', category: 'book' };
    const outcome = redeemCoupon(cart, [coupon], 'BOOK100', NOW);
    expect(outcome).toEqual({
      applied: true,
      code: 'BOOK100',
      amountCents: 3200, // clamped to the book line, not the 33100 cart subtotal
      eligibleSkus: ['BOOK-NOVEL'],
      suppressedCodes: [],
    });
  });

  it('clamps a fixed amount to the cart subtotal when there is no category', () => {
    const cart = addLine(createCart(), novel, 1); // 3200
    const coupon: Coupon = { code: 'BIG100', kind: 'fixed', amountCents: 10000, stacking: 'stacks' };
    const outcome = redeemCoupon(cart, [coupon], 'BIG100', NOW);
    expect(outcome.applied).toBe(true);
    expect(outcome.applied && outcome.amountCents).toBe(3200);
  });
});

describe('redeemCoupon — code normalization', () => {
  it('normalizes whitespace and casing before matching the catalog', () => {
    const cart = addLine(createCart(), headphones, 1);
    const coupon: Coupon = { code: 'bemvindo10', kind: 'percentage', percent: 10, stacking: 'stacks' };
    const outcome = redeemCoupon(cart, [coupon], ' bemvindo10 ', NOW);
    expect(outcome.applied).toBe(true);
    expect(outcome.code).toBe('BEMVINDO10');
  });

  it('rejects an unknown code with the normalized code echoed back', () => {
    const cart = addLine(createCart(), headphones, 1);
    const coupon: Coupon = { code: 'HALF', kind: 'percentage', percent: 50, stacking: 'stacks' };
    const outcome = redeemCoupon(cart, [coupon], '  nope ', NOW);
    expect(outcome).toEqual({ applied: false, code: 'NOPE', reason: 'UNKNOWN_CODE' });
  });
});

describe('redeemCoupon — validity window', () => {
  const cart = addLine(createCart(), headphones, 1); // 29900
  const windowCoupon = (window: { validFromMs?: number; validUntilMs?: number }): Coupon =>
    ({ code: 'WINDOW10', kind: 'percentage', percent: 10, stacking: 'stacks', ...window });

  it.each([
    ['validFromMs in the future, no validUntilMs', { validFromMs: NOW + DAY }, 'NOT_YET_VALID'] as const,
    ['validUntilMs in the past, no validFromMs', { validUntilMs: NOW - DAY }, 'EXPIRED'] as const,
  ])('rejects when %s', (_label, window, reason) => {
    expect(redeemCoupon(cart, [windowCoupon(window)], 'WINDOW10', NOW)).toEqual({ applied: false, code: 'WINDOW10', reason });
  });

  it.each([
    ['validFromMs equal to nowMs (inclusive edge)', { validFromMs: NOW }],
    ['validUntilMs equal to nowMs (inclusive edge)', { validUntilMs: NOW }],
    ['both dates set, correctly ordered', { validFromMs: NOW - DAY, validUntilMs: NOW + DAY }],
    ['neither validFromMs nor validUntilMs set', {}],
  ])('applies when %s', (_label, window) => {
    const outcome = redeemCoupon(cart, [windowCoupon(window)], 'WINDOW10', NOW);
    expect(outcome.applied).toBe(true);
    expect(outcome.applied && outcome.amountCents).toBe(2990); // 10% of 29900
  });
});

describe('redeemCoupon — category eligibility', () => {
  it('restricts the base and eligibleSkus to lines in the coupon category', () => {
    const cart = addLine(addLine(createCart(), coffee, 1), headphones, 1); // food 4500 + electronics 29900
    const coupon: Coupon = { code: 'FOOD50', kind: 'percentage', percent: 50, stacking: 'stacks', category: 'food' };
    const outcome = redeemCoupon(cart, [coupon], 'FOOD50', NOW);
    expect(outcome).toEqual({
      applied: true,
      code: 'FOOD50',
      amountCents: 2250, // 50% of 4500
      eligibleSkus: ['FOOD-COFFEE'],
      suppressedCodes: [],
    });
  });

  it('rejects NO_ELIGIBLE_ITEMS when no line matches the category', () => {
    const cart = addLine(addLine(createCart(), coffee, 1), headphones, 1);
    const coupon: Coupon = { code: 'BOOK50', kind: 'percentage', percent: 50, stacking: 'stacks', category: 'book' };
    const outcome = redeemCoupon(cart, [coupon], 'BOOK50', NOW);
    expect(outcome).toEqual({ applied: false, code: 'BOOK50', reason: 'NO_ELIGIBLE_ITEMS' });
  });

  it('rejects NO_ELIGIBLE_ITEMS for an empty cart', () => {
    const coupon: Coupon = { code: 'HALF', kind: 'percentage', percent: 50, stacking: 'stacks' };
    const outcome = redeemCoupon(createCart(), [coupon], 'HALF', NOW);
    expect(outcome).toEqual({ applied: false, code: 'HALF', reason: 'NO_ELIGIBLE_ITEMS' });
  });
});

describe('redeemCoupon — minimum subtotal threshold', () => {
  it('rejects BELOW_MIN_SUBTOTAL when the gross cart subtotal is below the minimum', () => {
    const cart = addLine(createCart(), novel, 1); // 3200
    const coupon: Coupon = { code: 'MIN500', kind: 'fixed', amountCents: 1000, stacking: 'stacks', minSubtotalCents: 50000 };
    const outcome = redeemCoupon(cart, [coupon], 'MIN500', NOW);
    expect(outcome).toEqual({ applied: false, code: 'MIN500', reason: 'BELOW_MIN_SUBTOTAL' });
  });

  it('applies when the gross cart subtotal exactly meets the minimum', () => {
    const cart = addLine(createCart(), novel, 1); // 3200
    const coupon: Coupon = { code: 'MIN500', kind: 'fixed', amountCents: 500, stacking: 'stacks', minSubtotalCents: 3200 };
    const outcome = redeemCoupon(cart, [coupon], 'MIN500', NOW);
    expect(outcome.applied).toBe(true);
    expect(outcome.applied && outcome.amountCents).toBe(500);
  });

  it('measures the minimum against the gross subtotal, not the eligible base', () => {
    const cart = addLine(addLine(createCart(), coffee, 1), headphones, 1); // gross 4500 + 29900 = 34400
    const coupon: Coupon = {
      code: 'FOODMIN',
      kind: 'percentage',
      percent: 50,
      stacking: 'stacks',
      category: 'food',
      minSubtotalCents: 30000, // above the food-only eligible base (4500), below the gross subtotal (34400)
    };
    const outcome = redeemCoupon(cart, [coupon], 'FOODMIN', NOW);
    expect(outcome.applied).toBe(true);
    expect(outcome.applied && outcome.amountCents).toBe(2250); // 50% of 4500
  });
});

describe('redeemCoupon — catalog validation', () => {
  const duplicateCatalog: Coupon[] = [
    { code: 'ABC', kind: 'percentage', percent: 10, stacking: 'stacks' },
    { code: 'abc', kind: 'percentage', percent: 10, stacking: 'stacks' },
  ];

  it.each([
    ['a code that exists in the catalog', 'ABC'],
    ['a code that does not exist in the catalog', 'ZZZ'],
  ])('throws CouponError for a duplicate catalog when redeeming %s', (_label, code) => {
    const cart = addLine(createCart(), headphones, 1);
    expect(() => redeemCoupon(cart, duplicateCatalog, code, NOW)).toThrow(CouponError);
    expect(() => redeemCoupon(cart, duplicateCatalog, code, NOW)).toThrow(/duplicate/);
  });

  it('throws CouponError when the same code appears twice with identical casing', () => {
    const cart = addLine(createCart(), headphones, 1);
    const catalog: Coupon[] = [
      { code: 'SAME', kind: 'percentage', percent: 10, stacking: 'stacks' },
      { code: 'SAME', kind: 'percentage', percent: 10, stacking: 'stacks' },
    ];
    expect(() => redeemCoupon(cart, catalog, 'SAME', NOW)).toThrow(CouponError);
    expect(() => redeemCoupon(cart, catalog, 'SAME', NOW)).toThrow(/duplicate/);
  });

  it.each([
    ['percent: 0', 0],
    ['percent: -10', -10],
    ['percent: 101', 101],
    ['percent: 150', 150],
    ['percent: NaN', NaN],
  ])('throws CouponError for %s', (_label, percent) => {
    const cart = addLine(createCart(), headphones, 1);
    const catalog: Coupon[] = [{ code: 'BADPCT', kind: 'percentage', percent, stacking: 'stacks' }];
    expect(() => redeemCoupon(cart, catalog, 'BADPCT', NOW)).toThrow(CouponError);
    expect(() => redeemCoupon(cart, catalog, 'BADPCT', NOW)).toThrow(/percent/);
  });

  it.each([
    ['amountCents: 10.5', 10.5],
    ['amountCents: 0', 0],
    ['amountCents: -500', -500],
  ])('throws CouponError for %s', (_label, amountCents) => {
    const cart = addLine(createCart(), headphones, 1);
    const catalog: Coupon[] = [{ code: 'BADFIXED', kind: 'fixed', amountCents, stacking: 'stacks' }];
    expect(() => redeemCoupon(cart, catalog, 'BADFIXED', NOW)).toThrow(CouponError);
    expect(() => redeemCoupon(cart, catalog, 'BADFIXED', NOW)).toThrow(/amountCents/);
  });

  it('throws CouponError when validFromMs is after validUntilMs', () => {
    const cart = addLine(createCart(), headphones, 1);
    const catalog: Coupon[] = [
      {
        code: 'INVERTED',
        kind: 'percentage',
        percent: 10,
        stacking: 'stacks',
        validFromMs: NOW + DAY,
        validUntilMs: NOW - DAY,
      },
    ];
    expect(() => redeemCoupon(cart, catalog, 'INVERTED', NOW)).toThrow(CouponError);
    expect(() => redeemCoupon(cart, catalog, 'INVERTED', NOW)).toThrow(/validFrom/);
  });
});
