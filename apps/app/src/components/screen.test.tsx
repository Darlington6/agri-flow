import { render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { BrandBehindContext, TabBarContext } from '@/navigation/tab-bar'

import { BackLink } from './back-link'
import { Screen } from './screen'
import { Text } from './text'

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } }

function inApp(ui: ReactNode, laptop = false) {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <TabBarContext.Provider value={true}>
        <BrandBehindContext.Provider value={laptop}>{ui}</BrandBehindContext.Provider>
      </TabBarContext.Provider>
    </SafeAreaProvider>,
  )
}

type Host = { type: unknown; props: { style?: unknown; stickyHeaderIndices?: number[] }; parent: Host | null }

/** The host views from an element up to the root. */
function ancestors(node: Host): Host[] {
  const chain: Host[] = []
  for (let n = node.parent; n; n = n.parent) chain.push(n)
  return chain
}

const insideScroll = (node: unknown) => ancestors(node as Host).some((n) => n.type === 'RCTScrollView')

const page = (
  <Screen header={<BackLink label="Back" onPress={() => {}} />} intro={<Text>Title</Text>} sticky={<Text>Band</Text>}>
    <Text>List</Text>
  </Screen>
)

describe('Screen', () => {
  it('keeps the sticky band’s own look off the child React Native makes sticky', async () => {
    await inApp(page)
    // Band → its column → the styled band → the sticky child → the content → the scroll view.
    const [, , sticky, content, scroll] = ancestors(screen.getByText('Band') as unknown as Host)
    expect(scroll.type).toBe('RCTScrollView')
    expect(scroll.props.stickyHeaderIndices).toEqual([1])
    expect(content.props.style).toBeUndefined()
    // React Native moves the sticky child's style to a wrapper and gives it flex: 1;
    // styled, the band shrank to its content's width on iOS and Android.
    expect(sticky.props.style).toBeUndefined()
  })

  it('keeps Back at the top on a phone, and scrolls it with the page under a laptop’s top bar', async () => {
    const { unmount } = await inApp(page)
    expect(insideScroll(screen.getByRole('button', { name: 'Back' }))).toBe(false)
    await unmount()

    await inApp(page, true)
    expect(insideScroll(screen.getByRole('button', { name: 'Back' }))).toBe(true)
  })
})
