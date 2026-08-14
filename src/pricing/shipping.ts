import type { Cart, Region } from '../domain/types.js';
import { itemCount } from '../cart/cart.js';

const BASE_SHIPPING_CENTS: Record<Region, number> = {
  BR: 1990,
  US: 599,
  EU: 890,
};

const FREE_SHIPPING_THRESHOLD_CENTS: Record<Region, number> = {
  BR: 19900,
  US: 4900,
  EU: 5900,
};

const PER_EXTRA_ITEM_CENTS = 150;

/** Digital-only orders never ship. */
function isDigitalOnly(cart: Cart): boolean {
  return cart.lines.length > 0 && cart.lines.every((line) => line.product.category === 'service');
}

export function shippingCents(cart: Cart, netSubtotalCents: number): number {
  if (cart.lines.length === 0 || isDigitalOnly(cart)) {
    return 0;
  }
  if (cart.customerTier === 'gold') {
    return 0;
  }
  if (netSubtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS[cart.region]) {
    return 0;
  }

  const extraItems = Math.max(itemCount(cart) - 1, 0);
  const base = BASE_SHIPPING_CENTS[cart.region] + extraItems * PER_EXTRA_ITEM_CENTS;
  return cart.customerTier === 'silver' ? Math.round(base / 2) : base;
}
