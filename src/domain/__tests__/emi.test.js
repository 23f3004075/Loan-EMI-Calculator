import { describe, expect, it } from 'vitest';
import {
  calculateEmi,
  calculateRawEmi,
  generateAmortizationSchedule,
  roundToPaise,
} from '../emi.js';
import { formatCurrency } from '../format.js';

describe('roundToPaise', () => {
  it('rounds to two decimal places and prevents -0', () => {
    expect(roundToPaise(100.125)).toBe(100.13);
    expect(roundToPaise(100.124)).toBe(100.12);
    expect(Object.is(roundToPaise(-0), 0)).toBe(true);
    expect(Object.is(roundToPaise(-0.001), 0)).toBe(true);
  });

  it('throws on non-finite inputs', () => {
    expect(() => roundToPaise(NaN)).toThrow(RangeError);
    expect(() => roundToPaise(Infinity)).toThrow(RangeError);
  });
});

describe('calculateEmi', () => {
  it('calculates standard reducing-balance EMI accurately and matches schedule sums', () => {
    // ₹5,00,000 at 10.5% p.a. for 24 months
    const input = { principal: 500_000, annualRate: 10.5, tenureMonths: 24 };
    const result = calculateEmi(input);
    const schedule = generateAmortizationSchedule(input);

    expect(result.monthlyEmi).toBe(23188.02);
    expect(result.totalPayable).toBe(
      roundToPaise(schedule.reduce((sum, row) => sum + row.emi, 0))
    );
    expect(result.totalInterest).toBe(
      roundToPaise(schedule.reduce((sum, row) => sum + row.interestPaid, 0))
    );
    expect(result.principalSharePct + result.interestSharePct).toBeCloseTo(100, 2);
  });

  it('handles 0% interest loans without NaN or division by zero', () => {
    const result = calculateEmi({
      principal: 100_000,
      annualRate: 0,
      tenureMonths: 3,
    });

    expect(result.monthlyEmi).toBe(33333.33);
    expect(result.finalInstallment).toBe(33333.34);
    expect(result.totalInterest).toBe(0);
    expect(result.totalPayable).toBe(100_000);
    expect(result.principalSharePct).toBe(100);
    expect(result.interestSharePct).toBe(0);
  });

  it('handles single-month tenure accurately', () => {
    const result = calculateEmi({
      principal: 120_000,
      annualRate: 12,
      tenureMonths: 1,
    });

    expect(result.monthlyEmi).toBe(121_200);
    expect(result.finalInstallment).toBe(121_200);
    expect(result.totalInterest).toBe(1200);
    expect(result.totalPayable).toBe(121_200);
  });

  it('handles maximum boundary inputs (₹10 Cr, 50% p.a., 360 months) cleanly', () => {
    const result = calculateEmi({
      principal: 100_000_000,
      annualRate: 50,
      tenureMonths: 360,
    });

    expect(Number.isFinite(result.monthlyEmi)).toBe(true);
    expect(Number.isFinite(result.totalInterest)).toBe(true);
    expect(Number.isFinite(result.totalPayable)).toBe(true);
    expect(roundToPaise(result.principal + result.totalInterest)).toBe(
      result.totalPayable
    );
  });

  it('handles small principal with high interest over 360 months', () => {
    const input = { principal: 1000, annualRate: 50, tenureMonths: 360 };
    const result = calculateEmi(input);
    const schedule = generateAmortizationSchedule(input);

    expect(schedule).toHaveLength(360);
    expect(schedule.at(-1).closingBalance).toBe(0);
    expect(
      roundToPaise(schedule.reduce((sum, row) => sum + row.emi, 0))
    ).toBe(result.totalPayable);
  });

  it('rejects invalid domain parameters regardless of caller', () => {
    expect(() =>
      calculateRawEmi({ principal: 100_000, annualRate: 10, tenureMonths: 0 })
    ).toThrow(RangeError);
    expect(() =>
      calculateEmi({ principal: 0, annualRate: 10, tenureMonths: 12 })
    ).toThrow(RangeError);
    expect(() =>
      calculateEmi({ principal: -5000, annualRate: 10, tenureMonths: 12 })
    ).toThrow(RangeError);
    expect(() =>
      calculateEmi({ principal: 1000, annualRate: -1, tenureMonths: 12 })
    ).toThrow(RangeError);
    expect(() =>
      calculateEmi({ principal: 1000, annualRate: 10, tenureMonths: 12.5 })
    ).toThrow(RangeError);
    expect(() =>
      calculateEmi({ principal: NaN, annualRate: 10, tenureMonths: 12 })
    ).toThrow(RangeError);
  });
});

describe('Amortization & Summary Reconciliation Invariants', () => {
  const cases = [
    { name: 'standard 12-month loan', principal: 100_000, annualRate: 10, tenureMonths: 12 },
    { name: '0% uneven 3-month loan', principal: 1000, annualRate: 0, tenureMonths: 3 },
    { name: '1-month loan', principal: 50_000, annualRate: 14.25, tenureMonths: 1 },
    { name: 'odd principal 84-month loan', principal: 1_234_567, annualRate: 9.35, tenureMonths: 84 },
    { name: '360-month mortgage', principal: 5_000_000, annualRate: 8.75, tenureMonths: 360 },
  ];

  it.each(cases)(
    'maintains exact accounting invariants for $name',
    ({ principal, annualRate, tenureMonths }) => {
      const result = calculateEmi({ principal, annualRate, tenureMonths });
      const schedule = generateAmortizationSchedule({
        principal,
        annualRate,
        tenureMonths,
      });

      expect(schedule).toHaveLength(tenureMonths);
      expect(schedule[0].openingBalance).toBe(result.principal);
      expect(schedule.at(-1).closingBalance).toBe(0);

      const scheduledPrincipal = roundToPaise(
        schedule.reduce((sum, row) => sum + row.principalPaid, 0)
      );
      const scheduledInterest = roundToPaise(
        schedule.reduce((sum, row) => sum + row.interestPaid, 0)
      );
      const scheduledPayable = roundToPaise(
        schedule.reduce((sum, row) => sum + row.emi, 0)
      );

      expect(scheduledPrincipal).toBe(result.principal);
      expect(scheduledInterest).toBe(result.totalInterest);
      expect(scheduledPayable).toBe(result.totalPayable);
      expect(roundToPaise(result.principal + result.totalInterest)).toBe(
        result.totalPayable
      );
    }
  );
});

describe('formatCurrency', () => {
  it('formats INR using Indian digit grouping and handles non-finite inputs', () => {
    expect(formatCurrency(500000)).toBe('₹5,00,000');
    expect(formatCurrency(23188.02)).toBe('₹23,188.02');
    expect(formatCurrency(NaN)).toBe('—');
  });
});
