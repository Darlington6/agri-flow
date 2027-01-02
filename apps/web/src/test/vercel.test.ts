import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The app is a single page: /dashboard, /signin and the rest only exist in the
// browser. When a browser loads one of them directly (a link from the site, a
// refresh, or a tab the browser unloaded while you were away), Vercel must
// answer with index.html so the app can show the right screen, instead of its
// own 404. The Vercel project's Root Directory is apps/web, so this is the
// vercel.json it reads.
const here = dirname(fileURLToPath(import.meta.url))
const config = JSON.parse(readFileSync(resolve(here, '../../vercel.json'), 'utf8'))

describe('apps/web/vercel.json', () => {
  // Vercel's sources are path-to-regexp; this one is a plain regular expression too.
  const toIndex = config.rewrites.filter((r: { destination: string }) => r.destination === '/index.html')
  const sentToIndex = (path: string) => toIndex.some((r: { source: string }) => new RegExp(`^${r.source}$`).test(path))

  it('sends every app address to index.html', () => {
    for (const path of ['/', '/dashboard', '/login', '/marketplace/12', '/contracts/posts/new']) {
      expect(sentToIndex(path)).toBe(true)
    }
  })

  // An old tab asks for a page file that a newer release removed. Given the HTML
  // page instead, the browser fails with a confusing error; a plain 404 is what
  // the reload-on-new-release handling expects.
  it('answers a missing build file with a 404, not the app', () => {
    expect(sentToIndex('/assets/LandingPage-Cn9Foq0Q.js')).toBe(false)
  })

  it('lets browsers keep build files for a year: their names change with every release', () => {
    const assets = config.headers.find((block: { source: string }) => block.source === '/assets/(.*)')
    expect(assets.headers).toContainEqual({ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' })
  })
})

describe('apps/web/vercel.json headers', () => {
  const headers = Object.fromEntries(
    config.headers.flatMap((block: { headers: { key: string; value: string }[] }) =>
      block.headers.map((h) => [h.key, h.value]),
    ),
  )

  it('loads nothing of Google\'s: "Continue with Google" is our own button and a plain link to Google', () => {
    expect(headers['Content-Security-Policy']).not.toMatch(/google/i)
  })

  it('keeps other windows out of the app (and nothing may frame it)', () => {
    expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin')
    expect(headers['X-Frame-Options']).toBe('DENY')
  })
})
