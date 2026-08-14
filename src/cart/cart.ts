import type { Cart, CartLine, Product } from '../domain/types.js';
import { assertValidCents, sumCents } from '../utils/money.js';

export function createCart(cart: Partial<Cart> = {}): Cart {
  return {
    lines: cart.lines ?? [],
    customerTier: cart.customerTier ?? 'standard',
    region: cart.region ?? 'BR',
  };
}

export function addLine(cart: Cart, product: Product, quantity = 1): Cart {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new RangeError(`quantity must be a positive integer, got ${quantity}`);
  }
  assertValidCents(product.unitPriceCents, `unitPriceCents for ${product.sku}`);

  const existing = cart.lines.find((line) => line.product.sku === product.sku);
  const lines = existing
    ? cart.lines.map((line) =>
        line.product.sku === product.sku ? { ...line, quantity: line.quantity + quantity } : line,
      )
    : [...cart.lines, { product, quantity }];

  return { ...cart, lines };
}

export function removeLine(cart: Cart, sku: string): Cart {
  return { ...cart, lines: cart.lines.filter((line) => line.product.sku !== sku) };
}

export function lineSubtotalCents(line: CartLine): number {
  return line.product.unitPriceCents * line.quantity;
}

export function subtotalCents(cart: Cart): number {
  return sumCents(cart.lines.map(lineSubtotalCents));
}

export function itemCount(cart: Cart): number {
  return cart.lines.reduce((total, line) => total + line.quantity, 0);
}

export function isEmpty(cart: Cart): boolean {
  return cart.lines.length === 0;
}
