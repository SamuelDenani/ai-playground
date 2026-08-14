import type { Cart, Discount, PriceBreakdown } from '../domain/types.js';
import { subtotalCents } from '../cart/cart.js';
import { applyDiscounts } from './discounts.js';
import { shippingCents } from './shipping.js';
import { taxCents } from './tax.js';
import { sumCents } from '../utils/money.js';

export function priceCart(cart: Cart, discounts: readonly Discount[] = []): PriceBreakdown {
  const subtotal = subtotalCents(cart);
  const applied = applyDiscounts(cart, discounts);
  const discountTotal = sumCents(applied.map((entry) => entry.amountCents));
  const taxableBase = Math.max(subtotal - discountTotal, 0);
  const tax = taxCents(cart, discountTotal);
  const shipping = shippingCents(cart, taxableBase);

  return {
    subtotalCents: subtotal,
    discounts: applied,
    discountTotalCents: discountTotal,
    taxableBaseCents: taxableBase,
    taxCents: tax,
    shippingCents: shipping,
    totalCents: taxableBase + tax + shipping,
  };
}
