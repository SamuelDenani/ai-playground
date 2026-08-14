# Issue #13 — Task: coupon engine — redeemCoupon

RFC: #9 · Branch: `task/13-coupon-engine` · Base: `main` (344b5b9)

Base rationale: the RFC task table puts **T4** (this issue) on the parallel
front with T1 and T3 — it has no dependencies. It adds one new module and new
types; it does not read or modify anything T1/T2/T3 touch (`allocateCents`,
`taxCents`, `shippingCents`). So it branches from `main`, not from a sibling
task branch.

## Spec

Add a pure coupon engine: `redeemCoupon(cart, catalog, code, nowMs)` resolves a
customer-typed code against a caller-supplied catalog, validates the coupon
against the cart and the moment, computes the discount in integer cents, and
returns a discriminated `CouponOutcome` that either applied or explains why it
did not. Nothing in the pricing engine changes — composition is T5 (#14).

The load-bearing rule from RFC §4 is the **eligible base**: the eligible lines
are all cart lines when the coupon has no `category`, and only the lines of that
category when it does — *for both coupon kinds*. The eligible base is the
subtotal of those lines, the discount is clamped to that base, and
`eligibleSkus` is exactly those lines. This is deliberately stricter than the
existing `fixed` discount at `src/pricing/discounts.ts:24`, which clamps against
the whole cart subtotal. `minSubtotalCents`, by contrast, is measured against
the **gross cart subtotal** — it is a spend threshold, not an eligibility rule.

Failure is a hybrid, per RFC §6: a **rejection** is about *this cart* (the same
coupon in another cart or at another moment would apply) and comes back as
`applied: false` with a reason; a **throw** (`CouponError`) is about *the coupon
itself* (no cart would save it) and means the catalog is corrupt.

### Decisions this plan pins down (not spelled out in the issue)

1. **The whole catalog is validated, not just the matched coupon.** Duplicate
   detection is inherently catalog-wide, so the catalog is scanned anyway;
   validating each entry during that same scan costs nothing and makes the
   throw deterministic instead of dependent on what the customer typed. A
   corrupt catalog therefore throws even when the redeemed code is unknown.
2. **Rejection precedence is fixed**: `UNKNOWN_CODE` → `NOT_YET_VALID` →
   `EXPIRED` → `BELOW_MIN_SUBTOTAL` → `NO_ELIGIBLE_ITEMS` (most global to most
   cart-specific). Each rejection test must trigger **exactly one** condition so
   no test silently depends on this order.
3. **`NO_ELIGIBLE_ITEMS` is `eligible.length === 0`**, not "eligible base is
   zero". This covers both required cases (empty cart, category with no match)
   with one branch and avoids introducing a zero-price branch nobody tests.
4. **The clamp is applied once, uniformly** (`Math.min(raw, base)`), not inside
   each kind. For a percentage it is a no-op (`applyPercent` guards
   `percent <= 100`), which is exactly why the rule can be stated once.

### Acceptance criteria

Rejections (one test each, each isolating a single condition):

- [ ] `UNKNOWN_CODE` for a code absent from the catalog, with the **normalized**
      code echoed in `outcome.code`
- [ ] `NOT_YET_VALID` when `nowMs < validFromMs`
- [ ] `EXPIRED` when `nowMs > validUntilMs`
- [ ] `BELOW_MIN_SUBTOTAL` when the **gross** cart subtotal `< minSubtotalCents`
- [ ] `NO_ELIGIBLE_ITEMS` for a category coupon with no matching line, **and**
      for an empty cart

`CouponError` (one test each):

- [ ] `percent` of `0`, negative, and `> 100`
- [ ] `amountCents` fractional, `0`, and negative
- [ ] `validFromMs > validUntilMs`
- [ ] duplicate code in the catalog, including the `ABC` vs `abc` case

Happy path and edges:

- [ ] percentage, no category: 50% of a 29900 cart → `14950`, `eligibleSkus`
      lists every line
- [ ] percentage with category: `coffee` 4500 + `headphones` 29900, 50% on
      `food` → `2250`, `eligibleSkus` is exactly `['FOOD-COFFEE']`
- [ ] `percent: 100` is valid and equals the whole eligible base
- [ ] fixed with category, clamped to the eligible base: `novel` 3200 +
      `headphones` 29900, fixed 10000 on `book` → `3200`
- [ ] fixed with no category, clamped to the cart subtotal
- [ ] fixed below the base applies in full
- [ ] `validUntilMs` exactly equal to `nowMs` → applies (inclusive edge)
- [ ] `validFromMs` exactly equal to `nowMs` → applies (inclusive edge)
- [ ] a coupon with neither `validFromMs` nor `validUntilMs` never expires
- [ ] `minSubtotalCents` exactly equal to the subtotal → applies
- [ ] `' bemvindo10 '` typed matches a catalog entry stored as `bemvindo10`
- [ ] `suppressedCodes` is `[]` in every applied outcome

Gate:

- [ ] **every new branch covered** — branch coverage baseline is 98.43% over
      only 64 branches with 0.5pp tolerance, so one uncovered branch drops it to
      ~96.9% and **blocks the merge**. See the branch inventory below.
- [ ] percentage math reuses `applyPercent` from `src/utils/money.ts:31`;
      nothing re-implements it (duplication baseline 0%, tolerance 0.2pp)
- [ ] no function exceeds `complexity` 10, `max-lines-per-function` 60,
      `max-params` 5, `max-depth` 4 — `lint.warnings` baseline is 0 with
      tolerance 0, so one ESLint warning **blocks**
- [ ] `npm run quality` green

### Out of scope

Belongs to sibling tasks; touching any of it in this branch is a defect:

- `priceCart`, `priceCartWithCoupon`, `CouponPriceBreakdown` (#14)
- `applyDiscounts`, `discountAmountCents`, `AppliedDiscount` and its new
  `eligibleSkus` field (#11)
- `taxCents` and its signature (#11), `shippingCents` and the pre-discount
  subtotal fix (#12), `allocateCents` (#10)
- Stacking/exclusivity behaviour. `stacking` exists on the type and is stored,
  but nothing in this module reads it. `suppressedCodes` is **always** `[]`
  here; #14 fills it. The field ships now so #14 does not change the shape.
- Multiple coupons, per-customer eligibility, shipping coupons, persistence.
- Any change to `quality-baseline.json`.

## Design of `src/pricing/coupons.ts`

Decomposition is dictated by the shape rules. `redeemCoupon` as one function
would carry every guard plus the catalog validation and land well over
`complexity: 10`. The split below keeps the maximum at **6**, which equals the
`complexity.max` baseline, so that metric does not even warn.

| function | role | complexity | params |
| --- | --- | --- | --- |
| `CouponError` | mirrors `MoneyError` (`src/utils/money.ts:6-11`) | 1 | 1 |
| `normalizeCode(code)` | `code.trim().toUpperCase()` | 1 | 1 |
| `assertPercentCoupon(coupon)` | `percent` in `(0, 100]` | 3 | 1 |
| `assertFixedCoupon(coupon)` | `amountCents` integer and `> 0` | 3 | 1 |
| `assertWindow(coupon)` | `validFromMs <= validUntilMs` when both set | 4 | 1 |
| `assertCoupon(coupon)` | dispatches window + per-kind asserts | 2 | 1 |
| `indexCatalog(catalog)` | validate + normalize + reject duplicates → `Map` | 3 | 1 |
| `eligibleLines(cart, category)` | all lines, or the category's lines | 2 | 2 |
| `windowRejection(coupon, nowMs)` | `'NOT_YET_VALID' \| 'EXPIRED' \| undefined` | 5 | 2 |
| `couponAmountCents(coupon, baseCents)` | raw per kind, then one clamp | 2 | 2 |
| `reject(code, reason)` | builds the `applied: false` outcome | 1 | 2 |
| `redeemCoupon(cart, catalog, code, nowMs)` | **exported** orchestration | 6 | 4 |

Only `CouponError` and `redeemCoupon` are exported. Everything else is
module-private, so #14 cannot accidentally couple to it.

Sketch of the orchestration (do not paste verbatim — it is the shape, not the
code):

```
normalized = normalizeCode(code)
coupon = indexCatalog(catalog).get(normalized)
if (!coupon)                                          -> reject UNKNOWN_CODE
reason = windowRejection(coupon, nowMs); if (reason)  -> reject reason
if (minSubtotalCents !== undefined && subtotalCents(cart) < minSubtotalCents)
                                                      -> reject BELOW_MIN_SUBTOTAL
eligible = eligibleLines(cart, coupon.category)
if (eligible.length === 0)                            -> reject NO_ELIGIBLE_ITEMS
base = sumCents(eligible.map(lineSubtotalCents))
-> { applied: true, code: normalized,
     amountCents: couponAmountCents(coupon, base),
     eligibleSkus: eligible.map((line) => line.product.sku),
     suppressedCodes: [] }
```

Reuse, not re-implementation (duplication is at 0% with 0.2pp tolerance):

- percentage math → `applyPercent` (`src/utils/money.ts:31-36`), which already
  guards the range and rounds half-away-from-zero
- eligible base → `lineSubtotalCents` + `sumCents` (`src/cart/cart.ts:32-34`,
  `src/utils/money.ts:38-40`)
- gross subtotal → `subtotalCents` (`src/cart/cart.ts:36-38`)
- the clamp → `Math.min`, the same one-liner as
  `src/pricing/discounts.ts:24`

`eligibleLines` resembles `src/pricing/discounts.ts:12-15` but is 3 lines and
well under jscpd's `minLines: 5` / `minTokens: 50` (`.jscpd.json`), so it
registers no clone. Do not "share" it by exporting a helper from
`discounts.ts` — that file belongs to #11.

Repo conventions that will bite:

- imports carry explicit `.js` extensions; `verbatimModuleSyntax` means types
  must come in via `import type`
- `exactOptionalPropertyTypes: true` — never build a coupon literal with
  `validFromMs: undefined`; **omit** the key instead
- `noUncheckedIndexedAccess` — `Map.get` already returns `Coupon | undefined`,
  so the `if (!coupon)` guard is what narrows it; no non-null assertion
  (`@typescript-eslint/no-non-null-assertion` is an **error**)

## Branch inventory

Every decision point and the test that pins each side. This table is the
acceptance criterion for the coverage gate — if a cell is empty, the merge is
blocked.

| # | decision | true | false |
| --- | --- | --- | --- |
| 1 | `indexCatalog`: `index.has(normalized)` | duplicate-code tests (step 6) | every other test |
| 2 | `assertCoupon`: `kind === 'percentage'` | any percentage test | any fixed test |
| 3 | `assertPercentCoupon`: `percent <= 0` | `percent` 0 / negative | `percent` 150 case reaching the next check |
| 4 | `assertPercentCoupon`: `percent > 100` | `percent` 150 | `percent` 50 / 100 tests |
| 5 | `assertFixedCoupon`: `!Number.isInteger` | `amountCents` 10.5 | `amountCents` 0 / -500 reaching the next check |
| 6 | `assertFixedCoupon`: `amountCents <= 0` | `amountCents` 0 / -500 | every valid fixed test |
| 7 | `assertWindow`: `validFromMs !== undefined` | `NOT_YET_VALID` coupon, both-dates coupon | dateless coupons |
| 8 | `assertWindow`: `validUntilMs !== undefined` | `EXPIRED` coupon, both-dates coupon | **`NOT_YET_VALID` coupon (only `validFromMs`)** |
| 9 | `assertWindow`: `from > until` | inverted-window test | **both-dates coupon (step 4)** |
| 10 | `windowRejection`: `validFromMs !== undefined` | `NOT_YET_VALID`, `validFromMs === nowMs` | dateless coupons |
| 11 | `windowRejection`: `nowMs < validFromMs` | `NOT_YET_VALID` | `validFromMs === nowMs` edge |
| 12 | `windowRejection`: `validUntilMs !== undefined` | `EXPIRED`, `validUntilMs === nowMs` | dateless coupons |
| 13 | `windowRejection`: `nowMs > validUntilMs` | `EXPIRED` | `validUntilMs === nowMs` edge |
| 14 | `redeemCoupon`: `!coupon` | `UNKNOWN_CODE` | every applied test |
| 15 | `redeemCoupon`: `minSubtotalCents !== undefined` | `BELOW_MIN_SUBTOTAL`, exact-minimum test | every other test |
| 16 | `redeemCoupon`: `subtotal < minSubtotalCents` | `BELOW_MIN_SUBTOTAL` | exact-minimum test |
| 17 | `redeemCoupon`: `eligible.length === 0` | category-no-match, empty cart | every applied test |
| 18 | `eligibleLines`: `category === undefined` | no-category tests | category tests |
| 19 | `couponAmountCents`: `kind === 'percentage'` | percentage tests | fixed tests |

Three traps worth naming, because they are the cells a coder is most likely to
leave empty:

- **Row 8 false** needs a coupon with `validFromMs` and **no** `validUntilMs`.
  Build the `NOT_YET_VALID` fixture that way.
- **Row 9 false** needs a coupon with **both** dates, correctly ordered, that
  actually gets redeemed. Step 4 adds exactly that fixture.
- **Rows 15/16** need `minSubtotalCents` set *and satisfied* — hence the
  "exact minimum" test, which is not in the issue's checklist but is required
  by the coverage criterion that is.

## Test file conventions

`tests/coupons.test.ts`, mirroring `tests/discounts.test.ts`: one `describe`
per concern, concrete hard-coded values, an inline comment showing the
arithmetic, no snapshots. Products come from `tests/fixtures.ts` (`coffee` 4500
food / `FOOD-COFFEE`, `novel` 3200 book / `BOOK-NOVEL`, `headphones` 29900
electronics / `ELEC-HEADPHONES`). Carts are built with `createCart` / `addLine`.

Time constants at the top of the file, integers, no `Date`:

```
const NOW = 1_700_000_000_000;
const DAY = 86_400_000;
```

Use `it.each` tables for the `CouponError` conditions (`describe callback` in
`tests/discounts.test.ts:81-88` is the precedent) to keep the file compact. A
test file over 150 code lines produces a gate **warning** ("new code over the
soft limit"; the blocking limit is 300) — not a blocker, but aim to stay under
150 so the report stays clean.

Throw assertions follow `tests/money.test.ts:18-29`: assert the class
(`toThrow(CouponError)`) at least once per condition family and a message regex
for the specific one.

## Implementation plan

Each step is test-first, and each step ships the tests for every branch it
introduces — so the repo is green *and* fully covered at every step boundary,
not only at the end.

Run at the end of every step, in addition to the step's own command:

```bash
npm run typecheck && npm run lint && npm test
```

### Step 1: types, code resolution, and the percentage happy path

- **Test first**: create `tests/coupons.test.ts` importing `CouponError` and
  `redeemCoupon` from `../src/pricing/coupons.js` and the `Coupon` type from
  `../src/domain/types.js`. Tests:
  1. 50% coupon, no category, on a cart of `headphones` ×1 (29900) → `applied`
     true, `amountCents` 14950, `code` `'HALF'`, `eligibleSkus`
     `['ELEC-HEADPHONES']`, `suppressedCodes` `[]`
  2. same cart plus `coffee` ×1 (34400) → `eligibleSkus` lists **both** SKUs in
     cart order
  3. `percent: 100` on the 29900 cart → `amountCents` 29900
  4. a **fixed** coupon of 2000, no category, on the 34400 cart →
     `amountCents` 2000. This is here, and not in step 3, because
     `couponAmountCents` has to handle the whole `Coupon` union to typecheck at
     all — so its fixed arm exists from step 1 and needs its cover from step 1.
     Step 3 owns the clamping cases, which add no branch.
  5. `' bemvindo10 '` typed against a catalog entry whose `code` is
     `'bemvindo10'` → applies, and `outcome.code` is `'BEMVINDO10'`
  6. `'  nope '` against a non-empty catalog → `applied` false, `reason`
     `'UNKNOWN_CODE'`, `code` `'NOPE'`
  7. catalog with `'ABC'` and `'abc'` → `expect(() => redeemCoupon(...)).toThrow(CouponError)`
     with a message matching `/duplicate/`, asserted for **both** a redeemed
     code that exists and one that does not (proves validation is catalog-wide)
  8. catalog with the same code twice, identical casing → same throw
  - **Expected failure**: `Cannot find module '../src/pricing/coupons.js'` —
    vitest fails to resolve the import, and `npm run typecheck` reports the
    missing module plus the missing `Coupon` export.
- **Then**: add `Coupon`, `CouponBase` (non-exported), `CouponRejectionReason`
  and `CouponOutcome` to `src/domain/types.ts` exactly as written in the issue,
  appended after `PriceBreakdown` — `Discount`, `AppliedDiscount` and
  `PriceBreakdown` are **not** edited. Then create `src/pricing/coupons.ts`
  with `CouponError`, `normalizeCode`, `indexCatalog` (Map build + duplicate
  throw, **no** shape validation yet), `redeemCoupon` reading `cart.lines`
  directly (do **not** create `eligibleLines` yet — a `category` parameter it
  does not read would trip `noUnusedParameters`; the helper and its ternary
  arrive in step 2 together with their tests),
  `couponAmountCents` with **both** arms but **no clamp yet**
  (`kind === 'percentage' ? applyPercent(base, percent) : amountCents`),
  `reject`, and `redeemCoupon` with only the `UNKNOWN_CODE` guard.

  The rule behind those deferrals: never write a branch in a step that does not
  also test it, or the step boundary is not fully covered. `eligibleLines` can
  defer because a function with no ternary still typechecks; `couponAmountCents`
  cannot, because narrowing the union is what makes `.percent` / `.amountCents`
  legal — hence the fixed test in step 1.
- **Files**: `src/domain/types.ts`, `src/pricing/coupons.ts`,
  `tests/coupons.test.ts`
- **Verify**: `npx vitest run tests/coupons.test.ts`

Note: `src/domain/types.ts` is excluded from coverage
(`vitest.config.ts`), so the new types cost nothing on the coverage metrics.

### Step 2: category eligibility and `NO_ELIGIBLE_ITEMS`

- **Test first**:
  1. 50% coupon with `category: 'food'` on `coffee` 4500 + `headphones` 29900
     → `amountCents` 2250 (`50% of 4500`), `eligibleSkus` exactly
     `['FOOD-COFFEE']`
  2. coupon with `category: 'book'` on that same cart → `applied` false,
     `reason` `'NO_ELIGIBLE_ITEMS'`
  3. any coupon on `createCart()` (empty) → `NO_ELIGIBLE_ITEMS`
  - **Expected failure**: (1) returns 17200 (50% of the whole cart) because the
    category filter is not wired; (2) and (3) return `applied: true` with 0.
- **Then**: extract `eligibleLines(cart, category)` with the
  `category === undefined ? cart.lines : cart.lines.filter(...)` ternary, call
  it from `redeemCoupon`, and add the `eligible.length === 0` guard immediately
  before computing the base.
- **Files**: `src/pricing/coupons.ts`, `tests/coupons.test.ts`
- **Verify**: `npx vitest run tests/coupons.test.ts`

### Step 3: clamping the fixed amount to the eligible base

This step introduces **no new branch** — `Math.min` is not a decision point —
so it is purely two behavioural assertions plus a one-line change.

- **Test first**:
  1. fixed 10000 with `category: 'book'` on `novel` 3200 + `headphones` 29900
     → `amountCents` **3200**, `eligibleSkus` `['BOOK-NOVEL']`. This is the case
     that deliberately differs from `src/pricing/discounts.ts:24`, which would
     clamp against the 33100 cart subtotal and yield 10000.
  2. fixed 10000, no category, on a `novel`-only cart (3200) → `amountCents`
     3200
  - **Expected failure**: both return `10000` — the raw amount, unclamped.
- **Then**: wrap the result of `couponAmountCents` in a single
  `Math.min(raw, baseCents)`, applied to both kinds so the RFC's clamp rule is
  stated once. For a percentage it is a no-op, since `applyPercent` already
  guards `percent <= 100`.
- **Files**: `src/pricing/coupons.ts`, `tests/coupons.test.ts`
- **Verify**: `npx vitest run tests/coupons.test.ts`

### Step 4: the validity window

- **Test first**, all against a 29900 cart with a 10% coupon so the amount is a
  constant 2990:
  1. `validFromMs: NOW + DAY` (no `validUntilMs`) → `NOT_YET_VALID`
  2. `validUntilMs: NOW - DAY` (no `validFromMs`) → `EXPIRED`
  3. `validFromMs: NOW` exactly → applies, `amountCents` 2990
  4. `validUntilMs: NOW` exactly → applies
  5. `validFromMs: NOW - DAY, validUntilMs: NOW + DAY` → applies **(this is the
     fixture that covers branch-inventory row 9 false; it must exist)**
  6. a coupon with neither field → applies (already true from step 1, restate
     it explicitly under the window `describe` so the intent is pinned)
  - **Expected failure**: (1) and (2) return `applied: true` because no window
    check exists yet.
- **Then**: add `windowRejection` and call it in `redeemCoupon` right after the
  `UNKNOWN_CODE` guard. Both comparisons are inclusive:
  reject only when `nowMs < validFromMs` / `nowMs > validUntilMs`.
- **Files**: `src/pricing/coupons.ts`, `tests/coupons.test.ts`
- **Verify**: `npx vitest run tests/coupons.test.ts`

### Step 5: the minimum subtotal threshold

- **Test first**:
  1. fixed 1000 with `minSubtotalCents: 50000` on a `novel`-only cart (3200) →
     `BELOW_MIN_SUBTOTAL`
  2. fixed 500 with `minSubtotalCents: 3200` on that same cart → applies,
     `amountCents` 500 (covers rows 15/16's satisfied side)
  3. a **category** coupon whose `minSubtotalCents` is met by the gross
     subtotal but exceeds the eligible base — e.g. `category: 'food'`,
     `minSubtotalCents: 30000` on `coffee` 4500 + `headphones` 29900 (gross
     34400, eligible base 4500) → applies with 2250. This is the "gross, not
     eligible" rule from RFC §4; without it the distinction is untested.
  - **Expected failure**: (1) returns `applied: true` with 1000.
- **Then**: add the `minSubtotalCents` guard to `redeemCoupon` between the
  window check and the eligibility check, comparing against `subtotalCents(cart)`.
- **Files**: `src/pricing/coupons.ts`, `tests/coupons.test.ts`
- **Verify**: `npx vitest run tests/coupons.test.ts`

### Step 6: catalog validation — the remaining `CouponError` conditions

- **Test first**, one `it.each` table per family, each row redeeming the bad
  coupon's own code and asserting `toThrow(CouponError)` plus a message regex:
  1. percentage: `percent` `0`, `-10`, `101`, `150` → `/percent/`
  2. fixed: `amountCents` `10.5`, `0`, `-500` → `/amountCents/`
  3. window: `validFromMs: NOW + DAY, validUntilMs: NOW - DAY` → `/validFrom/`
  - **Expected failure**: no throw — a `percent: 150` coupon currently reaches
    `applyPercent` and throws `MoneyError`, not `CouponError` (assert the class,
    so this test genuinely fails rather than accidentally passing); the
    `amountCents` and window cases return `applied: true`.
- **Then**: add `assertPercentCoupon`, `assertFixedCoupon`, `assertWindow` and
  the `assertCoupon` dispatcher, and call `assertCoupon(coupon)` inside the
  `indexCatalog` loop **before** the duplicate check, so every catalog entry is
  validated regardless of which code is redeemed.
- **Files**: `src/pricing/coupons.ts`, `tests/coupons.test.ts`
- **Verify**: `npx vitest run tests/coupons.test.ts`

### Step 7: gate verification

- **Test first**: nothing new. This step adds no behaviour; if it turns up an
  uncovered branch, the fix is a new test in the owning step's `describe`, not
  a change to `quality-baseline.json` or a coverage-ignore comment (both are
  gated — `CLAUDE.md`, "Do not do these").
- **Then**: walk the branch inventory against the coverage report and confirm
  `src/pricing/coupons.ts` reports **100% branches**. Confirm zero ESLint
  warnings, and that `git diff --stat main...HEAD` touches only
  `src/domain/types.ts`, `src/pricing/coupons.ts`, `tests/coupons.test.ts` and
  `docs/specs/issue-13.md`.
- **Files**: none, unless a gap is found.
- **Verify**:
  ```bash
  npx vitest run --coverage        # src/pricing/coupons.ts row must read 100 % Branch
  npm run lint                     # must print no warnings
  npm run quality                  # verdict: pass
  ```

## Gate budget

| metric | baseline | tolerance | effect of this change |
| --- | --- | --- | --- |
| `coverage.branches` | 98.43% | 0.5pp | must stay ≥ 97.93% — every new branch is covered by design, so it should rise |
| `lint.warnings` | 0 | 0 (**block**) | max complexity 6 ≤ 10, longest function ~15 lines ≤ 60, max 4 params, depth ≤ 2 |
| `duplication.percentage` | 0% | 0.2pp | `applyPercent` reused; `eligibleLines` is 3 lines, under jscpd's 5-line / 50-token floor |
| `complexity.max` | 6 | 0 (warn) | `redeemCoupon` lands at exactly 6 — do not add a sixth guard to it without extracting |
| `complexity.average` | 1.27 | 0.3 (warn) | ~11 mostly-trivial functions plus the test callbacks keep the mean well inside |
| `size.oversizedFiles` | 0 | 0 (warn) | counts files over **300** code lines; `coupons.ts` ≈ 90, the test file should stay under 150 to avoid the separate soft-limit warning |
| `integrity.*` | 0 | 0 (**block**) | no `.only`, no `.skip`, no `as any`, no `eslint-disable`, no `v8 ignore`, no empty catch |
