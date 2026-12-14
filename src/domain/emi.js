/**
 * Pure financial domain logic for reducing-balance Loan EMI calculations.
 * Framework-agnostic so it can run identically in browser UIs or Node.js services.
 *
 * Single Source of Truth:
 * Both summary totals (totalPayable, totalInterest) and the amortization schedule
 * are derived from the exact same reconciled installment sequence so summary cards
 * and schedule totals always agree to the paisa.
 */

/**
 * Rounds a monetary value to 2 decimal places (paise precision) while avoiding
 * negative-zero artifacts and common binary floating-point midpoint drift.
 *
 * @param {number} value
 * @returns {number}
 */
export function roundToPaise(value) {
  if (!Number.isFinite(value)) {
    throw new RangeError('Cannot round non-finite monetary value');
  }
  const scaled = value * 100;
  const adjusted = scaled + Math.sign(scaled) * 1e-9;
  const rounded = Math.round(adjusted) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Validates raw domain parameters before any financial calculation runs.
 * Enforces business preconditions independently of UI validation.
 *
 * @param {{ principal: number, annualRate: number, tenureMonths: number }} params
 */
function assertCalculationPreconditions({ principal, annualRate, tenureMonths }) {
  if (!Number.isFinite(principal) || principal <= 0) {
    throw new RangeError('Principal must be a positive finite number');
  }
  if (!Number.isFinite(annualRate) || annualRate < 0) {
    throw new RangeError('Annual interest rate must be a non-negative finite number');
  }
  if (!Number.isInteger(tenureMonths) || tenureMonths <= 0) {
    throw new RangeError('Tenure in months must be a positive integer');
  }
}

/**
 * Computes the unrounded theoretical monthly EMI.
 *
 * Formula: EMI = [P * r * (1 + r)^n] / [(1 + r)^n - 1]
 * Zero-interest edge case (r = 0): EMI = P / n
 *
 * @param {{ principal: number, annualRate: number, tenureMonths: number }} params
 * @returns {number}
 */
export function calculateRawEmi({ principal, annualRate, tenureMonths }) {
  assertCalculationPreconditions({ principal, annualRate, tenureMonths });

  const normalizedPrincipal = roundToPaise(principal);
  if (annualRate === 0) {
    return normalizedPrincipal / tenureMonths;
  }

  const monthlyRate = annualRate / 1200;
  const growthFactor = Math.pow(1 + monthlyRate, tenureMonths);
  return (normalizedPrincipal * monthlyRate * growthFactor) / (growthFactor - 1);
}

/**
 * Builds the month-by-month amortization schedule from normalized inputs.
 * The final installment reconciles any sub-rupee rounding drift so that
 * closingBalance reaches exactly 0.00.
 *
 * @param {{ principal: number, annualRate: number, tenureMonths: number }} params
 * @returns {{
 *   normalizedPrincipal: number,
 *   regularEmi: number,
 *   schedule: Array<{
 *     month: number,
 *     openingBalance: number,
 *     emi: number,
 *     principalPaid: number,
 *     interestPaid: number,
 *     closingBalance: number
 *   }>
 * }}
 */
function buildReconciledSchedule({ principal, annualRate, tenureMonths }) {
  assertCalculationPreconditions({ principal, annualRate, tenureMonths });

  const normalizedPrincipal = roundToPaise(principal);
  const rawEmi = calculateRawEmi({
    principal: normalizedPrincipal,
    annualRate,
    tenureMonths,
  });
  const regularEmi = roundToPaise(rawEmi);
  const monthlyRate = annualRate / 1200;
  const schedule = [];

  let balance = normalizedPrincipal;

  for (let month = 1; month <= tenureMonths; month += 1) {
    const openingBalance = balance;
    const interestPaid =
      monthlyRate === 0 ? 0 : roundToPaise(openingBalance * monthlyRate);

    let principalPaid;
    let emi;

    if (month === tenureMonths) {
      // Reconcile final installment so residual rounding drift never leaves a non-zero balance.
      principalPaid = openingBalance;
      emi = roundToPaise(principalPaid + interestPaid);
      balance = 0;
    } else {
      emi = regularEmi;
      principalPaid = roundToPaise(emi - interestPaid);

      // Guard against early overpayment due to rounding in short/low-rate loans.
      if (principalPaid > openingBalance) {
        principalPaid = openingBalance;
        emi = roundToPaise(principalPaid + interestPaid);
      }

      balance = roundToPaise(Math.max(0, openingBalance - principalPaid));
    }

    schedule.push({
      month,
      openingBalance,
      emi,
      principalPaid,
      interestPaid,
      closingBalance: balance,
    });
  }

  return { normalizedPrincipal, regularEmi, schedule };
}

/**
 * Calculates reducing-balance Monthly EMI, Total Interest, Total Payable, and share split.
 * Derives totalPayable and totalInterest directly from the reconciled amortization schedule
 * so summary figures and schedule sums match identically.
 *
 * @param {{ principal: number, annualRate: number, tenureMonths: number }} params
 * @returns {{
 *   principal: number,
 *   annualRate: number,
 *   tenureMonths: number,
 *   monthlyEmi: number,
 *   finalInstallment: number,
 *   totalInterest: number,
 *   totalPayable: number,
 *   principalSharePct: number,
 *   interestSharePct: number
 * }}
 */
export function calculateEmi({ principal, annualRate, tenureMonths }) {
  const { normalizedPrincipal, regularEmi, schedule } = buildReconciledSchedule({
    principal,
    annualRate,
    tenureMonths,
  });

  const totalPayable = roundToPaise(
    schedule.reduce((sum, row) => sum + row.emi, 0)
  );
  const totalInterest = roundToPaise(
    schedule.reduce((sum, row) => sum + row.interestPaid, 0)
  );
  const finalInstallment = schedule[schedule.length - 1].emi;

  const principalSharePct = roundToPaise(
    (normalizedPrincipal / totalPayable) * 100
  );
  const interestSharePct = roundToPaise(Math.max(0, 100 - principalSharePct));

  return {
    principal: normalizedPrincipal,
    annualRate,
    tenureMonths,
    monthlyEmi: regularEmi,
    finalInstallment,
    totalInterest,
    totalPayable,
    principalSharePct,
    interestSharePct,
  };
}

/**
 * Generates a month-by-month amortization schedule array.
 *
 * @param {{ principal: number, annualRate: number, tenureMonths: number }} params
 * @returns {Array<{
 *   month: number,
 *   openingBalance: number,
 *   emi: number,
 *   principalPaid: number,
 *   interestPaid: number,
 *   closingBalance: number
 * }>}
 */
export function generateAmortizationSchedule({
  principal,
  annualRate,
  tenureMonths,
}) {
  return buildReconciledSchedule({ principal, annualRate, tenureMonths }).schedule;
}
