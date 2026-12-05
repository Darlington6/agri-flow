import { Link } from 'react-router-dom'
import { Camera, MapPin, PlayCircle } from 'lucide-react'
import { Badge } from '@/components/ui'
import { categoryOf, describePrice, describeQuantity, STATUS_TONE } from '@/lib/marketplace'
import { formatDate } from '@/lib/date'
import type { ListingMedia, MarketplaceListing } from '@/types'

// The grid is 1 column on phones, 2 on tablets, 3 on laptops and 4 on wide
// screens, so the browser picks the smallest photo that fills a card.
const CARD_SIZES = '(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw'

/** A listing's photo or video, or a placeholder when it has none. */
export function MediaFrame({
  item,
  category,
  sizes,
  eager = false,
  controls = false,
}: {
  item: ListingMedia | undefined
  category: MarketplaceListing['category']
  sizes?: string
  eager?: boolean
  controls?: boolean
}) {
  if (!item) {
    const { icon: Icon } = categoryOf(category)
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-primary-50 text-primary-700">
        <Icon className="h-8 w-8" aria-hidden />
        <span className="text-xs font-medium text-primary-800">No photo yet</span>
      </div>
    )
  }
  if (item.kind === 'video') {
    return (
      <video
        className="h-full w-full bg-ink-900 object-cover"
        // Only the first frame until someone presses play: no data spent on scrolling past.
        src={controls ? item.src : `${item.src}#t=0.1`}
        preload="metadata"
        playsInline
        muted={!controls}
        controls={controls}
        aria-label={item.alt}
      />
    )
  }
  return (
    <img
      className="h-full w-full object-cover"
      src={item.src}
      srcSet={item.srcSet}
      sizes={item.srcSet ? sizes : undefined}
      style={item.focus ? { objectPosition: item.focus } : undefined}
      alt={item.alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
    />
  )
}

export function ListingCard({
  listing,
  cropLabel,
}: {
  listing: MarketplaceListing
  cropLabel: (id: string) => string
}) {
  const photos = listing.media.filter((m) => m.kind === 'image').length
  const videos = listing.media.length - photos
  const topic = listing.otherKind || (listing.cropId ? cropLabel(listing.cropId) : categoryOf(listing.category).label)

  return (
    <Link
      to={`/marketplace/${listing.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-ink-200 bg-surface shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card-hover)] focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        <MediaFrame item={listing.media[0]} category={listing.category} sizes={CARD_SIZES} />
        {listing.status !== 'Available' && (
          <Badge tone={STATUS_TONE[listing.status]} className="absolute top-3 left-3 shadow-sm">
            {listing.status}
          </Badge>
        )}
        {listing.media.length > 0 && (
          <span className="absolute right-3 bottom-3 flex items-center gap-2 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white">
            {photos > 0 && (
              <span className="flex items-center gap-1">
                <Camera className="h-3.5 w-3.5" aria-hidden />
                {photos}
                <span className="sr-only">{photos === 1 ? 'photo' : 'photos'}</span>
              </span>
            )}
            {videos > 0 && (
              <span className="flex items-center gap-1">
                <PlayCircle className="h-3.5 w-3.5" aria-hidden />
                <span className="sr-only">has a</span> video
              </span>
            )}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <p className="text-xs font-medium text-ink-500">
          {topic}
          {listing.grade && ` · Grade ${listing.grade}`}
          {listing.forHire && ' · For hire'}
        </p>
        <p className="line-clamp-2 font-display text-sm font-semibold text-ink-900 group-hover:text-primary-800">
          {listing.title}
        </p>
        <p className="mt-1 text-base font-semibold text-ink-900">
          {describePrice(listing)}
          {listing.negotiable && <span className="ml-2 text-xs font-normal text-ink-500">Negotiable</span>}
        </p>
        <p className="text-xs text-ink-600">
          {listing.forHire
            ? `${describeQuantity(listing.quantity, 'piece')} to hire`
            : `${describeQuantity(listing.quantity, listing.unit)} available`}
        </p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3 text-xs text-ink-500">
          <span className="flex min-w-0 items-center gap-1">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden />
            <span className="truncate" title={`${listing.district}, ${listing.region}`}>
              {listing.district}
            </span>
          </span>
          <span className="shrink-0">{formatDate(listing.postedAt)}</span>
        </div>
      </div>
    </Link>
  )
}
