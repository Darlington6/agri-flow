import { Image } from 'expo-image'
import { router } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'

import { Text } from '@/components/text'
import { useI18n } from '@/i18n'
import type { Listing, ListingMedia } from '@/market/types'
import { radius, space, usePalette } from '@/theme'

import { amountText, dateText, priceText, topicText } from './format'

/** A photo, a video's tile, or the "no photo yet" placeholder. Fills its box. */
export function MediaTile({ item, label }: { item: ListingMedia | undefined; label: string }) {
  const { t } = useI18n()
  const palette = usePalette()
  if (!item) {
    return (
      <View style={[styles.fill, styles.center, { backgroundColor: palette.canvas }]}>
        <Text variant="caption" color="accent">
          {t('market.noPhoto')}
        </Text>
      </View>
    )
  }
  if (item.kind === 'video') {
    // Nothing downloads until someone opens the listing and presses play.
    return (
      <View style={[styles.fill, styles.center, styles.video]} aria-label={label}>
        <Text style={styles.play}>▶</Text>
      </View>
    )
  }
  return (
    <Image
      source={{ uri: item.url }}
      style={styles.fill}
      contentFit="cover"
      transition={150}
      recyclingKey={String(item.id)}
      accessibilityLabel={label}
    />
  )
}

export function ListingCard({ listing, width }: { listing: Listing; width: number }) {
  const { t } = useI18n()
  const palette = usePalette()
  const photos = listing.media.filter((m) => m.kind === 'image').length
  const videos = listing.media.length - photos
  return (
    <Pressable
      role="link"
      accessibilityLabel={`${listing.title}, ${priceText(listing, t)}`}
      onPress={() => router.push(`/marketplace/${listing.id}`)}
      style={({ pressed }) => [
        styles.card,
        { width, borderColor: palette.border, backgroundColor: pressed ? palette.canvas : palette.surface },
      ]}
    >
      <View style={styles.cover}>
        <MediaTile item={listing.media[0]} label={listing.title} />
        {listing.status !== 'available' ? (
          <View style={[styles.badge, styles.topLeft, { backgroundColor: palette.surface }]}>
            <Text variant="caption" color={listing.status === 'reserved' ? 'warn' : 'muted'}>
              {t(`market.status.${listing.status}`)}
            </Text>
          </View>
        ) : null}
        {listing.media.length ? (
          <View style={[styles.badge, styles.bottomRight, styles.dark]}>
            <Text variant="caption" style={styles.onDark}>
              {[
                photos ? (photos === 1 ? t('market.photos.one') : t('market.photos.many', { count: photos })) : '',
                videos ? `▶ ${t('market.video')}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text variant="caption" color="muted">
          {topicText(listing, t)}
        </Text>
        <Text variant="label" numberOfLines={2} style={{ color: palette.heading }}>
          {listing.title}
        </Text>
        <Text variant="button">
          {priceText(listing, t)}
          {listing.negotiable ? <Text variant="caption" color="muted">{`  ${t('market.negotiable')}`}</Text> : null}
        </Text>
        <Text variant="caption" color="muted">
          {listing.for_hire
            ? t('market.toHire', { quantity: amountText(listing, t) })
            : t('market.available', { quantity: amountText(listing, t) })}
        </Text>
        <View style={styles.footer}>
          <Text variant="caption" color="muted" numberOfLines={1} style={styles.flex}>
            {listing.district}
          </Text>
          <Text variant="caption" color="muted">
            {dateText(listing.created_at)}
          </Text>
        </View>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden' },
  cover: { aspectRatio: 4 / 3, width: '100%' },
  fill: { width: '100%', height: '100%' },
  center: { alignItems: 'center', justifyContent: 'center' },
  video: { backgroundColor: '#1d2a22' },
  play: { color: '#ffffff', fontSize: 32 },
  badge: { position: 'absolute', borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
  topLeft: { top: space.sm, left: space.sm },
  bottomRight: { bottom: space.sm, right: space.sm },
  dark: { backgroundColor: 'rgba(0,0,0,0.6)' },
  onDark: { color: '#ffffff' },
  body: { padding: space.md, gap: space.xs },
  footer: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm, paddingTop: space.xs },
  flex: { flex: 1 },
})
