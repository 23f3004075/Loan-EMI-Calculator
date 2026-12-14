# Loan EMI Calculator — Complete Project Explanation

This document explains the architecture, financial formulas, validation design, React state model, testing strategy, and engineering trade-offs of the **Loan EMI Calculator** project.

---

## 1. Project Overview

The goal of this project is to provide a reusable, well-tested **Loan EMI Calculator** web component built with **React 19 + Modern JavaScript (ES6+ / JSX) + Vite**.

Because the task evaluates backend-style engineering judgment as well as UI execution, the codebase is structured around three principles:
1. **Separation of Concerns:** Financial math, formatting, and validation live in pure JavaScript modules (`src/domain/`) with **zero React dependencies**.
2. **Single Source of Truth:** Summary outputs (`totalPayable`, `totalInterest`) and the month-by-month amortization schedule are computed from the exact same reconciled installment sequence so numbers never contradict each other.
3. **Defensive Boundaries:** Input parsing is separated from business validation, domain functions enforce their own preconditions (`RangeError`), and invalid UI inputs immediately suppress calculated figures.

---

## 2. Folder & File Breakdown

```text
Credit_Samadhan/
├── HOW_TO_RUN.md                        # Step-by-step setup, test, build & sharing guide
├── PROJECT_EXPLANATION.md               # This complete technical walkthrough
├── README.md                            # Concise reviewer summary & component API
├── index.html                           # Vite HTML entry point
├── package.json                         # Dependencies (react, react-dom, vite, vitest)
├── vite.config.js                       # Vite + Vitest configuration
└── src/
    ├── main.jsx                         # React root mount
    ├── index.css                        # Global base styles & layout shell
    ├── App.jsx                          # Host page rendering <EmiCalculator />
    ├── components/
    │   ├── EmiCalculator.jsx            # Reusable calculator component
    │   └── EmiCalculator.css            # Scoped, responsive component styling
    └── domain/                          # Framework-agnostic business layer
        ├── emi.js                       # EMI formula, rounding & amortization reconciliation
        ├── validation.js                # Strict parser, limits validator & field rules
        ├── format.js                    # Intl.NumberFormat currency formatting
        └── __tests__/
            ├── emi.test.js              # Math, edge cases & accounting invariant tests
            └── validation.test.js       # Parsing, coercion traps & bounds tests
```

---

## 3. Financial Mathematics & Single Source of Truth (`src/domain/emi.js`)

### 3.1 Reducing-Balance EMI Formula
For a loan with principal $P$, nominal annual interest rate $R\%$, and tenure $n$ months:

$$r = \frac{R}{12 \times 100}$$

$$\text{EMI} = \frac{P \cdot r \cdot (1 + r)^n}{(1 + r)^n - 1}$$

For **0% interest loans ($R = 0$)**, the formula short-circuits to:

$$\text{EMI} = \frac{P}{n}$$

This avoids `0 / 0 = NaN` division-by-zero errors.

### 3.2 Lender & Accounting Assumptions
1. Interest is compounded **monthly** on the reducing outstanding principal.
2. The monthly interest rate is the **nominal annual rate divided by 12** (`annualRate / 1200`).
3. Regular monthly installments remain constant (`monthlyEmi`), except for the **final installment**, which reconciles residual paise rounding drift.
4. No processing fees, GST, insurance premiums, penalties, or prepayments are included.

### 3.3 Floating-Point Rounding (`roundToPaise`)
JavaScript uses IEEE 754 binary floating-point numbers (where `0.1 + 0.2 !== 0.3`).
- `roundToPaise(value)` rounds at financial boundaries to 2 decimal places (`0.01`), applies a tiny sign-aware epsilon (`1e-9`) after scaling by `100` to mitigate binary midpoint drift, and converts `-0` to `0` so `-₹0.00` never appears.
- In a production core-banking ledger, this would be replaced with integer-paise arithmetic or a decimal library such as `decimal.js`.

### 3.4 Why Summary & Schedule Share One Source of Truth
In naive calculators, `totalPayable = roundedEmi * tenure` can differ by `1–5 paise` (or more on `0%` loans like `₹1,000 / 3`) from the sum of monthly amortization installments once monthly interest is rounded and the final month is reconciled.

To prevent conflicting numbers:
1. `buildReconciledSchedule()` computes `regularEmi = roundToPaise(rawEmi)` and generates months `1..n`.
2. In months `1..(n - 1)`, `interestPaid = roundToPaise(openingBalance * monthlyRate)` and `principalPaid = roundToPaise(emi - interestPaid)` (clamped if rounding would overpay principal early).
3. In month `n`, `principalPaid = openingBalance`, `emi = roundToPaise(principalPaid + interestPaid)`, and `closingBalance = 0`.
4. `calculateEmi()` derives `totalPayable` and `totalInterest` directly by summing the reconciled schedule, returning:
   - `monthlyEmi` (regular monthly installment)
   - `finalInstallment` (final month's exact closing payment)
   - `totalInterest`
   - `totalPayable`
   - `principalSharePct` & `interestSharePct` (guaranteed to sum to `100%`)

This guarantees:
- `sum(schedule.emi) === totalPayable`
- `sum(schedule.interestPaid) === totalInterest`
- `sum(schedule.principalPaid) === principal`
- `principal + totalInterest === totalPayable`
- `schedule.at(-1).closingBalance === 0`

### 3.5 Domain Preconditions
`calculateRawEmi`, `calculateEmi`, and `generateAmortizationSchedule` never assume the caller is React. Calling them directly with `principal <= 0`, `annualRate < 0`, non-integer/non-positive `tenureMonths`, or `NaN`/`Infinity` throws a `RangeError`.

---

## 4. Parsing vs. Validation (`src/domain/validation.js`)

### 4.1 Strict Numeric Parsing (`parseStrictNumber`)
Standard JavaScript coercion creates silent bugs:
- `Number("") === 0` and `Number("   ") === 0`
- `parseFloat("100abc") === 100`
- `Number("1e5") === 100000`

`parseStrictNumber` applies `/^[+-]?(\d+(\.\d+)?|\.\d+)$/` to trimmed strings:
- **Accepts:** `"100000"`, `"100000.50"`, `".5"`, `"0"`, `"-1000"` (parsed so negative values receive clear business errors like *"Loan amount must be greater than zero"*), and finite JS numbers.
- **Rejects:** `""`, `"   "`, `"100."` (trailing dot), `"100.50.20"`, `"100abc"`, `"1e5"`, `"0x10"`, `"Infinity"`, `"NaN"`, `NaN`, `Infinity`, `null`, `undefined`, and objects.

### 4.2 Configurable Limits & Configuration Safety (`mergeAndValidateLimits`)
Default limits (`DEFAULT_LIMITS`):
- **Loan Amount:** `1,000` to `100,000,000` (numeric units of the selected currency; default `INR`)
- **Interest Rate:** `0%` to `50%` p.a.
- **Tenure:** `1` to `360` months (`1` to `30` years)

`mergeAndValidateLimits` merges partial `limits` overrides from a host app and validates the merged bounds (`min > 0` for amount, `min >= 0` for rate, integer `min >= 1` for tenure, and `max >= min` for all fields), throwing a `RangeError` on broken configurations.

### 4.3 Tenure Unit Normalization
- In **`months`** mode, tenure must be a positive whole integer.
- In **`years`** mode, decimal years are accepted only when they convert cleanly to whole months (e.g., `1.5` years → `18` months, `1.25` years → `15` months; `1.3` years is rejected with an inline error).

---

## 5. Presentation Formatting (`src/domain/format.js`)

`formatCurrency` uses `Intl.NumberFormat` (defaulting to `locale = 'en-IN'`, `currency = 'INR'`) and renders `'—'` for non-finite numbers. Keeping formatting out of `emi.js` keeps financial calculation purely numeric and portable.

---

## 6. React Component Design (`src/components/EmiCalculator.jsx`)

### 6.1 Single Source of Truth & Derived State
- Raw user inputs (`amount`, `annualRate`, `tenure`) are stored as **strings** so invalid partial typing (such as `"100abc"` or clearing a field) stays visible for correction and is never overwritten by slider clamping or auto-formatting.
- Validation (`validation`), calculation (`result`), and schedule rows (`schedule`) are **derived via `useMemo`**, eliminating stale-state bugs.
- Range sliders read clamped values derived from the same input state and write back to that same state.

### 6.2 `Mo / Yr` Unit Toggle Behavior
- Switching from `Mo` to `Yr` on multiples of 3 months (`6`, `12`, `15`, `18`, `24`, etc.) converts **losslessly** (`0.5`, `1`, `1.25`, `1.5`, `2`).
- If the user has a non-quarter month value (e.g., `14` months) and clicks `Yr`, the component snaps to the nearest whole year (`1` year) and displays an explicit inline status notice (`"Adjusted from 14 months to 1 year (12 months) for whole-year input."`) instead of mutating silently.

### 6.3 `onCalculationChange` Callback Contract
`EmiCalculator` stores `onCalculationChange` in a `useRef` so host components passing inline arrow functions cannot trigger `useEffect` render loops. It emits:
- **Valid:** `{ isValid: true, inputs: { principal, annualRate, tenureMonths }, errors, result }`
- **Invalid:** `{ isValid: false, inputs: null, errors, result: null }`

### 6.4 Accessibility & UX Safeguards
- Explicit `<label htmlFor>` bindings, `aria-invalid`, `aria-describedby` linked to `role="alert"` inline error messages, and `aria-live="polite"` on the output panel.
- Invalid states immediately replace the numeric output card with an explicit prompt so `NaN` or stale EMI numbers never appear.
- The **Repayment Schedule** is collapsed by default to keep the main UI compact and renders inside a horizontally/vertically scrollable table container.

---

## 7. Testing Strategy (`src/domain/__tests__/`)

- **`emi.test.js`:** Tests `roundToPaise`, standard loans, `0%` interest loans, `1`-month loans, max boundary loans (`₹10 Cr`, `50%`, `360` months), small-principal + high-interest `360`-month loans, `RangeError` preconditions, `formatCurrency`, and **cross-checked accounting invariants** across 5 loan profiles.
- **`validation.test.js`:** Tests `parseStrictNumber` coercion traps, `mergeAndValidateLimits` error throwing, field-level error reporting, whole-month tenure rules, non-string inputs, and custom bounds.

---

## 8. Intentional Scope Trade-offs (~120-Minute Assignment)
- **Plain CSS over external UI libraries:** Keeps bundle size small (`dist/` ~73 kB gzipped JS) and avoids setup friction on CodeSandbox.
- **Standard JS `Number` + paise rounding over `decimal.js`:** Appropriate for consumer EMI calculators; production lending ledgers should use integer-paise or decimal arithmetic.
- **No backend API or FX conversion:** Outside assignment scope; `limits.amount` applies numerically to the configured display currency.
