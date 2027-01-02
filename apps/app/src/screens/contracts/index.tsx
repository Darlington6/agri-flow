import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { ChoiceField } from '@/components/choice-field'
import { Message } from '@/components/message'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { TopBar } from '@/components/top-bar'
import type { Contract, Post, PostSide } from '@/contracts/types'
import { useI18n } from '@/i18n'
import { radius, space, usePalette } from '@/theme'
import { useIsTabRoot } from '@/navigation/use-tabs'

import { messageFor } from '../harvests/parts'
import { dateText, quantityText } from '../marketplace/format'
import { TurnBadge } from '../orders/parts'
import { ContractBadge, cropText, leftOf, otherName, termsOf, valueText } from './parts'

export type ContractsTab = 'mine' | PostSide
const TABS: ContractsTab[] = ['mine', 'buy', 'sell']

/**
 * Contracts, as on the web (/contracts): the viewer's contracts and posts,
 * and what others are looking to buy or to sell, to offer on. A contract
 * is a commitment for later, signed by both sides and delivered over time.
 */
export function Contracts({ tab: initial }: { tab?: ContractsTab }) {
  const { t } = useI18n()
  const tabRoot = useIsTabRoot()
  const palette = usePalette()
  const [tab, setTab] = useState<ContractsTab>(initial ?? 'mine')
  const [contracts, setContracts] = useState<Contract[] | null>(null)
  const [mine, setMine] = useState<Post[]>([])
  const [posts, setPosts] = useState<Record<PostSide, Post[] | null>>({ buy: null, sell: null })
  const [can, setCan] = useState({ buy: false, sell: false })
  const [crop, setCrop] = useState('')
  const [error, setError] = useState<string | null>(null)

  // Reloads on coming back from a contract or post, so changes show.
  useFocusEffect(
    useCallback(() => {
      let current = true
      const failed = (err: unknown) => current && setError(messageFor(err, t, t('contracts.loadFailed')))
      if (tab === 'mine') {
        Promise.all([api.getContracts(), api.getPosts({ mine: true })])
          .then(([result, own]) => {
            if (!current) return
            setError(null)
            setContracts(result.contracts)
            setMine(own.posts)
            setCan({ buy: result.can_buy, sell: result.can_sell })
          })
          .catch(failed)
      } else {
        api
          .getPosts({ side: tab })
          .then((result) => {
            if (!current) return
            setError(null)
            setPosts((p) => ({ ...p, [tab]: result.posts }))
            setCan({ buy: result.can_buy, sell: result.can_sell })
          })
          .catch(failed)
      }
      return () => {
        current = false
      }
    }, [t, tab]),
  )

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'))
  const list = tab === 'mine' ? null : posts[tab]
  const crops = list ? [...new Map(list.map((p) => [p.crop, p.crop_label || p.crop])).entries()] : []
  const shown = list?.filter((p) => !crop || p.crop === crop) ?? []
  const loading = !error && (tab === 'mine' ? !contracts : !list)

  return (
    <Screen wide header={tabRoot ? <TopBar /> : <BackLink label={t('common.back')} onPress={back} />}>
      <Text variant="title">{t('contracts.title')}</Text>
      <Text color="muted">{t('contracts.subtitle')}</Text>

      <View style={styles.row}>
        {can.buy ? (
          <Button label={t('contracts.postBuy')} onPress={() => router.push('/contracts/posts/new?side=buy')} />
        ) : null}
        {can.sell ? (
          <Button
            variant={can.buy ? 'secondary' : 'primary'}
            label={t('contracts.postSell')}
            onPress={() => router.push('/contracts/posts/new?side=sell')}
          />
        ) : null}
      </View>

      <View style={styles.row} role="radiogroup">
        {TABS.map((key) => {
          const on = tab === key
          return (
            <Pressable
              key={key}
              role="radio"
              aria-checked={on}
              onPress={() => {
                setTab(key)
                setCrop('')
              }}
              style={[
                styles.tab,
                {
                  borderColor: on ? palette.link : palette.border,
                  backgroundColor: on ? palette.canvas : palette.surface,
                },
              ]}
            >
              <Text variant="label" style={{ color: on ? palette.link : palette.text }}>
                {t(`contracts.tab.${key}`)}
              </Text>
            </Pressable>
          )
        })}
      </View>

      {error ? <Message tone="risk">{error}</Message> : null}
      {loading ? <Text color="muted">{t('common.loading')}</Text> : null}

      {tab === 'mine' && contracts ? (
        <>
          {contracts.map((c) => (
            <ContractCard key={c.id} contract={c} />
          ))}
          {contracts.length === 0 ? (
            <View style={[styles.empty, { borderColor: palette.border }]}>
              <Text variant="label">{t('contracts.empty.mine.title')}</Text>
              <Text variant="small" color="muted" style={styles.center}>
                {t('contracts.empty.mine.body')}
              </Text>
            </View>
          ) : null}
          {mine.length ? <Text variant="heading">{t('contracts.yourPosts')}</Text> : null}
          {mine.map((p) => (
            <PostCard key={p.id} post={p} />
          ))}
        </>
      ) : null}

      {list ? (
        <>
          {crops.length > 1 ? (
            <ChoiceField
              label={t('contracts.crop')}
              choices={[
                { value: '', label: t('contracts.allCrops') },
                ...crops.map(([value, label]) => ({ value, label })),
              ]}
              value={crop}
              onChange={setCrop}
            />
          ) : null}
          {shown.map((p) => (
            <PostCard key={p.id} post={p} />
          ))}
          {shown.length === 0 ? (
            <View style={[styles.empty, { borderColor: palette.border }]}>
              <Text variant="label">{t(`contracts.empty.${tab as PostSide}.title`)}</Text>
              <Text variant="small" color="muted" style={styles.center}>
                {t(`contracts.empty.${tab as PostSide}.body`)}
              </Text>
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  )
}

function ContractCard({ contract }: { contract: Contract }) {
  const { t } = useI18n()
  const palette = usePalette()
  const other =
    contract.side === 'member'
      ? t('contracts.memberOf', { name: contract.supplier_name })
      : t(contract.side === 'buyer' ? 'contracts.from' : 'contracts.for', { name: otherName(contract) })
  const share = contract.side === 'member' ? contract.shares[0] : null
  return (
    <Pressable
      role="link"
      accessibilityLabel={`${cropText(contract, t)}. ${t(`contracts.status.${contract.status}`)}. ${other}`}
      onPress={() => router.push(`/contracts/${contract.id}`)}
      style={({ pressed }) => [
        styles.card,
        { borderColor: palette.border, backgroundColor: pressed ? palette.canvas : palette.surface },
      ]}
    >
      <View style={styles.badges}>
        <ContractBadge status={contract.status} />
        {contract.turn && contract.turn === contract.side ? <TurnBadge /> : null}
        <Text variant="caption" color="muted">
          {`${t('contracts.number', { id: contract.id })} · ${t('contracts.by', { date: dateText(contract.deliver_by) })}`}
        </Text>
      </View>
      <Text variant="label">{cropText(contract, t)}</Text>
      <Text variant="small" color="muted">
        {other}
      </Text>
      <Text variant="small">
        {share
          ? t('contracts.yourShare', { amount: quantityText(share.quantity, contract.unit, t) })
          : `${termsOf(contract, t)} · ${valueText(contract)}`}
      </Text>
    </Pressable>
  )
}

function PostCard({ post }: { post: Post }) {
  const { t } = useI18n()
  const palette = usePalette()
  const left = leftOf(post)
  return (
    <Pressable
      role="link"
      accessibilityLabel={`${t(`contracts.side.${post.side}`)}: ${cropText(post, t)}. ${post.owner_name}`}
      onPress={() => router.push(`/contracts/posts/${post.id}`)}
      style={({ pressed }) => [
        styles.card,
        { borderColor: palette.border, backgroundColor: pressed ? palette.canvas : palette.surface },
      ]}
    >
      <View style={styles.badges}>
        <Text variant="caption" color={post.side === 'buy' ? 'info' : 'good'}>
          {t(`contracts.side.${post.side}`)}
        </Text>
        {post.offers_waiting ? <TurnBadge /> : null}
        {post.status === 'closed' ? (
          <Text variant="caption" color="muted">
            {t('contracts.closed')}
          </Text>
        ) : null}
      </View>
      <Text variant="label">{cropText(post, t)}</Text>
      <Text variant="small" color="muted">
        {`${post.owner_name} · ${post.region}`}
      </Text>
      <Text variant="small">{termsOf(post, t)}</Text>
      <Text variant="caption" color="muted">
        {[
          t('contracts.by', { date: dateText(post.deliver_by) }),
          Number(post.taken) > 0 ? t('contracts.left', { amount: quantityText(left, post.unit, t) }) : '',
          post.offers_waiting ? t('contracts.offersWaiting', { count: post.offers_waiting }) : '',
          post.my_contract ? t('contracts.youOffered') : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tab: {
    justifyContent: 'center',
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
