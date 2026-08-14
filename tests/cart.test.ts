import { describe, expect, it } from 'vitest';
import {
  addLine,
  createCart,
  isEmpty,
  itemCount,
  lineSubtotalCents,
  removeLine,
  subtotalCents,
} from '../src/cart/cart.js';
import { coffee, headphones, novel } from './fixtures.js';

describe('createCart', () => {
  it('defaults to an empty standard-tier BR cart', () => {
    const cart = createCart();
    expect(cart.lines).toEqual([]);
    expect(cart.customerTier).toBe('standard');
    expect(cart.region).toBe('BR');
    expect(isEmpty(cart)).toBe(true);
  });

  it('honours overrides', () => {
    const cart = createCart({ customerTier: 'gold', region: 'US' });
    expect(cart.customerTier).toBe('gold');
    expect(cart.region).toBe('US');
  });
});

describe('addLine', () => {
  it('appends a new product', () => {
    const cart = addLine(createCart(), coffee, 2);
    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0]?.quantity).toBe(2);
    expect(isEmpty(cart)).toBe(false);
  });

  it('merges quantity for a product already in the cart', () => {
    const cart = addLine(addLine(createCart(), coffee, 2), coffee, 3);
    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0]?.quantity).toBe(5);
  });

  it('defaults quantity to one', () => {
    expect(addLine(createCart(), novel).lines[0]?.quantity).toBe(1);
  });

  it('does not mutate the original cart', () => {
    const original = createCart();
    addLine(original, coffee);
    expect(original.lines).toHaveLength(0);
  });

  it('rejects invalid quantities', () => {
    expect(() => addLine(createCart(), coffee, 0)).toThrow(RangeError);
    expect(() => addLine(createCart(), coffee, -1)).toThrow(/positive integer/);
    expect(() => addLine(createCart(), coffee, 1.5)).toThrow(RangeError);
  });

  it('rejects a product with an invalid price', () => {
    expect(() => addLine(createCart(), { ...coffee, unitPriceCents: -100 })).toThrow(/unitPriceCents/);
  });
});

describe('removeLine', () => {
  it('removes the matching sku and leaves the rest', () => {
    const cart = addLine(addLine(createCart(), coffee), novel);
    const result = removeLine(cart, coffee.sku);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]?.product.sku).toBe(novel.sku);
  });

  it('is a no-op for an unknown sku', () => {
    const cart = addLine(createCart(), coffee);
    expect(removeLine(cart, 'NOPE').lines).toHaveLength(1);
  });
});

describe('totals', () => {
  it('computes line subtotal, cart subtotal and item count', () => {
    const cart = addLine(addLine(createCart(), coffee, 2), headphones, 1);
    expect(lineSubtotalCents({ product: coffee, quantity: 2 })).toBe(9000);
    expect(subtotalCents(cart)).toBe(9000 + 29900);
    expect(itemCount(cart)).toBe(3);
  });

  it('returns zero for an empty cart', () => {
    expect(subtotalCents(createCart())).toBe(0);
    expect(itemCount(createCart())).toBe(0);
  });
});
