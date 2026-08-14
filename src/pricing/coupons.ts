import type { Cart, Coupon, CouponOutcome, CouponRejectionReason } from '../domain/types.js';
import { lineSubtotalCents } from '../cart/cart.js';
import { applyPercent, sumCents } from '../utils/money.js';

export class CouponError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CouponError';
  }
}

export function normalizeCode(code: string): string {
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
  return coupon.kind === 'percentage' ? applyPercent(baseCents, coupon.percent) : coupon.amountCents;
}

function reject(code: string, reason: CouponRejectionReason): CouponOutcome {
  return { applied: false, code, reason };
}

export function redeemCoupon(
  cart: Cart,
  catalog: readonly Coupon[],
  code: string,
  _nowMs: number,
): CouponOutcome {
  const normalized = normalizeCode(code);
  const coupon = indexCatalog(catalog).get(normalized);
  if (!coupon) {
    return reject(normalized, 'UNKNOWN_CODE');
  }

  const eligible = cart.lines;
  const base = sumCents(eligible.map(lineSubtotalCents));

  return {
    applied: true,
    code: normalized,
    amountCents: couponAmountCents(coupon, base),
    eligibleSkus: eligible.map((line) => line.product.sku),
    suppressedCodes: [],
  };
}
