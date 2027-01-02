import { renderHook } from '@testing-library/react-native'

import { useIsTabRoot } from './use-tabs'

let mockSegments: string[] = []
jest.mock('expo-router', () => ({ useSegments: () => mockSegments }))
jest.mock('@/auth', () => ({ useAuth: () => ({ user: null }) }))

describe('useIsTabRoot', () => {
  it.each([
    [['(tabs)', '(orders)', 'orders'], true],
    [['(tabs)', '(orders)', 'orders', 'index'], true],
    [['(tabs)', '(jobs)', 'deliveries'], true],
    [['(tabs)', '(farmers)', 'set-up-farmers'], true],
    // The same screen opened from Home keeps its Back link.
    [['(tabs)', '(home)', 'orders'], false],
    // A screen further in.
    [['(tabs)', '(orders)', 'orders', '[id]'], false],
    [['sign-in'], false],
  ])('at %j: %s', async (at, expected) => {
    mockSegments = at
    const { result } = await renderHook(() => useIsTabRoot())
    expect(result.current).toBe(expected)
  })
})
