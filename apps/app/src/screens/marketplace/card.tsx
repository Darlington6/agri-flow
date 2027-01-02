import { Image } from 'expo-image'
import { router } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'

import { Icon } from '@/components/icon'
import type { IconName } from '@/components/icon-names'
import { Text } from '@/components/text'
import { useI18n } from '@/i18n'
import type { Listing, ListingCategory, ListingMedia } from '@/market/types'
import { fonts, radius, space, usePalette } from '@/theme'

import { amountText, dateText, priceText, topicText } from './format'

/** The web demo's category icons. */
export const CATEGORY_ICON: Record<ListingCategory | 'all', IconName> = {
  all: 'grid',
  produce: 'produce',
  inputs: 'production',
  equipment: 'tractor',
  residue: 'recycle',
  other: 'package',
}

/** A photo, a video's tile, or the "no photo yet" placeholder. Fills its box. */
export function MediaTile({
  item,
  label,
  category,
}: {
  item: ListingMedia | undefined
  label: string
  category?: ListingCategory
}) {
  const { t } = useI18n()
  const palette = usePalette()
  if (!item) {
    return (
      <View style={[styles.fill, styles.center, styles.placeholder, { backgroundColor: `${palette.link}1a` }]}>
        {category ? <Icon name={CATEGORY_ICON[category]} size={32} color={palette.link} /> : null}
        <Text variant="caption" color="link" style={styles.medium}>
          {t('market.noPhoto')}
        </Text>
      </View>
    )
  }
  if (item.kind === 'video') {
    // Nothing downloads until someone opens the listing and presses play.
    return (
      <View style={[styles.fill, styles.center, styles.video]} aria-label={label}>
        <Icon name="play" size={32} color="#ffffff" />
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
        <MediaTile item={listing.media[0]} label={listing.title} category={listing.category} />
        {listing.status !== 'available' ? (
          <View style={[styles.badge, styles.topLeft, { backgroundColor: palette.surface }]}>
            <Text variant="caption" color={listing.status === 'reserved' ? 'warn' : 'muted'}>
              {t(`market.status.${listing.status}`)}
            </Text>
          </View>
        ) : null}
        {listing.media.length ? (
          <View
            style={[styles.badge, styles.bottomRight, styles.dark, styles.mediaBadge]}
            aria-label={[
              photos ? (photos === 1 ? t('market.photos.one') : t('market.photos.many', { count: photos })) : '',
              videos ? t('market.video') : '',
            ]
              .filter(Boolean)
              .join(', ')}
          >
            {photos ? (
              <View style={styles.mediaItem}>
                <Icon name="camera" size={14} color="#ffffff" />
                <Text variant="caption" style={[styles.onDark, styles.medium]}>
                  {String(photos)}
                </Text>
              </View>
            ) : null}
            {videos ? (
              <View style={styles.mediaItem}>
                <Icon name="play" size={14} color="#ffffff" />
                <Text variant="caption" style={[styles.onDark, styles.medium]}>
                  {t('market.video')}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text variant="caption" color="muted" style={[styles.meta, styles.medium]}>
          {topicText(listing, t)}
        </Text>
        <Text variant="label" numberOfLines={2} style={[styles.title, { color: palette.heading }]}>
          {listing.title}
        </Text>
        <Text variant="button" style={[styles.price, { color: palette.heading }]}>
          {priceText(listing, t)}
          {listing.negotiable ? <Text variant="caption" color="muted">{`  ${t('market.negotiable')}`}</Text> : null}
        </Text>
        <Text variant="caption" color="muted" style={styles.meta}>
          {listing.for_hire
            ? t('market.toHire', { quantity: amountText(listing, t) })
            : t('market.available', { quantity: amountText(listing, t) })}
        </Text>
        <View style={styles.footer}>
          <View style={[styles.flex, styles.place]}>
            <Icon name="pin" size={12} color={palette.muted} />
            <Text variant="caption" color="muted" numberOfLines={1} style={[styles.flex, styles.meta]}>
              {listing.district}
            </Text>
          </View>
          <Text variant="caption" color="muted" style={styles.meta}>
            {dateText(listing.created_at)}
          </Text>
        </View>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  // The demo's card shadow, soft and low.
  card: {
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
    boxShadow: '0 1px 2px rgba(16, 21, 16, 0.04), 0 8px 24px -12px rgba(16, 21, 16, 0.12)',
  },
  cover: { aspectRatio: 4 / 3, width: '100%' },
  fill: { width: '100%', height: '100%' },
  center: { alignItems: 'center', justifyContent: 'center' },
  video: { backgroundColor: '#1d2a22' },
  placeholder: { gap: space.sm },
  medium: { fontFamily: fonts.bodyMedium },
  meta: { fontSize: 12, lineHeight: 16 },
  title: { fontFamily: fonts.display, fontSize: 14, lineHeight: 20 },
  price: { marginTop: space.xs },
  mediaBadge: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 10, paddingVertical: 4 },
  mediaItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  place: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  badge: { position: 'absolute', borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
  topLeft: { top: 12, left: 12 },
  bottomRight: { bottom: 12, right: 12 },
  dark: { backgroundColor: 'rgba(0,0,0,0.6)' },
  onDark: { color: '#ffffff' },
  body: { flex: 1, padding: space.md, gap: 6 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: space.sm,
    paddingTop: 12,
    marginTop: 'auto',
  },
  flex: { flex: 1 },
})
