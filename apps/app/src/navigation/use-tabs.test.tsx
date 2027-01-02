import { renderHook } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { BrandBehindContext } from './tab-bar'
import { useIsTabRoot } from './use-tabs'

let mockSegments: string[] = []
jest.mock('expo-router', () => ({ useSegments: () => mockSegments }))

const onLaptop = ({ children }: { children: ReactNode }) => (
  <BrandBehindContext.Provider value={true}>{children}</BrandBehindContext.Provider>
)

describe('useIsTabRoot', () => {
  it('is true on a tab’s first screen, and false on the same screen opened from Home', async () => {
    mockSegments = ['(tabs)', '(marketplace)', 'marketplace']
    expect((await renderHook(() => useIsTabRoot())).result.current).toBe(true)
    mockSegments = ['(tabs)', '(home)', 'marketplace']
    expect((await renderHook(() => useIsTabRoot())).result.current).toBe(false)
  })

  it('on a laptop, counts every page the sidebar opens, but not the pages inside them', async () => {
    for (const page of ['marketplace', 'harvests', 'account', 'deliveries']) {
      mockSegments = ['(tabs)', '(home)', page]
      expect((await renderHook(() => useIsTabRoot(), { wrapper: onLaptop })).result.current).toBe(true)
    }
    mockSegments = ['(tabs)', '(home)', 'marketplace', '[id]']
    expect((await renderHook(() => useIsTabRoot(), { wrapper: onLaptop })).result.current).toBe(false)
  })
})
