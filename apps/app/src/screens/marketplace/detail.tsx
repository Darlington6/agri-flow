import { router } from 'expo-router'
import { useVideoPlayer, VideoView } from 'expo-video'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'

import * as api from '@/auth/api'
import { BackLink } from '@/components/back-link'
import { Button } from '@/components/button'
import { Checkbox } from '@/components/checkbox'
import { DateField } from '@/components/date-field'
import { Message } from '@/components/message'
import { Screen } from '@/components/screen'
import { Text } from '@/components/text'
import { TextField } from '@/components/text-field'
import { useI18n } from '@/i18n'
import { formatMoney } from '@/market/listings'
import type {
  Listing,
  ListingCategory,
  ListingInterest,
  ListingMedia,
  ListingStatus,
  OrderHandover,
} from '@/market/types'
import { radius, space, usePalette } from '@/theme'

import { messageFor } from '../harvests/parts'
import { MediaTile } from './card'
import { amountText, dateText, priceText, quantityText, unitName } from './format'

export function ListingDetail({ id, photos }: { id: number; photos?: 'failed' | 'off' }) {
  const { t } = useI18n()
  const [listing, setListing] = useState<Listing | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .getListing(id)
      .then(setListing)
      .catch((err) => setError(messageFor(err, t, t('market.detail.missing'))))
  }, [id, t])
  useEffect(load, [load])

  const back = () => (router.canGoBack() ? router.back() : router.replace('/marketplace'))
  return (
    <Screen wide header={<BackLink label={t('market.detail.back')} onPress={back} />}>
      {photos ? (
        <Message tone="risk">{t(photos === 'off' ? 'market.form.noUploads' : 'market.form.uploadFailed')}</Message>
      ) : null}
      {error ? <Message tone="risk">{error}</Message> : null}
      {!listing && !error ? <Text color="muted">{t('common.loading')}</Text> : null}
      {listing ? <Body listing={listing} onChange={setListing} /> : null}
    </Screen>
  )
}

function Body({ listing, onChange }: { listing: Listing; onChange: (listing: Listing) => void }) {
  const { t } = useI18n()
  const palette = usePalette()
  return (
    <View style={styles.columns}>
      <View style={styles.gallery}>
        <Gallery media={listing.media} title={listing.title} category={listing.category} />
      </View>
      <View style={styles.side}>
        <View style={styles.badges}>
          <Badge label={t(`market.status.${listing.status}`)} />
          <Badge label={t(`market.category.${listing.category}`)} />
          {listing.for_hire ? <Badge label={t('market.forHire')} /> : null}
        </View>
        <Text variant="heading">{listing.title}</Text>
        <Text variant="heading" style={{ color: palette.accent }}>
          {priceText(listing, t)}
          {listing.negotiable ? <Text variant="small" color="muted">{`  ${t('market.negotiable')}`}</Text> : null}
        </Text>

        <Card>
          {listing.other_kind ? <Row label={t('market.category.other')} value={listing.other_kind} /> : null}
          {listing.crop_label ? <Row label={t('market.detail.crop')} value={listing.crop_label} /> : null}
          {listing.grade ? (
            <Row label={t('market.detail.grade')} value={t('market.grade', { grade: listing.grade })} />
          ) : null}
          <Row
            label={listing.for_hire ? t('market.detail.toHire') : t('market.detail.available')}
            value={
              listing.available_from
                ? t('market.detail.from', { quantity: amountText(listing, t), date: dateText(listing.available_from) })
                : amountText(listing, t)
            }
          />
          <Row label={t('market.detail.where')} value={`${listing.district}, ${listing.region}`} />
          <Row label={t('market.detail.posted')} value={dateText(listing.created_at)} />
          {listing.description ? <Text variant="small">{listing.description}</Text> : null}
        </Card>

        <Card>
          <Text variant="caption" color="muted">
            {t(`market.detail.seller.${listing.seller_kind}`)}
          </Text>
          <Text variant="label">{listing.seller_name}</Text>
        </Card>

        {listing.is_mine ? (
          <SellerControls listing={listing} onChange={onChange} />
        ) : listing.status === 'sold' ? (
          <Text color="muted">{t('market.detail.sold')}</Text>
        ) : (
          <BuyPanel listing={listing} onChange={onChange} />
        )}
      </View>
    </View>
  )
}

function Gallery({ media, title, category }: { media: ListingMedia[]; title: string; category: ListingCategory }) {
  const { t } = useI18n()
  const palette = usePalette()
  const [shown, setShown] = useState(0)
  const current = media[Math.min(shown, Math.max(media.length - 1, 0))]
  return (
    <View style={styles.galleryStack}>
      <View style={[styles.frame, { borderColor: palette.border }]}>
        {current?.kind === 'video' ? (
          <Video key={current.url} url={current.url} />
        ) : (
          <MediaTile item={current} label={title} category={category} />
        )}
      </View>
      {media.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
          {media.map((m, index) => (
            <Pressable
              key={m.id}
              role="button"
              aria-selected={index === shown}
              accessibilityLabel={
                m.kind === 'video'
                  ? t('market.detail.videoOf', { index: index + 1, count: media.length })
                  : t('market.detail.photo', { index: index + 1, count: media.length })
              }
              onPress={() => setShown(index)}
              style={[styles.thumb, { borderColor: index === shown ? palette.link : 'transparent' }]}
            >
              <MediaTile item={m} label="" />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  )
}

/** Plays only when pressed: nothing downloads until then. */
function Video({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false
  })
  return <VideoView player={player} style={styles.fill} nativeControls contentFit="contain" />
}

function SellerControls({ listing, onChange }: { listing: Listing; onChange: (listing: Listing) => void }) {
  const { t } = useI18n()
  const [interests, setInterests] = useState<ListingInterest[] | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .getInterests(listing.id)
      .then(setInterests)
      .catch(() => setInterests([]))
  }, [listing.id])

  async function act(work: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (err) {
      setError(messageFor(err, t, t('common.failed')))
    } finally {
      setBusy(false)
    }
  }

  const next = (['available', 'reserved', 'sold'] as ListingStatus[]).filter((s) => s !== listing.status)
  return (
    <>
      <Card>
        <Text variant="small">
          {listing.interest_count === 1
            ? t('market.mine.body.one')
            : t('market.mine.body.many', { count: listing.interest_count })}
        </Text>
        {listing.open_orders ? (
          <>
            <Text variant="small">
              {listing.open_orders === 1
                ? t('orders.mine.open.one')
                : t('orders.mine.open.many', { count: listing.open_orders })}
            </Text>
            <Button label={t('orders.mine.see')} onPress={() => router.push('/orders?side=selling')} />
          </>
        ) : null}
        <Button
          variant={listing.open_orders ? 'secondary' : 'primary'}
          label={t('market.mine.edit')}
          onPress={() => router.push(`/marketplace/${listing.id}/edit`)}
        />
        {next.map((status) => (
          <Button
            key={status}
            variant="secondary"
            disabled={busy}
            label={t(`market.mine.mark.${status}`)}
            onPress={() => act(async () => onChange(await api.updateListing(listing.id, { status })))}
          />
        ))}
        {deleting ? (
          <View style={styles.confirm}>
            <Message tone="risk">{t('market.mine.deleteAsk')}</Message>
            <Button
              label={t('market.mine.deleteYes')}
              busy={busy}
              onPress={() =>
                act(async () => {
                  await api.deleteListing(listing.id)
                  router.replace('/marketplace')
                })
              }
            />
            <Button variant="secondary" label={t('market.mine.deleteNo')} onPress={() => setDeleting(false)} />
          </View>
        ) : (
          <Button variant="secondary" label={t('market.mine.delete')} onPress={() => setDeleting(true)} />
        )}
        {error ? <Message tone="risk">{error}</Message> : null}
      </Card>
      <Card>
        <Text variant="label">
          {t('market.mine.interested', { count: interests?.length ?? listing.interest_count })}
        </Text>
        {interests?.length === 0 ? (
          <Text variant="small" color="muted">
            {t('market.mine.nobody')}
          </Text>
        ) : null}
        {interests?.map((i) => (
          <View key={i.id} style={styles.interest}>
            <Text variant="label">{i.name}</Text>
            {i.quantity ? (
              <Text variant="small">
                {t('market.mine.wouldLike', {
                  quantity: quantityText(i.quantity, listing.for_hire ? 'piece' : listing.unit, t),
                })}
              </Text>
            ) : null}
            {i.message ? <Text variant="small" color="muted">{`“${i.message}”`}</Text> : null}
            <Text variant="caption" color="muted">
              {dateText(i.updated_at)}
            </Text>
          </View>
        ))}
      </Card>
    </>
  )
}

/** What a buyer sees: their open order, or the form to place one (or just ask). */
function BuyPanel({ listing, onChange }: { listing: Listing; onChange: (listing: Listing) => void }) {
  const { t } = useI18n()
  const [asking, setAsking] = useState(false)
  if (listing.my_order) {
    return (
      <Card>
        <Text variant="small">{t('orders.form.have')}</Text>
        <Button label={t('orders.form.see')} onPress={() => router.push(`/orders/${listing.my_order}`)} />
      </Card>
    )
  }
  if (listing.status === 'reserved') {
    return (
      <>
        <Text variant="small" color="muted">
          {t('orders.form.reserved')}
        </Text>
        <InterestForm listing={listing} onChange={onChange} />
      </>
    )
  }
  return (
    <>
      <OrderForm listing={listing} />
      {asking || listing.my_interest ? (
        <InterestForm listing={listing} onChange={onChange} />
      ) : (
        <Button variant="secondary" label={t('orders.form.question')} onPress={() => setAsking(true)} />
      )}
    </>
  )
}

function OrderForm({ listing }: { listing: Listing }) {
  const { t } = useI18n()
  const [quantity, setQuantity] = useState('')
  const [days, setDays] = useState('1')
  const [price, setPrice] = useState(String(Number(listing.price_per_unit)))
  const [handover, setHandover] = useState<OrderHandover>('collect')
  const [handoverOn, setHandoverOn] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const number = (value: string) => Number(value.replace(',', '.'))
  const unit = listing.for_hire ? 'piece' : listing.unit
  const max = amountText(listing, t)
  const amount = number(quantity)
  const tooMuch = amount > Number(listing.quantity)
  const perUnit = listing.negotiable ? number(price) : Number(listing.price_per_unit)
  const total = (amount || 0) * (perUnit || 0) * (listing.for_hire ? number(days) || 0 : 1)

  async function place() {
    if (!(amount > 0) || tooMuch) return
    setBusy(true)
    setError(null)
    try {
      const order = await api.placeOrder({
        listing: listing.id,
        quantity: String(amount),
        ...(listing.negotiable ? { price_per_unit: String(perUnit) } : {}),
        ...(listing.for_hire ? { days: Math.max(1, Math.round(number(days))) } : {}),
        handover,
        handover_on: handoverOn || null,
        note: note.trim(),
      })
      router.push(`/orders/${order.id}`)
    } catch (err) {
      setError(messageFor(err, t, t('common.failed')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <Text variant="label">{t('orders.form.title')}</Text>
      <TextField
        label={t('orders.form.quantity', { unit: unitName(unit, false, t), max })}
        keyboardType="decimal-pad"
        value={quantity}
        onChangeText={setQuantity}
        error={tooMuch ? t('orders.form.tooMuch', { max }) : null}
      />
      {listing.for_hire ? (
        <TextField label={t('orders.form.days')} keyboardType="number-pad" value={days} onChangeText={setDays} />
      ) : null}
      {listing.negotiable ? (
        <TextField
          label={t('orders.form.offer', { unit: unitName(listing.unit, true, t), currency: listing.currency })}
          keyboardType="decimal-pad"
          value={price}
          onChangeText={setPrice}
        />
      ) : null}
      <Text variant="label">{t('orders.form.handover')}</Text>
      {(['collect', 'deliver'] as OrderHandover[]).map((h) => (
        <Checkbox key={h} checked={handover === h} onChange={() => setHandover(h)} label={t(`orders.form.${h}`)}>
          <Text variant="label">{t(`orders.form.${h}`)}</Text>
          <Text variant="small" color="muted">
            {t(`orders.form.${h}Hint`)}
          </Text>
        </Checkbox>
      ))}
      <DateField label={t('orders.form.when')} value={handoverOn} onChange={setHandoverOn} future />
      <TextField
        label={t('orders.form.note')}
        placeholder={t('orders.form.notePlaceholder')}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={500}
      />
      <Text variant="label">
        {t(listing.negotiable ? 'orders.form.offerTotal' : 'orders.form.total', {
          total: formatMoney(Number.isFinite(total) ? total : 0, listing.currency),
        })}
      </Text>
      <Text variant="caption" color="muted">
        {t('orders.form.payNote')}
      </Text>
      {error ? <Message tone="risk">{error}</Message> : null}
      <Button label={t('orders.form.place')} busy={busy} disabled={!(amount > 0) || tooMuch} onPress={place} />
    </Card>
  )
}

function InterestForm({ listing, onChange }: { listing: Listing; onChange: (listing: Listing) => void }) {
  const { t } = useI18n()
  const mine = listing.my_interest
  const [editing, setEditing] = useState(!mine)
  const [quantity, setQuantity] = useState(mine?.quantity ? String(Number(mine.quantity)) : '')
  const [message, setMessage] = useState(mine?.message ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (mine && !editing) {
    return (
      <Card>
        <Message tone="good">{t('market.interest.sent', { seller: listing.seller_name })}</Message>
        <Button variant="secondary" label={t('market.interest.update')} onPress={() => setEditing(true)} />
      </Card>
    )
  }

  async function send() {
    setBusy(true)
    setError(null)
    try {
      const amount = Number(quantity.replace(',', '.'))
      const interest = await api.sendInterest(listing.id, {
        quantity: quantity.trim() && amount > 0 ? String(amount) : null,
        message: message.trim(),
      })
      onChange({ ...listing, my_interest: interest, interest_count: listing.interest_count + (mine ? 0 : 1) })
      setEditing(false)
    } catch (err) {
      setError(messageFor(err, t, t('common.failed')))
    } finally {
      setBusy(false)
    }
  }

  const unit = listing.for_hire ? 'piece' : listing.unit
  return (
    <Card>
      <Text variant="label">{t('market.interest.title')}</Text>
      <TextField
        label={t('market.interest.quantity', { unit: unitName(unit, false, t) })}
        keyboardType="decimal-pad"
        value={quantity}
        onChangeText={setQuantity}
      />
      <TextField
        label={t('market.interest.message')}
        placeholder={t('market.interest.placeholder')}
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={500}
      />
      {error ? <Message tone="risk">{error}</Message> : null}
      <Button label={t('market.interest.send')} busy={busy} onPress={send} />
    </Card>
  )
}

function Card({ children }: { children: React.ReactNode }) {
  const palette = usePalette()
  return (
    <View style={[styles.card, { borderColor: palette.border, backgroundColor: palette.surface }]}>{children}</View>
  )
}

function Row({ label, value }: { label: string; value: string }) {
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

function Badge({ label }: { label: string }) {
  const palette = usePalette()
  return (
    <View style={[styles.badge, { backgroundColor: palette.canvas, borderColor: palette.border }]}>
      <Text variant="caption">{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  // Side by side on wide screens, stacked on phones.
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  gallery: { flexGrow: 3, flexBasis: 320 },
  side: { flexGrow: 2, flexBasis: 300, gap: space.md },
  galleryStack: { gap: space.sm },
  frame: { aspectRatio: 4 / 3, borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
  thumbs: { gap: space.sm },
  thumb: { width: 80, height: 64, borderWidth: 2, borderRadius: radius.md, overflow: 'hidden' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  badge: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  rowLabel: { width: 96 },
  flex: { flex: 1 },
  confirm: { gap: space.sm },
  interest: { gap: 2, paddingTop: space.sm },
})
