import { describe, expect, it } from 'vitest';
import { addLine, createCart } from '../src/cart/cart.js';
import { priceCart } from '../src/pricing/pricing-engine.js';
import { headphones, novel } from './fixtures.js';

describe('priceCart', () => {
  it('prices an empty cart as all zeros', () => {
    const breakdown = priceCart(createCart());
    expect(breakdown).toEqual({
      subtotalCents: 0,
      discounts: [],
      discountTotalCents: 0,
      taxableBaseCents: 0,
      taxCents: 0,
      shippingCents: 0,
      totalCents: 0,
    });
  });

  it('prices a simple cart with no discounts', () => {
    const cart = addLine(createCart(), novel, 1);
    const breakdown = priceCart(cart);
    expect(breakdown.subtotalCents).toBe(3200);
    expect(breakdown.discountTotalCents).toBe(0);
    expect(breakdown.taxableBaseCents).toBe(3200);
    expect(breakdown.taxCents).toBe(224);
    expect(breakdown.shippingCents).toBe(1990);
    expect(breakdown.totalCents).toBe(3200 + 224 + 1990);
  });

  it('reflects discounts in the taxable base and the total', () => {
    const cart = addLine(createCart(), headphones, 1);
    const breakdown = priceCart(cart, [{ kind: 'percentage', code: 'ALL10', percent: 10 }]);
    expect(breakdown.discounts).toEqual([{ code: 'ALL10', amountCents: 2990 }]);
    expect(breakdown.taxableBaseCents).toBe(26910);
    expect(breakdown.totalCents).toBe(
      breakdown.taxableBaseCents + breakdown.taxCents + breakdown.shippingCents,
    );
  });

  it('never produces a negative total when discounts exceed the subtotal', () => {
    const cart = addLine(createCart(), novel, 1);
    const breakdown = priceCart(cart, [{ kind: 'fixed', code: 'HUGE', amountCents: 999999 }]);
    expect(breakdown.taxableBaseCents).toBe(0);
    expect(breakdown.totalCents).toBeGreaterThanOrEqual(0);
  });

  it('gives gold customers their tier bonus and free shipping', () => {
    const cart = { ...addLine(createCart(), headphones, 1), customerTier: 'gold' as const };
    const breakdown = priceCart(cart, [{ kind: 'tierBonus', code: 'GOLD' }]);
    expect(breakdown.discountTotalCents).toBe(2990);
    expect(breakdown.shippingCents).toBe(0);
  });
});
