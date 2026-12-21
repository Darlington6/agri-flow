import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

import { Text } from '@/components/text'
import { useI18n } from '@/i18n'
import type { OrderStatus } from '@/market/types'
import { radius, space, usePalette } from '@/theme'

const TONE: Record<OrderStatus, 'info' | 'warn' | 'good' | 'risk' | 'muted'> = {
  placed: 'info',
  countered: 'warn',
  accepted: 'good',
  completed: 'muted',
  declined: 'risk',
  cancelled: 'muted',
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useI18n()
  const palette = usePalette()
  const color = palette[TONE[status]]
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text variant="caption" style={{ color }}>
        {t(`orders.status.${status}`)}
      </Text>
    </View>
  )
}

export function TurnBadge() {
  const { t } = useI18n()
  const palette = usePalette()
  return (
    <View style={[styles.badge, { borderColor: palette.warn, backgroundColor: palette.canvas }]}>
      <Text variant="caption" style={{ color: palette.warn }}>
        {t('orders.yourTurn')}
      </Text>
    </View>
  )
}

export function Card({ children }: { children: ReactNode }) {
  const palette = usePalette()
  return (
    <View style={[styles.card, { borderColor: palette.border, backgroundColor: palette.surface }]}>{children}</View>
  )
}

export function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text variant="small" color="muted" style={styles.rowLabel}>
        {label}
      </Text>
      <Text variant="small" style={styles.flex}>
        {value}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  rowLabel: { width: 96 },
  flex: { flex: 1 },
})
