import { describe, expect, it } from 'vitest';
import type { Discount } from '../src/domain/types.js';
import { addLine, createCart } from '../src/cart/cart.js';
import { applyDiscounts, discountAmountCents } from '../src/pricing/discounts.js';
import { coffee, headphones, novel } from './fixtures.js';

const cartWithMixedGoods = addLine(addLine(createCart(), coffee, 2), headphones, 1); // 9000 + 29900

describe('percentage discounts', () => {
  it('applies to the whole cart when no category is set', () => {
    const discount: Discount = { kind: 'percentage', code: 'ALL10', percent: 10 };
    expect(discountAmountCents(cartWithMixedGoods, discount)).toBe(3890);
  });

  it('applies only to the matching category', () => {
    const discount: Discount = { kind: 'percentage', code: 'FOOD50', percent: 50, category: 'food' };
    expect(discountAmountCents(cartWithMixedGoods, discount)).toBe(4500);
  });

  it('is zero when nothing matches the category', () => {
    const discount: Discount = { kind: 'percentage', code: 'BOOK20', percent: 20, category: 'book' };
    expect(discountAmountCents(cartWithMixedGoods, discount)).toBe(0);
  });
});

describe('fixed discounts', () => {
  it('applies the flat amount', () => {
    const discount: Discount = { kind: 'fixed', code: 'FLAT20', amountCents: 2000 };
    expect(discountAmountCents(cartWithMixedGoods, discount)).toBe(2000);
  });

  it('is capped at the subtotal', () => {
    const cart = addLine(createCart(), novel, 1); // 3200
    const discount: Discount = { kind: 'fixed', code: 'FLAT100', amountCents: 10000 };
    expect(discountAmountCents(cart, discount)).toBe(3200);
  });

  it('does not apply below the minimum subtotal', () => {
    const cart = addLine(createCart(), novel, 1);
    const discount: Discount = {
      kind: 'fixed',
      code: 'BIGSPEND',
      amountCents: 1000,
      minSubtotalCents: 50000,
    };
    expect(discountAmountCents(cart, discount)).toBe(0);
  });

  it('applies exactly at the minimum subtotal', () => {
    const cart = addLine(createCart(), novel, 1);
    const discount: Discount = {
      kind: 'fixed',
      code: 'EXACT',
      amountCents: 500,
      minSubtotalCents: 3200,
    };
    expect(discountAmountCents(cart, discount)).toBe(500);
  });
});

describe('buy one get one', () => {
  it('discounts one unit per pair', () => {
    const cart = addLine(createCart(), novel, 4);
    const discount: Discount = { kind: 'buyOneGetOne', code: 'BOGO', sku: novel.sku };
    expect(discountAmountCents(cart, discount)).toBe(6400);
  });

  it('ignores the odd unit', () => {
    const cart = addLine(createCart(), novel, 3);
    const discount: Discount = { kind: 'buyOneGetOne', code: 'BOGO', sku: novel.sku };
    expect(discountAmountCents(cart, discount)).toBe(3200);
  });

  it('is zero when the sku is not in the cart', () => {
    const discount: Discount = { kind: 'buyOneGetOne', code: 'BOGO', sku: 'MISSING' };
    expect(discountAmountCents(cartWithMixedGoods, discount)).toBe(0);
  });
});

describe('tier bonus', () => {
  it.each([
    ['standard', 0],
    ['silver', 1945],
    ['gold', 3890],
  ] as const)('gives %s customers %d cents', (tier, expected) => {
    const cart = { ...cartWithMixedGoods, customerTier: tier };
    expect(discountAmountCents(cart, { kind: 'tierBonus', code: 'TIER' })).toBe(expected);
  });
});

describe('applyDiscounts', () => {
  it('stacks discounts against the original subtotal', () => {
    const applied = applyDiscounts(cartWithMixedGoods, [
      { kind: 'percentage', code: 'ALL10', percent: 10 },
      { kind: 'fixed', code: 'FLAT20', amountCents: 2000 },
    ]);
    expect(applied).toEqual([
      { code: 'ALL10', amountCents: 3890 },
      { code: 'FLAT20', amountCents: 2000 },
    ]);
  });

  it('never discounts more than the subtotal', () => {
    const cart = addLine(createCart(), novel, 1); // 3200
    const applied = applyDiscounts(cart, [
      { kind: 'fixed', code: 'A', amountCents: 3000 },
      { kind: 'fixed', code: 'B', amountCents: 3000 },
      { kind: 'fixed', code: 'C', amountCents: 3000 },
    ]);
    expect(applied.map((entry) => entry.amountCents)).toEqual([3000, 200]);
  });

  it('skips discounts that resolve to zero', () => {
    const applied = applyDiscounts(cartWithMixedGoods, [
      { kind: 'percentage', code: 'BOOK20', percent: 20, category: 'book' },
      { kind: 'fixed', code: 'FLAT20', amountCents: 2000 },
    ]);
    expect(applied).toEqual([{ code: 'FLAT20', amountCents: 2000 }]);
  });

  it('returns nothing for an empty discount list', () => {
    expect(applyDiscounts(cartWithMixedGoods, [])).toEqual([]);
  });
});
