# Ledger — issue #13, branch task/13-coupon-engine, base main (344b5b9)

Plan accepted: docs/specs/issue-13.md, 7 steps, no conflicts found on scan.
Baseline before any change: 61/61 tests green, quality gate green.

Ruling: `NO_ELIGIBLE_ITEMS` means `eligible.length === 0`, not "eligible base is zero" — the alternative needs a zero-price-product branch with no fixture in the repo, and a coupon on a free product is exotic; cost if wrong is a cosmetic "applied, 0 off" instead of an explained rejection, fixable in one line.
Ruling: catalog-wide validation (step 6 runs `assertCoupon` on every entry, not just the redeemed one) — matches RFC #9 §6 ("lançamento é sobre o cupom em si"); cost if wrong is that one corrupt catalog entry blocks redemption of unrelated valid codes.
Ruling: step 7's "diff touches only 4 files" check is amended to include this ledger as a fifth expected file — bookkeeping, no behavioural effect.
