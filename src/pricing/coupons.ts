import type { Cart, CartLine, Coupon, CouponOutcome, CouponRejectionReason, ProductCategory } from '../domain/types.js';
import { lineSubtotalCents, subtotalCents } from '../cart/cart.js';
import { applyPercent, sumCents } from '../utils/money.js';

export class CouponError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CouponError';
  }
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function indexCatalog(catalog: readonly Coupon[]): Map<string, Coupon> {
  const index = new Map<string, Coupon>();
  for (const coupon of catalog) {
    const normalized = normalizeCode(coupon.code);
    if (index.has(normalized)) {
      throw new CouponError(`duplicate coupon code in catalog: ${normalized}`);
    }
    index.set(normalized, coupon);
  }
  return index;
}

function couponAmountCents(coupon: Coupon, baseCents: number): number {
  const raw = coupon.kind === 'percentage' ? applyPercent(baseCents, coupon.percent) : coupon.amountCents;
  return Math.min(raw, baseCents);
}

function eligibleLines(cart: Cart, category: ProductCategory | undefined): readonly CartLine[] {
  return category === undefined ? cart.lines : cart.lines.filter((line) => line.product.category === category);
}

function reject(code: string, reason: CouponRejectionReason): CouponOutcome {
  return { applied: false, code, reason };
}

function windowRejection(coupon: Coupon, nowMs: number): 'NOT_YET_VALID' | 'EXPIRED' | undefined {
  if (coupon.validFromMs !== undefined && nowMs < coupon.validFromMs) {
    return 'NOT_YET_VALID';
  }
  if (coupon.validUntilMs !== undefined && nowMs > coupon.validUntilMs) {
    return 'EXPIRED';
  }
  return undefined;
}

export function redeemCoupon(
  cart: Cart,
  catalog: readonly Coupon[],
  code: string,
  nowMs: number,
): CouponOutcome {
  const normalized = normalizeCode(code);
  const coupon = indexCatalog(catalog).get(normalized);
  if (!coupon) {
    return reject(normalized, 'UNKNOWN_CODE');
  }

  const windowReason = windowRejection(coupon, nowMs);
  if (windowReason) {
    return reject(normalized, windowReason);
  }

  if (coupon.minSubtotalCents !== undefined && subtotalCents(cart) < coupon.minSubtotalCents) {
    return reject(normalized, 'BELOW_MIN_SUBTOTAL');
  }

  const eligible = eligibleLines(cart, coupon.category);
  if (eligible.length === 0) {
    return reject(normalized, 'NO_ELIGIBLE_ITEMS');
  }

  const base = sumCents(eligible.map(lineSubtotalCents));

  return {
    applied: true,
    code: normalized,
    amountCents: couponAmountCents(coupon, base),
    eligibleSkus: eligible.map((line) => line.product.sku),
    suppressedCodes: [],
  };
}
