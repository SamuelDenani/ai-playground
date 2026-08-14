export type ProductCategory = 'food' | 'book' | 'electronics' | 'clothing' | 'service';

export type CustomerTier = 'standard' | 'silver' | 'gold';

export type Region = 'BR' | 'US' | 'EU';

export interface Product {
  readonly sku: string;
  readonly name: string;
  readonly unitPriceCents: number;
  readonly category: ProductCategory;
}

export interface CartLine {
  readonly product: Product;
  readonly quantity: number;
}

export interface Cart {
  readonly lines: readonly CartLine[];
  readonly customerTier: CustomerTier;
  readonly region: Region;
}

export type Discount =
  | { readonly kind: 'percentage'; readonly code: string; readonly percent: number; readonly category?: ProductCategory }
  | { readonly kind: 'fixed'; readonly code: string; readonly amountCents: number; readonly minSubtotalCents?: number }
  | { readonly kind: 'buyOneGetOne'; readonly code: string; readonly sku: string }
  | { readonly kind: 'tierBonus'; readonly code: string };

export interface AppliedDiscount {
  readonly code: string;
  readonly amountCents: number;
}

export interface PriceBreakdown {
  readonly subtotalCents: number;
  readonly discounts: readonly AppliedDiscount[];
  readonly discountTotalCents: number;
  readonly taxableBaseCents: number;
  readonly taxCents: number;
  readonly shippingCents: number;
  readonly totalCents: number;
}

interface CouponBase {
  readonly code: string;
  readonly stacking: 'stacks' | 'exclusive';
  readonly validFromMs?: number;
  readonly validUntilMs?: number;
  readonly minSubtotalCents?: number;
  readonly category?: ProductCategory;
}

export type Coupon =
  | (CouponBase & { readonly kind: 'percentage'; readonly percent: number })
  | (CouponBase & { readonly kind: 'fixed'; readonly amountCents: number });

export type CouponRejectionReason =
  | 'UNKNOWN_CODE'
  | 'NOT_YET_VALID'
  | 'EXPIRED'
  | 'BELOW_MIN_SUBTOTAL'
  | 'NO_ELIGIBLE_ITEMS';

export type CouponOutcome =
  | {
      readonly applied: true;
      readonly code: string;
      readonly amountCents: number;
      readonly eligibleSkus: readonly string[];
      readonly suppressedCodes: readonly string[];
    }
  | { readonly applied: false; readonly code: string; readonly reason: CouponRejectionReason };
