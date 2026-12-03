/** Money is stored in minor units (pence, cents) to keep arithmetic exact. */

function digits(currency: string): number {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
  } catch {
    return 2
  }
}

/**
 * Formats a price. Whole amounts drop their decimals ("£6") unless `decimals`
 * is true, which a list passes when any of its prices has pence, so a column
 * never mixes "£6" with "£5.96".
 */
export function formatPrice(minor: number, currency: string, locale: string, decimals = false): string {
  const d = digits(currency)
  const value = minor / 10 ** d
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: decimals || !Number.isInteger(value) ? d : 0,
      maximumFractionDigits: d,
    }).format(value)
  } catch {
    return value.toFixed(d)
  }
}

/** True when any of these prices has a fraction, so all of them should show decimals. */
export function needsDecimals(prices: number[], currency: string): boolean {
  const unit = 10 ** digits(currency)
  return prices.some((p) => p % unit !== 0)
}

/** The number alone, for typing into a price box: 650 -> "6.50". */
export function priceInput(minor: number | undefined, currency: string): string {
  if (minor === undefined) return ''
  const d = digits(currency)
  return (minor / 10 ** d).toFixed(d)
}

/**
 * Reads what a person typed: "6.50", "£6,5", "6". Returns null for an empty
 * box (the price is not offered) and undefined for something unreadable.
 */
export function parsePrice(text: string, currency: string): number | null | undefined {
  const cleaned = text.replace(/[^\d.,-]/g, '').replace(',', '.')
  if (cleaned === '') return null
  const value = Number(cleaned)
  if (!Number.isFinite(value) || value < 0) return undefined
  return Math.round(value * 10 ** digits(currency))
}
