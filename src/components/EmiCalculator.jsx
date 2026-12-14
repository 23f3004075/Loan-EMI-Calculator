import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  calculateEmi,
  generateAmortizationSchedule,
} from '../domain/emi.js';
import { formatCurrency } from '../domain/format.js';
import {
  DEFAULT_LIMITS,
  TENURE_UNITS,
  mergeAndValidateLimits,
  parseStrictNumber,
  validateLoanInputs,
} from '../domain/validation.js';
import './EmiCalculator.css';

const AMOUNT_PRESETS = [
  { label: '₹1L', value: '100000' },
  { label: '₹5L', value: '500000' },
  { label: '₹10L', value: '1000000' },
  { label: '₹25L', value: '2500000' },
];

/**
 * Reusable Loan EMI Calculator component.
 * Domain math, formatting, and validation live in src/domain/ so UI state remains thin.
 */
export function EmiCalculator({
  defaultAmount = '500000',
  defaultRate = '10.5',
  defaultTenure = '24',
  defaultTenureUnit = TENURE_UNITS.MONTHS,
  limits = DEFAULT_LIMITS,
  locale = 'en-IN',
  currency = 'INR',
  onCalculationChange,
}) {
  const [amount, setAmount] = useState(String(defaultAmount));
  const [annualRate, setAnnualRate] = useState(String(defaultRate));
  const [tenure, setTenure] = useState(String(defaultTenure));
  const [tenureUnit, setTenureUnit] = useState(defaultTenureUnit);
  const [tenureNotice, setTenureNotice] = useState(null);
  const [showSchedule, setShowSchedule] = useState(false);

  const amountId = useId();
  const rateId = useId();
  const tenureId = useId();

  // Keep latest callback in a ref so inline host callbacks never trigger effect loops.
  const onCalculationChangeRef = useRef(onCalculationChange);
  onCalculationChangeRef.current = onCalculationChange;

  const mergedLimits = useMemo(() => mergeAndValidateLimits(limits), [limits]);

  const validation = useMemo(
    () =>
      validateLoanInputs(
        { amount, annualRate, tenure, tenureUnit },
        mergedLimits
      ),
    [amount, annualRate, tenure, tenureUnit, mergedLimits]
  );

  const result = useMemo(() => {
    if (!validation.isValid || !validation.parsed) {
      return null;
    }
    return calculateEmi(validation.parsed);
  }, [validation]);

  const schedule = useMemo(() => {
    if (!showSchedule || !validation.isValid || !validation.parsed) {
      return [];
    }
    return generateAmortizationSchedule(validation.parsed);
  }, [showSchedule, validation]);

  useEffect(() => {
    const callback = onCalculationChangeRef.current;
    if (typeof callback !== 'function') return;

    callback(
      validation.isValid
        ? {
            isValid: true,
            inputs: validation.parsed,
            errors: validation.errors,
            result,
          }
        : {
            isValid: false,
            inputs: null,
            errors: validation.errors,
            result: null,
          }
    );
  }, [validation, result]);

  const handleTenureInputChange = (nextValue) => {
    setTenureNotice(null);
    setTenure(nextValue);
  };

  const handleTenureUnitChange = (nextUnit) => {
    if (nextUnit === tenureUnit) return;

    setTenureNotice(null);
    const currentNumeric = parseStrictNumber(tenure);

    if (currentNumeric !== null && currentNumeric > 0) {
      if (nextUnit === TENURE_UNITS.YEARS) {
        const exactYears = currentNumeric / 12;
        if (currentNumeric % 3 === 0) {
          setTenure(String(exactYears));
        } else {
          const snappedYears = Math.max(1, Math.round(exactYears));
          setTenure(String(snappedYears));
          setTenureNotice(
            `Adjusted from ${currentNumeric} months to ${snappedYears} ${snappedYears === 1 ? 'year' : 'years'} (${snappedYears * 12} months) for whole-year input.`
          );
        }
      } else {
        setTenure(String(Math.max(1, Math.round(currentNumeric * 12))));
      }
    }

    setTenureUnit(nextUnit);
  };

  const handleReset = () => {
    setAmount(String(defaultAmount));
    setAnnualRate(String(defaultRate));
    setTenure(String(defaultTenure));
    setTenureUnit(defaultTenureUnit);
    setTenureNotice(null);
    setShowSchedule(false);
  };

  // Safe slider values (clamped to bounds even while user types an out-of-range text value)
  const amountSliderValue = clampForSlider(
    parseStrictNumber(amount),
    mergedLimits.amount.min,
    mergedLimits.amount.max,
    500_000
  );
  const rateSliderValue = clampForSlider(
    parseStrictNumber(annualRate),
    mergedLimits.annualRate.min,
    mergedLimits.annualRate.max,
    10.5
  );
  const tenureSliderMin =
    tenureUnit === TENURE_UNITS.YEARS
      ? Math.max(1, Math.ceil(mergedLimits.tenureMonths.min / 12))
      : mergedLimits.tenureMonths.min;
  const tenureSliderMax =
    tenureUnit === TENURE_UNITS.YEARS
      ? Math.max(1, Math.floor(mergedLimits.tenureMonths.max / 12))
      : mergedLimits.tenureMonths.max;
  const tenureSliderValue = clampForSlider(
    parseStrictNumber(tenure),
    tenureSliderMin,
    tenureSliderMax,
    tenureUnit === TENURE_UNITS.YEARS ? 2 : 24
  );

  const fmt = (val) => formatCurrency(val, { locale, currency });

  return (
    <section className="emi-card" aria-label="Loan EMI Calculator">
      <header className="emi-card__header">
        <div>
          <span className="emi-card__eyebrow">Reducing Balance Formula</span>
          <h1 className="emi-card__title">Loan EMI Calculator</h1>
        </div>
        <button
          type="button"
          className="emi-btn-ghost"
          onClick={handleReset}
          aria-label="Reset loan calculator inputs to defaults"
        >
          Reset
        </button>
      </header>

      <div className="emi-grid">
        {/* Left column: Inputs & Validation */}
        <form
          className="emi-inputs"
          onSubmit={(e) => e.preventDefault()}
          noValidate
        >
          {/* Loan Amount */}
          <div className="emi-field">
            <div className="emi-field__label-row">
              <label htmlFor={amountId} className="emi-field__label">
                Loan Amount
              </label>
              <div className="emi-input-wrap">
                <span className="emi-input-prefix" aria-hidden="true">
                  ₹
                </span>
                <input
                  id={amountId}
                  type="text"
                  inputMode="decimal"
                  className={`emi-input ${validation.errors.amount ? 'emi-input--error' : ''}`}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  aria-invalid={Boolean(validation.errors.amount)}
                  aria-describedby={
                    validation.errors.amount ? `${amountId}-error` : undefined
                  }
                />
              </div>
            </div>

            <input
              type="range"
              className="emi-slider"
              aria-label="Loan Amount slider"
              min={mergedLimits.amount.min}
              max={mergedLimits.amount.max}
              step={5000}
              value={amountSliderValue}
              onChange={(e) => setAmount(e.target.value)}
            />

            <div className="emi-presets" role="group" aria-label="Quick amount presets">
              {AMOUNT_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  className={`emi-chip ${amount === preset.value ? 'emi-chip--active' : ''}`}
                  onClick={() => setAmount(preset.value)}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {validation.errors.amount && (
              <p id={`${amountId}-error`} className="emi-error" role="alert">
                {validation.errors.amount}
              </p>
            )}
          </div>

          {/* Interest Rate */}
          <div className="emi-field">
            <div className="emi-field__label-row">
              <label htmlFor={rateId} className="emi-field__label">
                Interest Rate (p.a.)
              </label>
              <div className="emi-input-wrap">
                <input
                  id={rateId}
                  type="text"
                  inputMode="decimal"
                  className={`emi-input emi-input--short ${validation.errors.annualRate ? 'emi-input--error' : ''}`}
                  value={annualRate}
                  onChange={(e) => setAnnualRate(e.target.value)}
                  aria-invalid={Boolean(validation.errors.annualRate)}
                  aria-describedby={
                    validation.errors.annualRate ? `${rateId}-error` : undefined
                  }
                />
                <span className="emi-input-suffix" aria-hidden="true">
                  %
                </span>
              </div>
            </div>

            <input
              type="range"
              className="emi-slider"
              aria-label="Interest Rate slider"
              min={mergedLimits.annualRate.min}
              max={mergedLimits.annualRate.max}
              step={0.25}
              value={rateSliderValue}
              onChange={(e) => setAnnualRate(e.target.value)}
            />

            <div className="emi-range-hints">
              <span>{mergedLimits.annualRate.min}% (Zero-cost)</span>
              <span>{mergedLimits.annualRate.max}%</span>
            </div>

            {validation.errors.annualRate && (
              <p id={`${rateId}-error`} className="emi-error" role="alert">
                {validation.errors.annualRate}
              </p>
            )}
          </div>

          {/* Loan Tenure */}
          <div className="emi-field">
            <div className="emi-field__label-row">
              <label htmlFor={tenureId} className="emi-field__label">
                Loan Tenure
              </label>
              <div className="emi-tenure-controls">
                <div className="emi-input-wrap">
                  <input
                    id={tenureId}
                    type="text"
                    inputMode="decimal"
                    className={`emi-input emi-input--short ${validation.errors.tenure ? 'emi-input--error' : ''}`}
                    value={tenure}
                    onChange={(e) => handleTenureInputChange(e.target.value)}
                    aria-invalid={Boolean(validation.errors.tenure)}
                    aria-describedby={
                      validation.errors.tenure ? `${tenureId}-error` : undefined
                    }
                  />
                </div>
                <div
                  className="emi-unit-toggle"
                  role="group"
                  aria-label="Tenure unit"
                >
                  <button
                    type="button"
                    className={`emi-unit-btn ${tenureUnit === TENURE_UNITS.MONTHS ? 'emi-unit-btn--active' : ''}`}
                    onClick={() => handleTenureUnitChange(TENURE_UNITS.MONTHS)}
                    aria-pressed={tenureUnit === TENURE_UNITS.MONTHS}
                  >
                    Mo
                  </button>
                  <button
                    type="button"
                    className={`emi-unit-btn ${tenureUnit === TENURE_UNITS.YEARS ? 'emi-unit-btn--active' : ''}`}
                    onClick={() => handleTenureUnitChange(TENURE_UNITS.YEARS)}
                    aria-pressed={tenureUnit === TENURE_UNITS.YEARS}
                  >
                    Yr
                  </button>
                </div>
              </div>
            </div>

            <input
              type="range"
              className="emi-slider"
              aria-label="Loan Tenure slider"
              min={tenureSliderMin}
              max={tenureSliderMax}
              step={1}
              value={tenureSliderValue}
              onChange={(e) => handleTenureInputChange(e.target.value)}
            />

            <div className="emi-range-hints">
              <span>
                {tenureSliderMin} {tenureUnit === TENURE_UNITS.YEARS ? 'yr' : 'mo'}
              </span>
              <span>
                {tenureSliderMax} {tenureUnit === TENURE_UNITS.YEARS ? 'yrs' : 'mos'}
              </span>
            </div>

            {tenureNotice && !validation.errors.tenure && (
              <p className="emi-notice" role="status">
                {tenureNotice}
              </p>
            )}

            {validation.errors.tenure && (
              <p id={`${tenureId}-error`} className="emi-error" role="alert">
                {validation.errors.tenure}
              </p>
            )}
          </div>
        </form>

        {/* Right column: Outputs */}
        <div className="emi-output" aria-live="polite">
          {result ? (
            <>
              <div className="emi-output__primary">
                <span className="emi-output__label">Monthly EMI</span>
                <strong className="emi-output__value">
                  {fmt(result.monthlyEmi)}
                </strong>
                <span className="emi-output__sub">
                  for {result.tenureMonths}{' '}
                  {result.tenureMonths === 1 ? 'month' : 'months'}
                  {result.annualRate === 0 ? ' · 0% interest' : ''}
                </span>
              </div>

              <dl className="emi-breakdown">
                <div className="emi-breakdown__row">
                  <dt>
                    <span className="emi-dot emi-dot--principal" />
                    Principal Amount
                  </dt>
                  <dd>{fmt(result.principal)}</dd>
                </div>
                <div className="emi-breakdown__row">
                  <dt>
                    <span className="emi-dot emi-dot--interest" />
                    Total Interest Payable
                  </dt>
                  <dd>{fmt(result.totalInterest)}</dd>
                </div>
                <div className="emi-breakdown__row emi-breakdown__row--total">
                  <dt>Total Amount Payable</dt>
                  <dd>{fmt(result.totalPayable)}</dd>
                </div>
              </dl>

              {/* Principal vs. Interest Split Bar */}
              <div className="emi-ratio">
                <div className="emi-ratio__bar" aria-hidden="true">
                  <div
                    className="emi-ratio__principal"
                    style={{ width: `${result.principalSharePct}%` }}
                  />
                </div>
                <div className="emi-ratio__legend">
                  <span>Principal ({result.principalSharePct}%)</span>
                  <span>Interest ({result.interestSharePct}%)</span>
                </div>
              </div>

              <button
                type="button"
                className="emi-schedule-toggle"
                onClick={() => setShowSchedule((prev) => !prev)}
                aria-expanded={showSchedule}
              >
                {showSchedule
                  ? 'Hide Amortization Schedule'
                  : `View Amortization Schedule (${result.tenureMonths} mo)`}
              </button>
            </>
          ) : (
            <div className="emi-output__invalid">
              <p className="emi-output__invalid-title">Invalid Input</p>
              <p className="emi-output__invalid-desc">
                Fix the highlighted field(s) to calculate your Monthly EMI and
                total interest payable.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Optional Collapsible Amortization Schedule */}
      {showSchedule && result && schedule.length > 0 && (
        <div className="emi-schedule">
          <div className="emi-schedule__header">
            <h2>Repayment Schedule</h2>
            <p>
              {result.finalInstallment !== result.monthlyEmi
                ? `Final installment (${fmt(result.finalInstallment)}) reconciles rounding so closing balance ends at ${fmt(0)}.`
                : `Closing balance reaches ${fmt(0)} at maturity.`}
            </p>
          </div>
          <div className="emi-table-wrap">
            <table className="emi-table">
              <thead>
                <tr>
                  <th>Mo</th>
                  <th>Opening</th>
                  <th>EMI</th>
                  <th>Principal</th>
                  <th>Interest</th>
                  <th>Closing</th>
                </tr>
              </thead>
              <tbody>
                {schedule.map((row) => (
                  <tr key={row.month}>
                    <td>{row.month}</td>
                    <td>{fmt(row.openingBalance)}</td>
                    <td>{fmt(row.emi)}</td>
                    <td>{fmt(row.principalPaid)}</td>
                    <td>{fmt(row.interestPaid)}</td>
                    <td>{fmt(row.closingBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

function clampForSlider(value, min, max, fallback) {
  if (value === null || !Number.isFinite(value)) {
    return Math.min(Math.max(fallback, min), max);
  }
  return Math.min(Math.max(value, min), max);
}
