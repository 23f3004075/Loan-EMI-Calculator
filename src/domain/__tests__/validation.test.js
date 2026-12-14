import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LIMITS,
  TENURE_UNITS,
  mergeAndValidateLimits,
  parseStrictNumber,
  validateLoanInputs,
} from '../validation.js';

describe('parseStrictNumber', () => {
  it('parses valid decimal strings and finite numbers', () => {
    expect(parseStrictNumber('500000')).toBe(500000);
    expect(parseStrictNumber(' 10.5 ')).toBe(10.5);
    expect(parseStrictNumber('.5')).toBe(0.5);
    expect(parseStrictNumber('-1000')).toBe(-1000);
    expect(parseStrictNumber(0)).toBe(0);
  });

  it('rejects empty strings, malformed decimals, JS coercion traps, and non-strings', () => {
    expect(parseStrictNumber('')).toBeNull();
    expect(parseStrictNumber('   ')).toBeNull();
    expect(parseStrictNumber('100.')).toBeNull();
    expect(parseStrictNumber('100.50.20')).toBeNull();
    expect(parseStrictNumber('100abc')).toBeNull();
    expect(parseStrictNumber('1e5')).toBeNull();
    expect(parseStrictNumber('0x10')).toBeNull();
    expect(parseStrictNumber('Infinity')).toBeNull();
    expect(parseStrictNumber('NaN')).toBeNull();
    expect(parseStrictNumber(NaN)).toBeNull();
    expect(parseStrictNumber(Infinity)).toBeNull();
    expect(parseStrictNumber(null)).toBeNull();
    expect(parseStrictNumber(undefined)).toBeNull();
    expect(parseStrictNumber({})).toBeNull();
  });
});

describe('mergeAndValidateLimits', () => {
  it('merges partial custom limits cleanly', () => {
    const merged = mergeAndValidateLimits({ annualRate: { max: 24 } });
    expect(merged.amount).toEqual(DEFAULT_LIMITS.amount);
    expect(merged.annualRate).toEqual({ min: 0, max: 24 });
    expect(merged.tenureMonths).toEqual(DEFAULT_LIMITS.tenureMonths);
  });

  it('throws RangeError when custom limits are invalid', () => {
    expect(() =>
      mergeAndValidateLimits({ amount: { min: 50_000, max: 10_000 } })
    ).toThrow(RangeError);
    expect(() =>
      mergeAndValidateLimits({ amount: { min: 0, max: 10_000 } })
    ).toThrow(RangeError);
    expect(() =>
      mergeAndValidateLimits({ annualRate: { min: -5, max: 20 } })
    ).toThrow(RangeError);
    expect(() =>
      mergeAndValidateLimits({ tenureMonths: { min: 1.5, max: 12 } })
    ).toThrow(RangeError);
    expect(() =>
      mergeAndValidateLimits({ tenureMonths: { min: 24, max: 12 } })
    ).toThrow(RangeError);
  });
});

describe('validateLoanInputs', () => {
  it('accepts valid inputs in months and years', () => {
    const monthsRes = validateLoanInputs({
      amount: '500000',
      annualRate: '10.5',
      tenure: '24',
      tenureUnit: TENURE_UNITS.MONTHS,
    });

    expect(monthsRes.isValid).toBe(true);
    expect(monthsRes.errors).toEqual({ amount: null, annualRate: null, tenure: null });
    expect(monthsRes.parsed).toEqual({
      principal: 500000,
      annualRate: 10.5,
      tenureMonths: 24,
    });

    const yearsRes = validateLoanInputs({
      amount: '500000',
      annualRate: '0',
      tenure: '1.5',
      tenureUnit: TENURE_UNITS.YEARS,
    });

    expect(yearsRes.isValid).toBe(true);
    expect(yearsRes.parsed).toEqual({
      principal: 500000,
      annualRate: 0,
      tenureMonths: 18,
    });
  });

  it('reports field-level errors for empty, zero, negative, malformed, and non-string inputs', () => {
    const result = validateLoanInputs({
      amount: '   ',
      annualRate: '-2',
      tenure: '12abc',
      tenureUnit: TENURE_UNITS.MONTHS,
    });

    expect(result.isValid).toBe(false);
    expect(result.parsed).toBeNull();
    expect(result.errors.amount).toMatch(/required/i);
    expect(result.errors.annualRate).toMatch(/between 0% and 50%/i);
    expect(result.errors.tenure).toMatch(/valid numeric/i);

    const zeroAndNonString = validateLoanInputs({
      amount: '0',
      annualRate: null,
      tenure: {},
    });
    expect(zeroAndNonString.isValid).toBe(false);
    expect(zeroAndNonString.errors.amount).toMatch(/greater than zero/i);
    expect(zeroAndNonString.errors.annualRate).toMatch(/required/i);
    expect(zeroAndNonString.errors.tenure).toMatch(/valid numeric/i);
  });

  it('rejects fractional months and non-whole-month year fractions', () => {
    const fractionalMonths = validateLoanInputs({
      amount: '50000',
      annualRate: '10',
      tenure: '12.5',
      tenureUnit: TENURE_UNITS.MONTHS,
    });
    expect(fractionalMonths.isValid).toBe(false);
    expect(fractionalMonths.errors.tenure).toMatch(/whole number/i);

    const unevenYears = validateLoanInputs({
      amount: '50000',
      annualRate: '10',
      tenure: '1.3',
      tenureUnit: TENURE_UNITS.YEARS,
    });
    expect(unevenYears.isValid).toBe(false);
    expect(unevenYears.errors.tenure).toMatch(/whole months/i);
  });

  it('enforces configurable min/max bounds and rejects broken limits', () => {
    const customLimits = {
      amount: { min: 10_000, max: 1_000_000 },
    };

    const tooLow = validateLoanInputs(
      { amount: '5000', annualRate: '10', tenure: '12' },
      customLimits
    );
    expect(tooLow.isValid).toBe(false);
    expect(tooLow.errors.amount).toMatch(/10,000/);

    const tooHigh = validateLoanInputs(
      { amount: '5000000', annualRate: '55', tenure: '400' },
      customLimits
    );
    expect(tooHigh.isValid).toBe(false);
    expect(tooHigh.errors.amount).toBeTruthy();
    expect(tooHigh.errors.annualRate).toBeTruthy();
    expect(tooHigh.errors.tenure).toBeTruthy();

    expect(() =>
      validateLoanInputs(
        { amount: '50000', annualRate: '10', tenure: '12' },
        { annualRate: { min: 20, max: 10 } }
      )
    ).toThrow(RangeError);
  });
});
