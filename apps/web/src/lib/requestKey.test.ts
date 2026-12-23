import { describe, expect, it, vi } from 'vitest'

import { newRequestKey } from './requestKey'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('newRequestKey', () => {
  it('makes a new UUID each time', () => {
    const a = newRequestKey()
    expect(a).toMatch(UUID)
    expect(newRequestKey()).not.toBe(a)
  })

  it('still makes one where crypto.randomUUID is missing', () => {
    vi.stubGlobal('crypto', {})
    try {
      expect(newRequestKey()).toMatch(UUID)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
