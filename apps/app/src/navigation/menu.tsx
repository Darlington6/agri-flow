import { router, useSegments, type Href } from 'expo-router'
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type GestureResponderHandlers,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useAuth } from '@/auth'
import { Icon } from '@/components/icon'
import type { IconName } from '@/components/icon-names'
import { LogoMark } from '@/components/logo-mark'
import { Text } from '@/components/text'
import { useI18n, type MessageKey } from '@/i18n'
import { COUNTRY_NAMES_EN } from '@/lib/country-names'
import { fonts, radius, space, usePalette } from '@/theme'

import { isClosingSwipe, isOpeningSwipe, openness, settlesOpen } from './menu-swipe'
import { menuFor, tabHref, TAB_ROOT, type MenuKey, type MenuTarget } from './tabs'
import { useTabs } from './use-tabs'

/** The menu's width: the web demo's sidebar (Tailwind w-64), on phones and laptops alike. */
export const MENU_WIDTH = 256

/** Drives the menu from a finger: how open it is, and letting go. */
type Drag = {
  /** The finger is pulling the menu out: show it, shut, ready to follow. */
  start: () => void
  /** 0 shut, 1 open. */
  follow: (progress: number) => void
  settle: (open: boolean) => void
}

const MenuContext = createContext<{ open: () => void; drag: Drag | null }>({ open: () => {}, drag: null })

/** Opens the menu (the top bar's ☰ and the tab bar's More). */
export function useMenu() {
  return useContext(MenuContext)
}

const useNativeDriver = Platform.OS !== 'web'

/** Holds the menu for the tabs, so any screen inside them can open it. */
export function MenuProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false)
  // How open the menu is: 0 shut, 1 open. The panel, the dimming and the close button follow it.
  const progress = useRef(new Animated.Value(0)).current
  const animateTo = useCallback(
    (to: 0 | 1) => {
      Animated.timing(progress, {
        toValue: to,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }).start(({ finished }) => {
        if (finished && to === 0) setVisible(false)
      })
    },
    [progress],
  )
  const open = useCallback(() => {
    setVisible(true)
    animateTo(1)
  }, [animateTo])
  const close = useCallback(() => animateTo(0), [animateTo])
  const drag = useMemo<Drag>(
    () => ({
      start: () => {
        progress.stopAnimation()
        progress.setValue(0)
        setVisible(true)
      },
      follow: (value) => progress.setValue(value),
      settle: (shouldOpen) => animateTo(shouldOpen ? 1 : 0),
    }),
    [progress, animateTo],
  )
  const value = useMemo(() => ({ open, drag }), [open, drag])
  return (
    <MenuContext.Provider value={value}>
      {children}
      <MenuDrawer visible={visible} progress={progress} drag={drag} onClose={close} />
    </MenuContext.Provider>
  )
}

/**
 * A swipe to the right, from the left half of the screen, pulls the menu out
 * (iOS and Android, on each tab's first screen: further in, the edge swipe
 * goes back). Spread the handlers on a view around the screens. Lists that
 * scroll sideways keep their own swipes.
 */
export function useMenuSwipe(enabled: boolean): GestureResponderHandlers | undefined {
  const { drag } = useMenu()
  const { width } = useWindowDimensions()
  const latest = useRef({ enabled, width, drag })
  latest.current = { enabled, width, drag }
  const responder = useRef(
    PanResponder.create({
      // Bubbling, not capturing: a list that scrolls sideways gets the swipe first.
      onMoveShouldSetPanResponder: (_, g) =>
        latest.current.enabled && !!latest.current.drag && isOpeningSwipe(g.x0, g.dx, g.dy, latest.current.width),
      onPanResponderGrant: () => latest.current.drag?.start(),
      onPanResponderMove: (_, g) => latest.current.drag?.follow(openness(g.dx, MENU_WIDTH, 0)),
      onPanResponderRelease: (_, g) => latest.current.drag?.settle(settlesOpen(openness(g.dx, MENU_WIDTH, 0), g.vx)),
      onPanResponderTerminate: (_, g) => latest.current.drag?.settle(settlesOpen(openness(g.dx, MENU_WIDTH, 0), g.vx)),
      onPanResponderTerminationRequest: () => false,
    }),
  ).current
  return Platform.OS === 'web' ? undefined : responder.panHandlers
}

const ICON: Record<MenuKey, IconName> = {
  home: 'home',
  demand: 'demand',
  myFarm: 'members',
  members: 'members',
  farmers: 'farmers',
  contracts: 'contracts',
  production: 'production',
  harvest: 'harvest',
  climate: 'climate',
  finance: 'finance',
  marketplace: 'marketplace',
  orders: 'orders',
  jobs: 'jobs',
  deliveries: 'jobs',
  executive: 'executive',
  copilot: 'copilot',
}

/**
 * The phone's menu: the panel slides over the page from the left with the
 * close button just outside it, top right, as in the web demo's drawer. On
 * iOS and Android a swipe to the left closes it.
 */
function MenuDrawer({
  visible,
  progress,
  drag,
  onClose,
}: {
  visible: boolean
  progress: Animated.Value
  drag: Drag
  onClose: () => void
}) {
  const { t } = useI18n()
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const latest = useRef(drag)
  latest.current = drag
  const closer = useRef(
    PanResponder.create({
      // Capturing: the swipe wins over the menu's lines and its scrolling list.
      onMoveShouldSetPanResponderCapture: (_, g) => isClosingSwipe(g.dx, g.dy),
      onPanResponderMove: (_, g) => latest.current.follow(openness(g.dx, MENU_WIDTH, 1)),
      onPanResponderRelease: (_, g) => latest.current.settle(settlesOpen(openness(g.dx, MENU_WIDTH, 1), g.vx)),
      onPanResponderTerminate: (_, g) => latest.current.settle(settlesOpen(openness(g.dx, MENU_WIDTH, 1), g.vx)),
    }),
  ).current
  const slide = {
    transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-MENU_WIDTH - 60, 0] }) }],
  }
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      {/* The whole overlay is the dialog, so the close button outside the panel is in it. */}
      <View
        style={styles.fill}
        aria-modal
        accessibilityLabel={t('menu.label')}
        {...(Platform.OS === 'web' ? null : closer.panHandlers)}
      >
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: progress }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} aria-hidden />
        </Animated.View>
        <Animated.View
          style={[
            styles.drawer,
            { backgroundColor: palette.surface, borderColor: palette.border, paddingTop: insets.top },
            slide,
          ]}
        >
          <MenuContent onNavigate={onClose} />
        </Animated.View>
        <Animated.View style={[styles.close, { top: insets.top + space.md }, slide]}>
          <Pressable
            onPress={onClose}
            role="button"
            accessibilityLabel={t('menu.close')}
            style={[styles.closeButton, { backgroundColor: palette.surface }]}
          >
            <Icon name="close" color={palette.muted} size={16} />
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  )
}

/**
 * The menu itself, in the phone's drawer and the laptop's sidebar: the brand,
 * then this person's lines as in the web demo (Home first, "Soon" on those the
 * app doesn't have yet), then Settings (the account) and Help.
 */
export function MenuContent({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n()
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const { user } = useAuth()
  const { shown } = useTabs()
  const segments = useSegments() as string[]
  const group = segments[1]?.replace(/^\((.*)\)$/, '$1')
  const path = segments.slice(2).join('/')
  const lines = menuFor((user?.roles ?? []).map((r) => r.slug))
  const country = user?.country ? COUNTRY_NAMES_EN[user.country] : undefined

  const go = (target: NonNullable<MenuTarget>) => {
    onNavigate?.()
    if ('href' in target) router.push(target.href)
    // A tab in the bar switches to it; a tab that isn't (it didn't fit) opens in the tab you're on.
    else if (shown.includes(target.tab)) router.navigate(tabHref(target.tab))
    else router.push(`/${TAB_ROOT[target.tab]}` as Href)
  }
  const isHere = (target: MenuTarget) =>
    !!target &&
    ('href' in target ? path === String(target.href).slice(1) : group === target.tab && path === TAB_ROOT[target.tab])

  return (
    <View style={styles.fill}>
      <View style={styles.brand}>
        <LogoMark size={40} />
        <View>
          <Text color="heading" style={styles.name}>
            AgriFlow
          </Text>
          {country ? (
            <Text variant="caption" color="muted" style={styles.pilot}>
              {t('menu.pilot', { country })}
            </Text>
          ) : null}
        </View>
      </View>
      <ScrollView contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + space.md }]}>
        {lines.map(({ key, target }) => (
          <Line
            key={key}
            icon={ICON[key]}
            label={t(`menu.${key}` as MessageKey)}
            here={isHere(target)}
            onPress={target ? () => go(target) : undefined}
          />
        ))}
        <View style={[styles.divider, { backgroundColor: palette.border }]} />
        <Line
          icon="settings"
          label={t('menu.settings')}
          here={path === 'account'}
          onPress={() => go({ href: '/account' })}
        />
        <Line icon="help" label={t('menu.help')} here={false} />
      </ScrollView>
    </View>
  )
}

/** One line: the demo's sidebar link. Without `onPress` it's greyed, marked "Soon". */
function Line({ icon, label, here, onPress }: { icon: IconName; label: string; here: boolean; onPress?: () => void }) {
  const { t } = useI18n()
  const palette = usePalette()
  const soon = !onPress
  const color = here ? palette.link : soon ? palette.muted : palette.text
  return (
    <Pressable
      role="link"
      disabled={soon}
      aria-disabled={soon}
      aria-current={here ? 'page' : undefined}
      accessibilityLabel={soon ? `${label}, ${t('menu.soon')}` : label}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.line,
        here && { backgroundColor: `${palette.link}1a` },
        !here && !soon && (pressed || hovered) && { backgroundColor: palette.canvas },
      ]}
    >
      <Icon name={icon} color={color} size={18} />
      <Text variant="label" numberOfLines={1} style={[styles.label, { color }]}>
        {label}
      </Text>
      {soon ? (
        <View style={[styles.badge, { borderColor: palette.border }]}>
          <Text variant="caption" color="muted" style={styles.badgeText}>
            {t('menu.soon')}
          </Text>
        </View>
      ) : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrim: { backgroundColor: 'rgba(0,0,0,0.5)' },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: MENU_WIDTH,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  close: { position: 'absolute', left: MENU_WIDTH + space.sm },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 20, paddingVertical: 20 },
  name: { fontFamily: fonts.display, fontSize: 18, lineHeight: 22 },
  pilot: { fontSize: 11, lineHeight: 14 },
  list: { paddingHorizontal: 12, paddingTop: space.sm, gap: 2 },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.md,
  },
  label: { flex: 1, fontSize: 14 },
  divider: { height: 1, marginVertical: 12 },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 6 },
  badgeText: { fontSize: 11, lineHeight: 16 },
})
