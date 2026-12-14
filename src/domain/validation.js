/**
 * Strict, framework-agnostic input parsing and validation for Loan EMI inputs.
 * Separates syntactic numeric parsing from domain business rules and validates
 * configurable bounds so invalid host configurations fail loudly.
 */

export const TENURE_UNITS = Object.freeze({
  MONTHS: 'months',
  YEARS: 'years',
});

export const DEFAULT_LIMITS = Object.freeze({
  amount: Object.freeze({ min: 1000, max: 100_000_000 }), // ₹1,000 to ₹10 Crore
  annualRate: Object.freeze({ min: 0, max: 50 }), // 0% to 50% p.a.
  tenureMonths: Object.freeze({ min: 1, max: 360 }), // 1 to 360 months (30 years)
});

// Accepts standard decimal integers/fractions (e.g., "100000", "10.5", ".5", "-100").
// Rejects trailing dots ("100."), multiple dots ("10.5.2"), scientific notation ("1e5"), and suffixes ("10abc").
const STRICT_DECIMAL_PATTERN = /^[+-]?(\d+(\.\d+)?|\.\d+)$/;

/**
 * Merges partial custom limits with defaults and validates their integrity.
 * Throws a RangeError if a host supplies inverted or non-sensical bounds.
 *
 * @param {Partial<typeof DEFAULT_LIMITS>} [customLimits]
 * @returns {typeof DEFAULT_LIMITS}
 */
export function mergeAndValidateLimits(customLimits = DEFAULT_LIMITS) {
  const limits = {
    amount: { ...DEFAULT_LIMITS.amount, ...customLimits?.amount },
    annualRate: { ...DEFAULT_LIMITS.annualRate, ...customLimits?.annualRate },
    tenureMonths: { ...DEFAULT_LIMITS.tenureMonths, ...customLimits?.tenureMonths },
  };

  if (
    !Number.isFinite(limits.amount.min) ||
    !Number.isFinite(limits.amount.max) ||
    limits.amount.min <= 0 ||
    limits.amount.max < limits.amount.min
  ) {
    throw new RangeError(
      'Invalid amount limits: min must be > 0 and max must be >= min.'
    );
  }

  if (
    !Number.isFinite(limits.annualRate.min) ||
    !Number.isFinite(limits.annualRate.max) ||
    limits.annualRate.min < 0 ||
    limits.annualRate.max < limits.annualRate.min
  ) {
    throw new RangeError(
      'Invalid annualRate limits: min must be >= 0 and max must be >= min.'
    );
  }

  if (
    !Number.isInteger(limits.tenureMonths.min) ||
    !Number.isInteger(limits.tenureMonths.max) ||
    limits.tenureMonths.min < 1 ||
    limits.tenureMonths.max < limits.tenureMonths.min
  ) {
    throw new RangeError(
      'Invalid tenureMonths limits: bounds must be positive integers with max >= min.'
    );
  }

  return limits;
}

/**
 * Strictly parses a raw numeric string or finite number without permissive coercion.
 * Rejects empty/whitespace strings, scientific notation, Infinity, NaN, trailing dots,
 * multiple decimal points, and non-numeric suffixes.
 *
 * @param {string | number} rawValue
 * @returns {number | null}
 */
export function parseStrictNumber(rawValue) {
  if (typeof rawValue === 'number') {
    return Number.isFinite(rawValue) ? rawValue : null;
  }
  if (typeof rawValue !== 'string') {
    return null;
  }

  const trimmed = rawValue.trim();
  if (trimmed === '' || !STRICT_DECIMAL_PATTERN.test(trimmed)) {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Validates raw loan calculator inputs and converts tenure to whole months on success.
 *
 * @param {{
 *   amount: string | number,
 *   annualRate: string | number,
 *   tenure: string | number,
 *   tenureUnit?: 'months' | 'years'
 * }} inputs
 * @param {Partial<typeof DEFAULT_LIMITS>} [customLimits]
 * @returns {{
 *   isValid: boolean,
 *   errors: { amount: string | null, annualRate: string | null, tenure: string | null },
 *   parsed: { principal: number, annualRate: number, tenureMonths: number } | null
 * }}
 */
export function validateLoanInputs(inputs, customLimits = DEFAULT_LIMITS) {
  const limits = mergeAndValidateLimits(customLimits);

  const errors = {
    amount: null,
    annualRate: null,
    tenure: null,
  };

  const tenureUnit =
    inputs?.tenureUnit === TENURE_UNITS.YEARS ? TENURE_UNITS.YEARS : TENURE_UNITS.MONTHS;

  // 1. Loan Amount validation
  const rawAmount = inputs?.amount;
  const parsedAmount = parseStrictNumber(rawAmount);
  if (typeof rawAmount === 'string' && rawAmount.trim() === '') {
    errors.amount = 'Loan amount is required.';
  } else if (rawAmount === null || rawAmount === undefined) {
    errors.amount = 'Loan amount is required.';
  } else if (parsedAmount === null) {
    errors.amount = 'Enter a valid numeric loan amount.';
  } else if (parsedAmount <= 0) {
    errors.amount = 'Loan amount must be greater than zero.';
  } else if (parsedAmount < limits.amount.min || parsedAmount > limits.amount.max) {
    errors.amount = `Loan amount must be between ${limits.amount.min.toLocaleString('en-IN')} and ${limits.amount.max.toLocaleString('en-IN')}.`;
  }

  // 2. Annual Interest Rate validation
  const rawRate = inputs?.annualRate;
  const parsedRate = parseStrictNumber(rawRate);
  if (typeof rawRate === 'string' && rawRate.trim() === '') {
    errors.annualRate = 'Interest rate is required.';
  } else if (rawRate === null || rawRate === undefined) {
    errors.annualRate = 'Interest rate is required.';
  } else if (parsedRate === null) {
    errors.annualRate = 'Enter a valid numeric interest rate.';
  } else if (parsedRate < limits.annualRate.min || parsedRate > limits.annualRate.max) {
    errors.annualRate = `Interest rate must be between ${limits.annualRate.min}% and ${limits.annualRate.max}% p.a.`;
  }

  // 3. Loan Tenure validation & unit normalization
  const rawTenure = inputs?.tenure;
  const parsedTenure = parseStrictNumber(rawTenure);
  let tenureMonths = null;

  if (typeof rawTenure === 'string' && rawTenure.trim() === '') {
    errors.tenure = 'Loan tenure is required.';
  } else if (rawTenure === null || rawTenure === undefined) {
    errors.tenure = 'Loan tenure is required.';
  } else if (parsedTenure === null) {
    errors.tenure = 'Enter a valid numeric tenure.';
  } else if (parsedTenure <= 0) {
    errors.tenure = 'Tenure must be greater than zero.';
  } else if (tenureUnit === TENURE_UNITS.MONTHS) {
    if (!Number.isInteger(parsedTenure)) {
      errors.tenure = 'Tenure in months must be a whole number.';
    } else {
      tenureMonths = parsedTenure;
    }
  } else {
    const converted = parsedTenure * 12;
    const rounded = Math.round(converted);
    if (Math.abs(converted - rounded) > 1e-6) {
      errors.tenure = 'Tenure in years must correspond to whole months (e.g. 1, 1.5, 2).';
    } else {
      tenureMonths = rounded;
    }
  }

  if (
    errors.tenure === null &&
    tenureMonths !== null &&
    (tenureMonths < limits.tenureMonths.min || tenureMonths > limits.tenureMonths.max)
  ) {
    if (tenureUnit === TENURE_UNITS.YEARS) {
      const minYears = +(limits.tenureMonths.min / 12).toFixed(2);
      const maxYears = +(limits.tenureMonths.max / 12).toFixed(2);
      errors.tenure = `Tenure must be between ${minYears} and ${maxYears} years (${limits.tenureMonths.min}–${limits.tenureMonths.max} months).`;
    } else {
      errors.tenure = `Tenure must be between ${limits.tenureMonths.min} and ${limits.tenureMonths.max} months.`;
    }
  }

  const isValid = errors.amount === null && errors.annualRate === null && errors.tenure === null;

  return {
    isValid,
    errors,
    parsed: isValid
      ? {
          principal: parsedAmount,
          annualRate: parsedRate,
          tenureMonths,
        }
      : null,
  };
}
