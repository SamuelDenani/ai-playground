import type { Cart, ProductCategory, Region } from '../domain/types.js';
import { lineSubtotalCents } from '../cart/cart.js';
import { applyPercent } from '../utils/money.js';

/** Basis points (1/100 of a percent) keeps the rates exact under integer math. */
const STANDARD_RATE_BPS: Record<Region, number> = {
  BR: 1700,
  US: 700,
  EU: 2100,
};

const REDUCED_CATEGORIES: ReadonlySet<ProductCategory> = new Set(['food', 'book']);

const REDUCED_RATE_BPS: Record<Region, number> = {
  BR: 700,
  US: 0,
  EU: 600,
};

export function rateBpsFor(region: Region, category: ProductCategory): number {
  return REDUCED_CATEGORIES.has(category) ? REDUCED_RATE_BPS[region] : STANDARD_RATE_BPS[region];
}

/**
 * Tax is computed per line so reduced-rate categories keep their rate, with the
 * order-level discount spread proportionally across lines.
 */
export function taxCents(cart: Cart, discountTotalCents: number): number {
  const subtotal = cart.lines.reduce((total, line) => total + lineSubtotalCents(line), 0);
  if (subtotal <= 0) {
    return 0;
  }

  let tax = 0;
  for (const line of cart.lines) {
    const lineTotal = lineSubtotalCents(line);
    const share = Math.round((discountTotalCents * lineTotal) / subtotal);
    const taxable = Math.max(lineTotal - share, 0);
    tax += applyPercent(taxable, rateBpsFor(cart.region, line.product.category) / 100);
  }

  return tax;
}
