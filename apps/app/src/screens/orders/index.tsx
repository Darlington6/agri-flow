import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { Message } from '@/components/message'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { TopBar } from '@/components/top-bar'
import { useI18n } from '@/i18n'
import { formatMoney } from '@/market/listings'
import type { Order, OrderSide } from '@/market/types'
import { radius, space, usePalette } from '@/theme'
import { useIsTabRoot } from '@/navigation/use-tabs'

import { messageFor } from '../harvests/parts'
import { dateText, termsText } from '../marketplace/format'
import { StatusBadge, TurnBadge } from './parts'

type Tab = 'buying' | 'selling'
const SIDE: Record<Tab, OrderSide> = { buying: 'buyer', selling: 'seller' }

/**
 * Orders, as on the web (/orders): what the viewer has ordered, and for
 * farmers and cooperatives the orders on their listings, the ones waiting
 * on them first (the API sorts them).
 */
export function Orders({ side }: { side?: Tab }) {
  const { t } = useI18n()
  const tabRoot = useIsTabRoot()
  const palette = usePalette()
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [canSell, setCanSell] = useState(false)
  const [tab, setTab] = useState<Tab | null>(side ?? null)
  const [error, setError] = useState<string | null>(null)

  // Reloads on coming back from an order, so its new status shows.
  useFocusEffect(
    useCallback(() => {
      let current = true
      api
        .getOrders()
        .then((result) => {
          if (!current) return
          setError(null)
          setOrders(result.orders)
          setCanSell(result.can_sell)
          setTab((now) => now ?? (result.can_sell ? 'selling' : 'buying'))
        })
        .catch((err) => current && setError(messageFor(err, t, t('orders.loadFailed'))))
      return () => {
        current = false
      }
    }, [t]),
  )

  const shown = tab ? (orders ?? []).filter((o) => o.side === SIDE[tab]) : []
  const waiting = (key: Tab) => (orders ?? []).filter((o) => o.side === SIDE[key] && o.turn === SIDE[key]).length
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'))

  return (
    <Screen wide header={tabRoot ? <TopBar /> : <BackLink label={t('common.back')} onPress={back} />}>
      <Text variant="title">{t('orders.title')}</Text>
      <Text color="muted">{t('orders.subtitle')}</Text>

      {canSell ? (
        <View style={styles.tabs}>
          {(['buying', 'selling'] as Tab[]).map((key) => {
            const on = tab === key
            const count = waiting(key)
            return (
              <Pressable
                key={key}
                role="radio"
                aria-checked={on}
                onPress={() => setTab(key)}
                style={[
                  styles.tab,
                  {
                    borderColor: on ? palette.link : palette.border,
                    backgroundColor: on ? palette.canvas : palette.surface,
                  },
                ]}
              >
                <Text variant="label" style={{ color: on ? palette.link : palette.text }}>
                  {t(`orders.${key}`)}
                </Text>
                {count ? (
                  <Text variant="caption" color="muted">
                    {t('orders.toAnswer', { count })}
                  </Text>
                ) : null}
              </Pressable>
            )
          })}
        </View>
      ) : null}

      {error ? <Message tone="risk">{error}</Message> : null}
      {!orders && !error ? <Text color="muted">{t('common.loading')}</Text> : null}

      {shown.map((order) => (
        <OrderCard key={order.id} order={order} />
      ))}

      {orders && tab && shown.length === 0 ? (
        <View style={[styles.empty, { borderColor: palette.border }]}>
          <Text variant="label">{t(`orders.empty.${tab}.title`)}</Text>
          <Text variant="small" color="muted" style={styles.center}>
            {t(`orders.empty.${tab}.body`)}
          </Text>
          <Button variant="secondary" label={t('orders.toMarketplace')} onPress={() => router.push('/marketplace')} />
        </View>
      ) : null}
    </Screen>
  )
}

function OrderCard({ order }: { order: Order }) {
  const { t } = useI18n()
  const palette = usePalette()
  const terms = order.counter ?? order
  const other =
    order.side === 'buyer' ? t('orders.from', { name: order.seller_name }) : t('orders.for', { name: order.buyer_name })
  return (
    <Pressable
      role="link"
      accessibilityLabel={`${order.listing_title}. ${t(`orders.status.${order.status}`)}. ${other}`}
      onPress={() => router.push(`/orders/${order.id}`)}
      style={({ pressed }) => [
        styles.card,
        { borderColor: palette.border, backgroundColor: pressed ? palette.canvas : palette.surface },
      ]}
    >
      <View style={styles.badges}>
        <StatusBadge status={order.status} />
        {order.turn && order.turn === order.side ? <TurnBadge /> : null}
        <Text variant="caption" color="muted">
          {`${t('orders.number', { id: order.id })} · ${dateText(order.updated_at)}`}
        </Text>
      </View>
      <Text variant="label" numberOfLines={2}>
        {order.listing_title}
      </Text>
      <Text variant="small" color="muted">
        {other}
      </Text>
      <Text variant="small">{`${termsText(order, terms, t)} · ${formatMoney(terms.total, order.currency)}`}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.xs },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  empty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.lg,
    padding: space.xl,
    alignItems: 'center',
    gap: space.sm,
  },
  center: { textAlign: 'center' },
})
