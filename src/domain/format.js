/**
 * Locale-aware monetary formatting utilities, separated from financial math
 * so calculation modules remain completely presentation-agnostic.
 */

/**
 * Formats a monetary number using Intl.NumberFormat (defaults to INR / en-IN).
 *
 * @param {number} amount
 * @param {{ locale?: string, currency?: string, maximumFractionDigits?: number }} [options]
 * @returns {string}
 */
export function formatCurrency(
  amount,
  { locale = 'en-IN', currency = 'INR', maximumFractionDigits = 2 } = {}
) {
  if (!Number.isFinite(amount)) {
    return '—';
  }
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits,
  }).format(amount);
}
