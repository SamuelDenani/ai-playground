import { describe, expect, it } from 'vitest';
import { addLine, createCart } from '../src/cart/cart.js';
import { rateBpsFor, taxCents } from '../src/pricing/tax.js';
import { coffee, headphones, novel } from './fixtures.js';

describe('rateBpsFor', () => {
  it('uses the reduced rate for food and books', () => {
    expect(rateBpsFor('BR', 'food')).toBe(700);
    expect(rateBpsFor('EU', 'book')).toBe(600);
    expect(rateBpsFor('US', 'food')).toBe(0);
  });

  it('uses the standard rate for everything else', () => {
    expect(rateBpsFor('BR', 'electronics')).toBe(1700);
    expect(rateBpsFor('US', 'clothing')).toBe(700);
    expect(rateBpsFor('EU', 'service')).toBe(2100);
  });
});

describe('taxCents', () => {
  it('is zero for an empty cart', () => {
    expect(taxCents(createCart(), 0)).toBe(0);
  });

  it('taxes each line at its own rate', () => {
    const cart = addLine(addLine(createCart(), novel, 1), headphones, 1); // 3200 book + 29900 elec
    expect(taxCents(cart, 0)).toBe(224 + 5083);
  });

  it('spreads an order-level discount proportionally across lines', () => {
    const cart = addLine(addLine(createCart(), coffee, 2), headphones, 1); // 9000 + 29900
    const withoutDiscount = taxCents(cart, 0);
    const withDiscount = taxCents(cart, 3890);
    expect(withDiscount).toBeLessThan(withoutDiscount);
    expect(withDiscount).toBe(567 + 4575);
  });

  it('never produces negative tax when the discount exceeds a line', () => {
    const cart = addLine(createCart(), novel, 1);
    expect(taxCents(cart, 100000)).toBe(0);
  });

  it('applies the region rate', () => {
    const cart = addLine(createCart(), headphones, 1);
    expect(taxCents({ ...cart, region: 'US' }, 0)).toBe(2093);
    expect(taxCents({ ...cart, region: 'EU' }, 0)).toBe(6279);
  });
});
