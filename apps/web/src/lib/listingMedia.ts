// Photos and videos added to a listing. Kept light on purpose: most sellers
// and buyers are on phones with little data, so photos are shrunk in the
// browser before they're kept (a 4 MB phone photo becomes ~200 KB) and a
// listing takes a few photos and one short video, as most marketplaces do.

export const MEDIA_LIMITS = {
  photos: 8,
  videos: 1,
  /** Before shrinking: anything a phone camera takes fits. */
  photoBytes: 15 * 1024 * 1024,
  videoBytes: 50 * 1024 * 1024,
  videoSeconds: 60,
  /** The longest side after shrinking: sharp on a laptop, small to send. */
  photoSide: 1600,
} as const

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm']

export const ACCEPT = [...PHOTO_TYPES, ...VIDEO_TYPES].join(',')

export type MediaKind = 'image' | 'video'

const MB = 1024 * 1024

/** What kind of file it is, or why it can't be added. */
export function checkFile(
  file: Pick<File, 'type' | 'size'>,
  have: { photos: number; videos: number },
): { kind: MediaKind } | { error: string } {
  if (PHOTO_TYPES.includes(file.type)) {
    if (have.photos >= MEDIA_LIMITS.photos) return { error: `Up to ${MEDIA_LIMITS.photos} photos.` }
    if (file.size > MEDIA_LIMITS.photoBytes) return { error: `Photos up to ${MEDIA_LIMITS.photoBytes / MB} MB each.` }
    return { kind: 'image' }
  }
  if (VIDEO_TYPES.includes(file.type)) {
    if (have.videos >= MEDIA_LIMITS.videos) return { error: 'One video per listing.' }
    if (file.size > MEDIA_LIMITS.videoBytes) return { error: `Videos up to ${MEDIA_LIMITS.videoBytes / MB} MB.` }
    return { kind: 'video' }
  }
  return { error: 'Add photos (JPEG, PNG, WebP or HEIC) or a video (MP4, MOV or WebM).' }
}

/** The size a photo is shrunk to, keeping its shape; never enlarged. */
export function fitWithin(width: number, height: number, side: number = MEDIA_LIMITS.photoSide) {
  const scale = Math.min(1, side / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/**
 * A smaller copy of a photo (WebP, or JPEG where the browser can't write
 * WebP). Falls back to the original where the browser can't decode it (some
 * HEIC files) or has no canvas.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file
  try {
    const bitmap = await createImageBitmap(file)
    const { width, height } = fitWithin(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return file
    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8))
    if (blob && blob.type === 'image/webp') return blob.size < file.size ? blob : file
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
    return jpeg && jpeg.size < file.size ? jpeg : file
  } catch {
    return file
  }
}

/** A video's length in seconds, from its metadata (null if the browser can't tell). */
export function videoSeconds(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => resolve(Number.isFinite(video.duration) ? video.duration : null)
    video.onerror = () => resolve(null)
    video.src = url
  })
}
