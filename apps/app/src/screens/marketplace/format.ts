import type { Translate } from '@/i18n'
import { formatMoney, plainNumber } from '@/market/listings'
import type { Listing, ListingUnit, Order } from '@/market/types'

/** "1.2 tonnes", "1 bag", "800 kg". */
export function quantityText(quantity: string | number, unit: ListingUnit, t: Translate): string {
  const amount = plainNumber(quantity)
  if (unit === 'kg') return `${amount} kg`
  return `${amount} ${unitName(unit, Number(quantity) === 1, t)}`
}

export function unitName(unit: ListingUnit, one: boolean, t: Translate): string {
  if (unit === 'kg') return t('market.unit.kg')
  return t(`market.unit.${unit}.${one ? 'one' : 'many'}`)
}

/** "RWF 380,000 / tonne". */
export function priceText(listing: Pick<Listing, 'price_per_unit' | 'unit' | 'currency'>, t: Translate): string {
  return t('market.per', {
    price: formatMoney(listing.price_per_unit, listing.currency),
    unit: unitName(listing.unit, true, t),
  })
}

/** How much there is: items to hire, or the amount for sale. */
export function amountText(listing: Pick<Listing, 'quantity' | 'unit' | 'for_hire'>, t: Translate): string {
  return quantityText(listing.quantity, listing.for_hire ? 'piece' : listing.unit, t)
}

/** "Irish potatoes · Grade A", "Honey", "Farm inputs". */
export function topicText(listing: Listing, t: Translate): string {
  const topic = listing.other_kind || listing.crop_label || t(`market.category.${listing.category}`)
  return [
    topic,
    listing.grade ? t('market.grade', { grade: listing.grade }) : '',
    listing.for_hire ? t('market.forHire') : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/** "18 Aug 2026". */
export function dateText(iso: string): string {
  const date = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** "8 crates at RWF 16,000 / crate", "2 pieces at RWF 2,000 / day for 3 days". */
export function termsText(
  order: Pick<Order, 'unit' | 'currency' | 'for_hire' | 'days'>,
  terms: { quantity: string; price_per_unit: string },
  t: Translate,
): string {
  const text = t('orders.terms', {
    quantity: quantityText(terms.quantity, order.for_hire ? 'piece' : order.unit, t),
    price: priceText({ price_per_unit: terms.price_per_unit, unit: order.unit, currency: order.currency }, t),
  })
  if (!order.for_hire || !order.days) return text
  return t(order.days === 1 ? 'orders.forDays.one' : 'orders.forDays.many', { terms: text, count: order.days })
}
