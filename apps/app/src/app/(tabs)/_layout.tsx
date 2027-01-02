import { router, useSegments } from 'expo-router'
import { NativeTabs } from 'expo-router/native-tabs'
import { useEffect } from 'react'
import { BackHandler, Platform, StyleSheet, View } from 'react-native'

import { SYMBOLS } from '@/components/icon-names'
import { useI18n } from '@/i18n'
import { MenuProvider, useMenu, useMenuSwipe } from '@/navigation/menu'
import { TabBarContext } from '@/navigation/tab-bar'
import { ALL_TABS, TAB_LABEL } from '@/navigation/tabs'
import { useIsTabRoot, useLandInTab, useTabs } from '@/navigation/use-tabs'
import { usePalette } from '@/theme'

/**
 * The tab bar on iOS and Android: the system's own (Liquid Glass on iOS 26,
 * floating over the content; Material 3 on Android). Home, the three screens
 * this person's roles use most, and More, which opens the menu. Every tab is
 * declared; the ones their roles don't use are hidden. Every label shows, not
 * just the chosen tab's, so no one has to guess an icon. (The web has its
 * own, in _layout.web.tsx.)
 */
export default function TabsLayout() {
  return (
    <TabBarContext.Provider value>
      <MenuProvider>
        <Bar />
      </MenuProvider>
    </TabBarContext.Provider>
  )
}

function Bar() {
  const { t } = useI18n()
  const palette = usePalette()
  const { shown } = useTabs()
  const { open } = useMenu()
  useAndroidBack()
  useLandInTab(shown)
  // A swipe to the right pulls the menu out, on each tab's first screen (further in, the edge swipe goes back).
  const swipe = useMenuSwipe(useIsTabRoot())
  return (
    <View style={styles.fill} {...swipe}>
      <NativeTabs
        // The chosen tab in the link colour, as in the web demo's bars.
        tintColor={palette.link}
        // iOS keeps its glass; a colour there would turn it into a solid band.
        backgroundColor={Platform.OS === 'android' ? palette.surface : undefined}
        labelVisibilityMode="labeled"
        // The chosen tab's pill on Android: the link colour, faint (16%), in light and dark.
        indicatorColor={`${palette.link}29`}
      >
        {ALL_TABS.map((tab) => {
          const icon = SYMBOLS[tab]
          return (
            <NativeTabs.Trigger key={tab} name={`(${tab})`} hidden={!shown.includes(tab)}>
              <NativeTabs.Trigger.Icon sf={{ default: icon.sf, selected: icon.sfSelected }} md={icon.md} />
              <NativeTabs.Trigger.Label>{t(TAB_LABEL[tab])}</NativeTabs.Trigger.Label>
            </NativeTabs.Trigger>
          )
        })}
        {/* Never selected: pressing it opens the menu instead. */}
        <NativeTabs.Trigger name="more" disabled listeners={{ tabPress: open }}>
          <NativeTabs.Trigger.Icon sf={SYMBOLS.more.sf} md={SYMBOLS.more.md} />
          <NativeTabs.Trigger.Label>{t('tabs.more')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    </View>
  )
}

/**
 * Android's back button: one screen back inside a tab, then to Home from
 * another tab's first screen, and only out of the app from Home.
 */
function useAndroidBack() {
  const segments = useSegments() as string[]
  const onHome = segments[1] === '(home)'
  useEffect(() => {
    if (Platform.OS !== 'android') return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) {
        router.back()
        return true
      }
      if (!onHome) {
        router.navigate('/(tabs)/(home)/home' as never)
        return true
      }
      return false
    })
    return () => sub.remove()
  }, [onHome])
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
