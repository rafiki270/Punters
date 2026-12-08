import type { Item, Section } from './types.ts'

/** Prices keep their storage keys when a venue changes the wording on its menu. */
export function servingKeys(section: Section): string[] {
  const keys = section.priceLabels.length ? section.priceLabels : ['']
  if (section.kind !== 'tap' || keys.length >= 2) return keys
  return [...keys, keys[0] === 'Pint' ? 'Large' : 'Pint']
}

export function servingName(section: Section, key: string, item?: Item): string {
  if (section.kind !== 'tap') return key
  return item?.servingNames?.[key] ?? section.servingNames?.[key] ?? key
}

export function displayedPrices(section: Section, item: Item) {
  const priced = servingKeys(section).filter((key) => item.prices[key] !== undefined)
  return (section.kind === 'tap' ? priced.slice(0, 2) : priced).map((key) => ({
    key, label: servingName(section, key, item), amount: item.prices[key]!,
  }))
}
