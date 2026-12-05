import { describe, expect, it } from 'vitest'
import { checkFile, fitWithin, MEDIA_LIMITS, shrinkPhoto } from './listingMedia'

const MB = 1024 * 1024
const none = { photos: 0, videos: 0 }

describe('listing photos and videos', () => {
  it('takes photos and one short video', () => {
    expect(checkFile({ type: 'image/jpeg', size: 4 * MB }, none)).toEqual({ kind: 'image' })
    expect(checkFile({ type: 'image/heic', size: 2 * MB }, none)).toEqual({ kind: 'image' })
    expect(checkFile({ type: 'video/mp4', size: 20 * MB }, none)).toEqual({ kind: 'video' })
  })

  it('says why a file can’t be added', () => {
    expect(checkFile({ type: 'application/pdf', size: 1 }, none)).toHaveProperty('error')
    expect(checkFile({ type: 'image/png', size: 1 }, { photos: MEDIA_LIMITS.photos, videos: 0 })).toEqual({
      error: 'Up to 8 photos.',
    })
    expect(checkFile({ type: 'video/webm', size: 1 }, { photos: 0, videos: 1 })).toEqual({
      error: 'One video per listing.',
    })
    expect(checkFile({ type: 'video/mp4', size: 60 * MB }, none)).toEqual({ error: 'Videos up to 50 MB.' })
    expect(checkFile({ type: 'image/jpeg', size: 20 * MB }, none)).toEqual({ error: 'Photos up to 15 MB each.' })
  })

  it('shrinks photos to fit, never enlarging them', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 })
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })

  it('keeps the original where the browser can’t shrink it', async () => {
    const file = new File(['jpeg'], 'potatoes.jpg', { type: 'image/jpeg' })
    expect(await shrinkPhoto(file)).toBe(file)
  })
})
