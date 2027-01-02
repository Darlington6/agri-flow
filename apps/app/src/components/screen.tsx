import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { SafeAreaView, type Edge } from 'react-native-safe-area-context'

import { useBrandBehind, useInTabs } from '@/navigation/tab-bar'
import { maxContentWidth, space, usePalette, wideContentWidth } from '@/theme'

import { LogoGlow } from './logo-glow'
import { LogoMark } from './logo-mark'

/**
 * A full screen on the canvas colour. Content scrolls when it doesn't fit
 * (small phones, large text) and stays a readable width on tablets and
 * desktop browsers. Every screen carries the brand: the illuminated mark from
 * the top left corner (`glow`: `still`, or `breathing` on the start screens)
 * and the AgriFlow mark, large and faint, at the bottom right (`backdrop`).
 * `header` (a Back button, or the top bar) stays at the top while the content
 * scrolls; under the laptop's pinned top bar it scrolls with the page instead.
 * `wide` lets lists and grids use more of a tablet or desktop screen.
 * `sticky` is a band (search, filters) that scrolls up under `intro` and then
 * stays at the top while the rest scrolls, as the web demo's marketplace.
 *
 * When the keyboard opens, the screen shrinks to the space above it, so the
 * field and its buttons move up with it (on Android too: apps draw behind the
 * system bars now, so the window no longer shrinks by itself).
 */
export function Screen({
  children,
  centered = false,
  backdrop = true,
  glow = 'still',
  header,
  intro,
  sticky,
  wide = false,
}: {
  children: ReactNode
  centered?: boolean
  backdrop?: boolean
  glow?: 'still' | 'breathing'
  header?: ReactNode
  intro?: ReactNode
  sticky?: ReactNode
  wide?: boolean
}) {
  const column = [styles.column, wide && styles.wide]
  const palette = usePalette()
  const inTabs = useInTabs()
  const behind = useBrandBehind()
  // Under the laptop's pinned top bar the header (a Back button) scrolls away
  // with the page; with no top bar above, it stays put.
  const fixedHeader = behind ? null : header
  const scrollingHeader = behind ? header : null
  return (
    <SafeAreaView
      edges={inTabs ? TAB_EDGES : undefined}
      style={[styles.fill, styles.clip, { backgroundColor: behind ? 'transparent' : palette.canvas }]}
    >
      {backdrop && !behind && <Backdrop />}
      {glow && !behind && <CornerGlow breathing={glow === 'breathing'} />}
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        {fixedHeader && (
          <View style={styles.header}>
            <View style={column}>{fixedHeader}</View>
          </View>
        )}
        <ScrollView
          // iOS: the content runs under the floating tab bar, and the list's
          // end stops just above it.
          contentInsetAdjustmentBehavior={inTabs ? 'automatic' : undefined}
          contentContainerStyle={[
            styles.scroll,
            fixedHeader ? styles.underHeader : null,
            centered && styles.centered,
            sticky ? styles.sectioned : null,
          ]}
          keyboardShouldPersistTaps="handled"
          stickyHeaderIndices={sticky ? [1] : undefined}
        >
          {sticky ? (
            [
              <View key="intro" style={[styles.section, styles.intro]}>
                <View style={column}>
                  {scrollingHeader}
                  {intro}
                </View>
              </View>,
              // No style on the sticky child itself: React Native moves it onto
              // its own wrapper and gives the child flex: 1, which shrank a
              // centred band to its content's width on iOS and Android.
              <View key="sticky">
                <View
                  style={[
                    styles.section,
                    styles.band,
                    { backgroundColor: `${palette.canvas}f2`, borderBottomColor: palette.border },
                  ]}
                >
                  <View style={column}>{sticky}</View>
                </View>
              </View>,
              <View key="body" style={[styles.section, styles.body]}>
                <View style={column}>{children}</View>
              </View>,
            ]
          ) : (
            <View style={column}>
              {scrollingHeader}
              {children}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

/**
 * Inside the tabs the screen leaves out the bottom inset. On Android and the
 * web the tab bar already sits above the phone's navigation bar (or there'd be
 * a gap above it); on iOS the tab bar floats over the content, which scrolls
 * on underneath it rather than stopping on a plain band.
 */
const TAB_EDGES: Edge[] = ['top', 'left', 'right']

/**
 * The canvas and both marks on their own, for a layout that draws them
 * behind everything (see `BrandBehindContext`).
 */
export function BrandLayer() {
  const palette = usePalette()
  return (
    <View
      pointerEvents="none"
      aria-hidden
      // Fixed to the window on the web, as the demo's backdrop, so the bottom-right mark stays in view
      // however long the page.
      style={[
        StyleSheet.absoluteFill,
        styles.clip,
        Platform.OS === 'web' && styles.fixed,
        { backgroundColor: palette.canvas },
      ]}
    >
      <Backdrop />
      <CornerGlow breathing={false} />
    </View>
  )
}

/** The glowing mark, its sun just inside the top corner. Decorative. */
function CornerGlow({ breathing }: { breathing: boolean }) {
  const { width, height } = useWindowDimensions()
  const size = Math.min(Math.max(width, height) * 0.8, 760)
  return (
    <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
      <View style={{ position: 'absolute', left: -size * 0.36, top: -size * 0.36 }}>
        <LogoGlow size={size} breathing={breathing} />
      </View>
    </View>
  )
}

/** The mark, cut off at the bottom corner, sized to the screen. Decorative. */
function Backdrop() {
  const { width, height } = useWindowDimensions()
  const size = Math.min(Math.max(width, height) * 0.75, 720)
  return (
    <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
      <View style={[styles.backdrop, { width: size, height: size, right: -size * 0.3, bottom: -size * 0.25 }]}>
        <LogoMark size={size} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // The marks hang off the corners; clip them so they never make the page scroll.
  clip: { overflow: 'hidden' },
  fixed: { position: 'fixed' } as object,
  scroll: { flexGrow: 1, padding: space.lg, alignItems: 'center' },
  centered: { justifyContent: 'center' },
  header: { paddingHorizontal: space.lg, paddingTop: space.sm, alignItems: 'center' },
  underHeader: { paddingTop: space.sm },
  // With a sticky band each part pads itself, so the band can run edge to edge.
  sectioned: { paddingHorizontal: 0, alignItems: 'stretch' },
  section: { paddingHorizontal: space.lg, alignItems: 'center' },
  // The space above the band belongs to the intro: inside the sticky part it
  // would stay as a gap under the top bar.
  intro: { paddingBottom: space.md },
  band: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(8px)' } as object) : null),
  },
  body: { paddingTop: space.md },
  column: { width: '100%', maxWidth: maxContentWidth, gap: space.md },
  wide: { maxWidth: wideContentWidth },
  // Faint enough that grey text over it keeps 4.5:1 (4.65:1 at the darkest point).
  backdrop: { position: 'absolute', opacity: 0.05 },
})
