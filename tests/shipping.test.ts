import { describe, expect, it } from 'vitest';
import { addLine, createCart } from '../src/cart/cart.js';
import { shippingCents } from '../src/pricing/shipping.js';
import { consulting, novel, tshirt } from './fixtures.js';

describe('shippingCents', () => {
  it('is free for an empty cart', () => {
    expect(shippingCents(createCart(), 0)).toBe(0);
  });

  it('is free for a digital-only order', () => {
    const cart = addLine(createCart(), consulting, 1);
    expect(shippingCents(cart, 50000)).toBe(0);
  });

  it('charges when a physical item joins a digital order', () => {
    const cart = addLine(addLine(createCart(), consulting, 1), novel, 1);
    expect(shippingCents(cart, 1000)).toBeGreaterThan(0);
  });

  it('is free for gold customers', () => {
    const cart = { ...addLine(createCart(), novel, 1), customerTier: 'gold' as const };
    expect(shippingCents(cart, 100)).toBe(0);
  });

  it('is free above the regional threshold', () => {
    const cart = addLine(createCart(), tshirt, 1);
    expect(shippingCents(cart, 19900)).toBe(0);
    expect(shippingCents(cart, 19899)).toBeGreaterThan(0);
  });

  it('adds a per-extra-item fee', () => {
    const one = addLine(createCart(), novel, 1);
    const three = addLine(createCart(), novel, 3);
    expect(shippingCents(one, 100)).toBe(1990);
    expect(shippingCents(three, 100)).toBe(1990 + 2 * 150);
  });

  it('halves the fee for silver customers', () => {
    const cart = { ...addLine(createCart(), novel, 1), customerTier: 'silver' as const };
    expect(shippingCents(cart, 100)).toBe(995);
  });

  it('uses the regional base fee', () => {
    const cart = addLine(createCart(), novel, 1);
    expect(shippingCents({ ...cart, region: 'US' }, 100)).toBe(599);
    expect(shippingCents({ ...cart, region: 'EU' }, 100)).toBe(890);
  });
});
