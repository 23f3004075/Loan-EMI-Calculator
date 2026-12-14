# Loan EMI Calculator

A reusable React **Loan EMI Calculator** component built with Modern JavaScript (ES6+ / JSX) and Vite, structured with a framework-agnostic financial domain layer and unit-tested accounting invariants.

***Live Project Link:***       [Link](https://loan-emi-calculator-chi-eight.vercel.app/)

- **Setup & Run Guide:** [HOW_TO_RUN.md](./HOW_TO_RUN.md)
- **Full Architecture & Technical Walkthrough:** [PROJECT_EXPLANATION.md](./PROJECT_EXPLANATION.md)

## Quick Start

```bash
npm install
npm run dev      # Start local dev server
npm test         # Run Vitest unit & invariant tests
npm run build    # Create production bundle in dist/
```

---

## Key Engineering Highlights

### 1. Framework-Agnostic Domain Layer (`src/domain/`)
- **`src/domain/emi.js`**: Pure reducing-balance EMI calculation, paise rounding (`roundToPaise`), and reconciled amortization schedule.
- **`src/domain/validation.js`**: Strict decimal parsing (`parseStrictNumber`), limit integrity validation (`mergeAndValidateLimits`), and field-level validation (`validateLoanInputs`).
- **`src/domain/format.js`**: Locale-aware currency formatting (`formatCurrency`), kept separate from financial calculations.

All domain modules have zero React dependencies and enforce preconditions independently (`RangeError` on invalid inputs or broken limits).

### 2. Single Source of Truth & Financial Assumptions
Using the reducing-balance EMI formula:

$$\text{EMI} = \frac{P \cdot r \cdot (1 + r)^n}{(1 + r)^n - 1}$$

- **0% Interest Edge Case:** Short-circuits to $P / n$ when `annualRate === 0`.
- **Single Source of Truth:** Summary `totalPayable` and `totalInterest` are derived directly from the reconciled amortization schedule so summary cards and schedule sums agree to the exact paisa (`closingBalance === 0`).
- **Assumptions:** Monthly compounding, nominal annual rate divided by 12, constant regular EMI with final-installment reconciliation, and no processing fees/taxes/prepayments.

### 3. Strict Parsing & Validation Rules
`parseStrictNumber` accepts valid decimal strings (`/^[+-]?(\d+(\.\d+)?|\.\d+)$/`) and rejects `""`, `" "`, `"100."`, `"100.50.20"`, `"100abc"`, `"1e5"`, `"0x10"`, `NaN`, `Infinity`, and non-strings.

Default validation bounds (numeric units of the configured `currency`, defaulting to `INR`):
- **Loan Amount:** `1,000` – `100,000,000` (`₹1,000` – `₹10 Cr`)
- **Annual Interest Rate:** `0%` – `50%` p.a.
- **Loan Tenure:** `1` – `360` months (`Mo` / `Yr` toggle; year inputs must convert to whole months)

---

## Component API (`<EmiCalculator />`)

| Prop | Default | Description |
| --- | --- | --- |
| `defaultAmount` | `'500000'` | Initial loan amount |
| `defaultRate` | `'10.5'` | Initial annual interest rate (%) |
| `defaultTenure` | `'24'` | Initial loan tenure |
| `defaultTenureUnit` | `'months'` | Initial unit (`'months'` or `'years'`) |
| `limits` | `DEFAULT_LIMITS` | Partial or full overrides for `amount`, `annualRate`, `tenureMonths` |
| `locale` | `'en-IN'` | `Intl.NumberFormat` locale |
| `currency` | `'INR'` | `Intl.NumberFormat` currency code |
| `onCalculationChange` | `undefined` | Callback receiving `{ isValid, inputs, errors, result }` |
