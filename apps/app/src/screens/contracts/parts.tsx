import { StyleSheet, View } from 'react-native'

import { Text } from '@/components/text'
import type { Contract, ContractStatus, Post, SupplierKind } from '@/contracts/types'
import { type Translate, useI18n } from '@/i18n'
import { formatMoney } from '@/market/listings'
import type { Profile } from '@/onboarding'
import { radius, space, usePalette } from '@/theme'

import { priceText, quantityText } from '../marketplace/format'

const TONE: Record<ContractStatus, 'info' | 'warn' | 'good' | 'risk' | 'muted'> = {
  offered: 'info',
  signing: 'warn',
  active: 'good',
  completed: 'muted',
  declined: 'risk',
  withdrawn: 'muted',
  cancelled: 'muted',
}

export function ContractBadge({ status }: { status: ContractStatus }) {
  const { t } = useI18n()
  const palette = usePalette()
  const color = palette[TONE[status]]
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text variant="caption" style={{ color }}>
        {t(`contracts.status.${status}`)}
      </Text>
    </View>
  )
}

/** "Irish potatoes · Grade A". */
export function cropText(item: Pick<Post, 'crop_label' | 'crop' | 'grade'>, t: Translate): string {
  return [item.crop_label || item.crop, item.grade ? t('market.grade', { grade: item.grade }) : '']
    .filter(Boolean)
    .join(' · ')
}

/** "20 tonnes at RWF 380,000 / tonne". */
export function termsOf(item: Pick<Post, 'quantity' | 'unit' | 'price_per_unit' | 'currency'>, t: Translate) {
  return t('orders.terms', { quantity: quantityText(item.quantity, item.unit, t), price: priceText(item, t) })
}

/** How much of a post is still free for offers. */
export function leftOf(post: Pick<Post, 'quantity' | 'taken'>): number {
  return Math.max(0, Math.round((Number(post.quantity) - Number(post.taken)) * 100) / 100)
}

export function valueText(contract: Pick<Contract, 'value' | 'currency'>): string {
  return formatMoney(contract.value, contract.currency)
}

/** Whoever posted: the other side from whoever offered. */
export function posterOf(contract: Pick<Contract, 'offered_by'>) {
  return contract.offered_by === 'supplier' ? 'buyer' : 'supplier'
}

/** What the viewer can do on contracts, from their roles. */
export function abilitiesOf(profiles: Profile[]) {
  const kinds: SupplierKind[] = []
  if (profiles.some((p) => p.role === 'cooperative')) kinds.push('cooperative')
  if (profiles.some((p) => p.role === 'farmer')) kinds.push('farmer')
  return { canBuy: profiles.some((p) => p.role === 'buyer'), supplierKinds: kinds }
}

/** The other side's name, from the viewer's side. */
export function otherName(contract: Contract): string {
  return contract.side === 'buyer' ? contract.supplier_name : contract.buyer_name
}

const styles = StyleSheet.create({
  badge: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
})
