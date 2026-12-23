import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'

// Photos and videos for a listing, kept light: most sellers and buyers are
// on phones with little data, so photos are shrunk on the phone before they
// go anywhere (a 4 MB camera photo becomes ~300 KB) and a listing takes a few
// photos and one short video, as most marketplaces do. The web app's demo
// (apps/web/src/lib/listingMedia.ts) uses the same limits.

export const MEDIA_LIMITS = {
  photos: 8,
  videos: 1,
  videoBytes: 50 * 1024 * 1024,
  videoSeconds: 60,
  /** The longest side after shrinking: sharp on a laptop, small to send. */
  photoSide: 1600,
} as const

/** A file ready to upload: React Native sends { uri, name, type } as the file. */
export interface UploadFile {
  uri: string
  name: string
  type: string
}

/** The size a photo is shrunk to, keeping its shape; never enlarged. */
export function fitWithin(width: number, height: number, side: number = MEDIA_LIMITS.photoSide) {
  const scale = Math.min(1, side / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/** A smaller JPEG of a photo from the camera or the gallery. */
export async function preparePhoto(asset: { uri: string; width: number; height: number }): Promise<UploadFile> {
  const context = ImageManipulator.manipulate(asset.uri)
  if (asset.width && asset.height && Math.max(asset.width, asset.height) > MEDIA_LIMITS.photoSide) {
    context.resize(fitWithin(asset.width, asset.height))
  }
  const image = await context.renderAsync()
  const saved = await image.saveAsync({ compress: 0.75, format: SaveFormat.JPEG })
  return { uri: saved.uri, name: 'photo.jpg', type: 'image/jpeg' }
}

/** Why a video can't be added, or null. `duration` is in milliseconds, as the picker gives it. */
export function videoProblem(asset: { duration?: number | null; fileSize?: number | null }): 'long' | 'large' | null {
  if (asset.duration && asset.duration / 1000 > MEDIA_LIMITS.videoSeconds + 0.5) return 'long'
  if (asset.fileSize && asset.fileSize > MEDIA_LIMITS.videoBytes) return 'large'
  return null
}

export function videoFile(asset: { uri: string; mimeType?: string | null; fileName?: string | null }): UploadFile {
  const type = asset.mimeType && asset.mimeType.startsWith('video/') ? asset.mimeType : 'video/mp4'
  return { uri: asset.uri, name: asset.fileName ?? 'video.mp4', type }
}
