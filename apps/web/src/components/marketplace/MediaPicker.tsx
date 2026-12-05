import { useEffect, useRef, useState, type DragEvent } from 'react'
import { ImagePlus, PlayCircle, Star, X } from 'lucide-react'
import { ACCEPT, checkFile, MEDIA_LIMITS, shrinkPhoto, videoSeconds } from '@/lib/listingMedia'
import type { ListingMedia } from '@/types'

export interface PickedMedia extends ListingMedia {
  id: string
}

/**
 * Photos and one short video for a listing. Photos are shrunk on the device
 * before they're kept; the first item is the cover, and any can be made the
 * cover instead. In the demo, files never leave the browser.
 */
export function MediaPicker({
  value,
  onChange,
  describe,
}: {
  value: PickedMedia[]
  onChange: (next: PickedMedia[]) => void
  /** Alt text for new items, e.g. the listing's title. */
  describe: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [working, setWorking] = useState(false)
  const [dragging, setDragging] = useState(false)
  // The latest list, for adding several files in a row without losing any.
  const latest = useRef(value)
  // Links made for items that were never kept are let go when the form closes.
  const kept = useRef(new Set<string>())
  useEffect(() => {
    latest.current = value
    kept.current = new Set(value.map((m) => m.src))
  }, [value])
  const made = useRef<string[]>([])
  useEffect(
    () => () => {
      for (const url of made.current) if (!kept.current.has(url)) URL.revokeObjectURL(url)
    },
    [],
  )

  async function add(files: FileList | File[]) {
    setWorking(true)
    const problems: string[] = []
    let next = [...latest.current]
    for (const file of Array.from(files)) {
      const have = {
        photos: next.filter((m) => m.kind === 'image').length,
        videos: next.filter((m) => m.kind === 'video').length,
      }
      const checked = checkFile(file, have)
      if ('error' in checked) {
        problems.push(`${file.name}: ${checked.error}`)
        continue
      }
      const blob = checked.kind === 'image' ? await shrinkPhoto(file) : file
      const url = URL.createObjectURL(blob)
      if (checked.kind === 'video') {
        const seconds = await videoSeconds(url)
        if (seconds !== null && seconds > MEDIA_LIMITS.videoSeconds + 0.5) {
          URL.revokeObjectURL(url)
          problems.push(`${file.name}: Videos up to ${MEDIA_LIMITS.videoSeconds} seconds.`)
          continue
        }
      }
      made.current.push(url)
      next = [...next, { id: url, kind: checked.kind, src: url, alt: describe || file.name }]
    }
    setErrors(problems)
    onChange(next)
    setWorking(false)
  }

  function remove(id: string) {
    URL.revokeObjectURL(id)
    onChange(value.filter((m) => m.id !== id))
  }

  function makeCover(id: string) {
    const item = value.find((m) => m.id === id)!
    onChange([item, ...value.filter((m) => m.id !== id)])
  }

  function drop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    if (e.dataTransfer.files.length) void add(e.dataTransfer.files)
  }

  const photos = value.filter((m) => m.kind === 'image').length
  const full = photos >= MEDIA_LIMITS.photos && value.length - photos >= MEDIA_LIMITS.videos

  return (
    <div className="flex flex-col gap-3">
      {value.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {value.map((m, index) => (
            <li key={m.id} className="group relative aspect-square overflow-hidden rounded-xl border border-ink-200">
              {m.kind === 'image' ? (
                <img src={m.src} alt={m.alt} className="h-full w-full object-cover" />
              ) : (
                <>
                  <video
                    src={`${m.src}#t=0.1`}
                    preload="metadata"
                    muted
                    playsInline
                    className="h-full w-full object-cover"
                  />
                  <PlayCircle className="absolute inset-0 m-auto h-7 w-7 text-white drop-shadow" aria-hidden />
                </>
              )}
              {index === 0 ? (
                <span className="absolute top-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white">
                  Cover
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => makeCover(m.id)}
                  className="absolute top-1.5 left-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"
                  aria-label={`Make ${m.kind === 'video' ? 'the video' : `photo ${index + 1}`} the cover`}
                >
                  <Star className="h-4 w-4" aria-hidden />
                </button>
              )}
              <button
                type="button"
                onClick={() => remove(m.id)}
                className="absolute top-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"
                aria-label={`Remove ${m.kind === 'video' ? 'the video' : `photo ${index + 1}`}`}
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {!full && (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
          className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center ${
            dragging ? 'border-primary-400 bg-primary-50' : 'border-ink-200'
          }`}
        >
          <ImagePlus className="h-6 w-6 text-ink-500" aria-hidden />
          <button
            type="button"
            className="text-sm font-medium text-primary-700 underline-offset-2 hover:underline"
            onClick={() => input.current?.click()}
            disabled={working}
          >
            {working ? 'Adding…' : 'Add photos or a video'}
          </button>
          <p className="text-xs text-ink-500">
            Up to {MEDIA_LIMITS.photos} photos and one video of up to {MEDIA_LIMITS.videoSeconds} seconds. Clear,
            daylight photos sell faster.
          </p>
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            multiple
            className="sr-only"
            aria-label="Photos or a video"
            onChange={(e) => {
              if (e.target.files?.length) void add(e.target.files)
              e.target.value = ''
            }}
          />
        </div>
      )}
      {errors.length > 0 && (
        <ul className="text-xs text-status-risk-text" role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
