import { describe, expect, it } from 'vitest';
import type { Coupon } from '../src/domain/types.js';
import { addLine, createCart } from '../src/cart/cart.js';
import { CouponError, redeemCoupon } from '../src/pricing/coupons.js';
import { coffee, headphones } from './fixtures.js';

const NOW = 1_700_000_000_000;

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
    const cart = addLine(addLine(createCart(), headphones, 1), coffee, 1); // 29900 + 34400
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
});
