import type { AppliedDiscount, Cart, CustomerTier, Discount } from '../domain/types.js';
import { lineSubtotalCents, subtotalCents } from '../cart/cart.js';
import { applyPercent } from '../utils/money.js';

const TIER_BONUS_PERCENT: Record<CustomerTier, number> = {
  standard: 0,
  silver: 5,
  gold: 10,
};

function percentageDiscountCents(cart: Cart, discount: Extract<Discount, { kind: 'percentage' }>): number {
  const eligible = discount.category
    ? cart.lines.filter((line) => line.product.category === discount.category)
    : cart.lines;
  const base = eligible.reduce((total, line) => total + lineSubtotalCents(line), 0);
  return applyPercent(base, discount.percent);
}

function fixedDiscountCents(cart: Cart, discount: Extract<Discount, { kind: 'fixed' }>): number {
  const subtotal = subtotalCents(cart);
  if (discount.minSubtotalCents !== undefined && subtotal < discount.minSubtotalCents) {
    return 0;
  }
  return Math.min(discount.amountCents, subtotal);
}

function buyOneGetOneCents(cart: Cart, discount: Extract<Discount, { kind: 'buyOneGetOne' }>): number {
  const line = cart.lines.find((candidate) => candidate.product.sku === discount.sku);
  if (!line) {
    return 0;
  }
  return Math.floor(line.quantity / 2) * line.product.unitPriceCents;
}

function tierBonusCents(cart: Cart): number {
  return applyPercent(subtotalCents(cart), TIER_BONUS_PERCENT[cart.customerTier]);
}

export function discountAmountCents(cart: Cart, discount: Discount): number {
  switch (discount.kind) {
    case 'percentage':
      return percentageDiscountCents(cart, discount);
    case 'fixed':
      return fixedDiscountCents(cart, discount);
    case 'buyOneGetOne':
      return buyOneGetOneCents(cart, discount);
    case 'tierBonus':
      return tierBonusCents(cart);
  }
}

/**
 * Discounts are applied against the original subtotal (not compounded), then the
 * total is capped at the subtotal so a stack of coupons can never produce a refund.
 */
export function applyDiscounts(cart: Cart, discounts: readonly Discount[]): readonly AppliedDiscount[] {
  const subtotal = subtotalCents(cart);
  const applied: AppliedDiscount[] = [];
  let remaining = subtotal;

  for (const discount of discounts) {
    if (remaining <= 0) {
      break;
    }
    const amount = Math.min(discountAmountCents(cart, discount), remaining);
    if (amount > 0) {
      applied.push({ code: discount.code, amountCents: amount });
      remaining -= amount;
    }
  }

  return applied;
}
