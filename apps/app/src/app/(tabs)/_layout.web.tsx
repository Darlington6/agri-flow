import { ThemeProvider, useTheme } from 'expo-router'
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui'
import { useMemo } from 'react'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Icon } from '@/components/icon'
import type { IconName } from '@/components/icon-names'
import { BrandLayer } from '@/components/screen'
import { Text } from '@/components/text'
import { TopBar } from '@/components/top-bar'
import { useI18n } from '@/i18n'
import { MENU_WIDTH, MenuContent, MenuProvider, useMenu } from '@/navigation/menu'
import { BrandBehindContext, TabBarContext } from '@/navigation/tab-bar'
import { ALL_TABS, SIDEBAR_FROM, tabHref, TAB_LABEL } from '@/navigation/tabs'
import { useLandInTab, useTabs } from '@/navigation/use-tabs'
import { usePalette } from '@/theme'

/**
 * The tabs in a browser. On a phone, a bar along the bottom: Home, the three
 * screens this person's roles use most, and More, which opens the menu. On a
 * laptop, as in the web demo: the menu as a see-through sidebar and the top
 * bar across every screen, both over the glowing mark, which starts at the
 * window's corner. Every tab is declared, so any of its screens can be opened.
 */
export default function TabsLayout() {
  const { width } = useWindowDimensions()
  const laptop = width >= SIDEBAR_FROM
  const theme = useTheme()
  // On a laptop the layout draws the canvas and the marks once, behind
  // everything; the screens (which paint the theme's background) go clear.
  const clear = useMemo(() => ({ ...theme, colors: { ...theme.colors, background: 'transparent' } }), [theme])
  return (
    <TabBarContext.Provider value>
      <BrandBehindContext.Provider value={laptop}>
        <ThemeProvider value={laptop ? clear : theme}>
          <MenuProvider>
            <Layout laptop={laptop} />
          </MenuProvider>
        </ThemeProvider>
      </BrandBehindContext.Provider>
    </TabBarContext.Provider>
  )
}

function Layout({ laptop }: { laptop: boolean }) {
  const { t } = useI18n()
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const { shown } = useTabs()
  useLandInTab(shown)
  const { open } = useMenu()

  // The TabList has to be a direct child of Tabs: that's where Tabs finds the
  // triggers that declare the tabs (inside another component, they're missed
  // and the bar's buttons go nowhere). On a laptop it's hidden: the sidebar
  // does the navigating.
  const list = (
    <TabList
      aria-label={t('tabs.label')}
      style={
        laptop
          ? styles.none
          : [
              styles.bar,
              { backgroundColor: palette.surface, borderColor: palette.border, paddingBottom: insets.bottom },
            ]
      }
    >
      {ALL_TABS.map((tab) => (
        <TabTrigger
          key={tab}
          name={`(${tab})`}
          href={tabHref(tab) as never}
          style={shown.includes(tab) ? undefined : styles.none}
          asChild
        >
          <TabButton icon={tab} label={t(TAB_LABEL[tab])} />
        </TabTrigger>
      ))}
      <Item icon="more" label={t('tabs.more')} onPress={open} role="button" />
    </TabList>
  )

  if (!laptop) {
    return (
      <Tabs style={styles.fill}>
        <TabSlot style={styles.fill} />
        {list}
      </Tabs>
    )
  }
  return (
    <Tabs style={[styles.fill, styles.row]}>
      <BrandLayer />
      <View
        style={[
          styles.sidebar,
          // The demo's bg-surface/60 with a slight blur, so the glow shows through.
          { backgroundColor: `${palette.surface}99`, borderColor: palette.border },
        ]}
      >
        <MenuContent />
      </View>
      {list}
      <View style={styles.fill}>
        <TopBar pinned />
        <TabSlot style={styles.fill} />
      </View>
    </Tabs>
  )
}

function TabButton({
  icon,
  label,
  isFocused,
  onPress,
  onLongPress,
  style,
}: TabTriggerSlotProps & { icon: IconName; label: string }) {
  return (
    <Item
      icon={icon}
      label={label}
      focused={isFocused}
      onPress={onPress}
      onLongPress={onLongPress}
      style={style}
      role="tab"
    />
  )
}

/** A place in the bottom bar: icon over label, the chosen one in the link colour, as in the web demo. */
function Item({
  icon,
  label,
  focused = false,
  onPress,
  onLongPress,
  style,
  role,
}: {
  icon: IconName
  label: string
  focused?: boolean
  onPress?: TabTriggerSlotProps['onPress']
  onLongPress?: TabTriggerSlotProps['onLongPress']
  style?: TabTriggerSlotProps['style']
  role: 'tab' | 'button'
}) {
  const palette = usePalette()
  const color = focused ? palette.link : palette.muted
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      role={role}
      aria-selected={role === 'tab' ? focused : undefined}
      accessibilityLabel={label}
      style={[styles.item, style as object]}
    >
      <Icon name={icon} color={color} size={22} />
      <Text variant="caption" numberOfLines={1} style={[{ color }, focused && styles.focused]}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  none: { display: 'none' },
  sidebar: { width: MENU_WIDTH, borderRightWidth: 1, backdropFilter: 'blur(4px)' } as object,
  bar: { flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 1 },
  item: { flex: 1, minWidth: 0, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 2 },
  focused: { fontWeight: '600' },
})
