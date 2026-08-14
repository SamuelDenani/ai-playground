# Ledger — issue #13, branch task/13-coupon-engine, base main (344b5b9)

Plan accepted: docs/specs/issue-13.md, 7 steps, no conflicts found on scan.
Baseline before any change: 61/61 tests green, quality gate green.

Ruling: `NO_ELIGIBLE_ITEMS` means `eligible.length === 0`, not "eligible base is zero" — the alternative needs a zero-price-product branch with no fixture in the repo, and a coupon on a free product is exotic; cost if wrong is a cosmetic "applied, 0 off" instead of an explained rejection, fixable in one line.
Ruling: catalog-wide validation (step 6 runs `assertCoupon` on every entry, not just the redeemed one) — matches RFC #9 §6 ("lançamento é sobre o cupom em si"); cost if wrong is that one corrupt catalog entry blocks redemption of unrelated valid codes.
Ruling: step 7's "diff touches only 4 files" check is amended to include this ledger as a fifth expected file — bookkeeping, no behavioural effect.

Step 1: fix round 1/5 (2 addressed, 0 open — major: `normalizeCode` was exported against the spec's module-surface rule; minor: wrong arithmetic comment at tests/coupons.test.ts:24 that step 5 would have read; commits 95fd27b)
Ruling: bundled the minor into the same fix dispatch as the major — one line in the same file, and the wrong comment describes the exact cart step 5 builds its gross-subtotal fixture on; cost if wrong is nil, it changed no code.
Step 1: complete (commits e309e2c..95fd27b, review clean). Verified independently: 9/9 new tests, 70/70 suite, typecheck + lint clean. Branch coverage rose 98.43% -> 98.57%. Scope confirmed: only src/domain/types.ts, src/pricing/coupons.ts, tests/coupons.test.ts.
Step 2: complete (commit ee98244, review clean, zero findings, no fix round). Verified independently: 12/12 in tests/coupons.test.ts, 73/73 suite, typecheck + lint clean, branch coverage 98.64% with coupons.ts at 100%. Reviewer confirmed guard order receives steps 4/5 insertions without reordering, and that redeemCoupon lands at complexity 6 as budgeted; jscpd 0 clones despite the eligibleLines/discounts.ts:12-15 resemblance.
Step 3: complete (commit 1f5d7c5, review clean, zero findings, no fix round). Verified independently: 14/14 in tests/coupons.test.ts, 75/75 suite, typecheck + lint clean. Branch coverage unchanged at 98.64%, confirming Math.min added no decision point as the spec predicted.
