import { router } from 'expo-router'
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'

import { useAuth } from '@/auth'
import { useI18n } from '@/i18n'
import { useMenu } from '@/navigation/menu'
import { useBrandBehind } from '@/navigation/tab-bar'
import { SIDEBAR_FROM } from '@/navigation/tabs'
import { space, usePalette } from '@/theme'

import { Icon } from './icon'
import { Text } from './text'

/**
 * The bar at the top of each tab's first screen, as in the web demo: the menu
 * (☰) on the left, then notifications and the account on the right. The
 * account shows the person's first initial until photos arrive. On a laptop
 * (the web's sidebar layout) the bar is `pinned` by the layout across the top
 * of every screen, as in the web demo, so the screens' own copies step aside;
 * the sidebar holds the menu, so ☰ does too.
 */
export function TopBar({ pinned = false }: { pinned?: boolean }) {
  const { t } = useI18n()
  const palette = usePalette()
  const { user } = useAuth()
  const { open } = useMenu()
  const { width } = useWindowDimensions()
  const sidebar = Platform.OS === 'web' && width >= SIDEBAR_FROM
  const laptop = useBrandBehind()
  const initial = user?.display_name.trim().charAt(0).toUpperCase() ?? ''
  if (laptop && !pinned) return null
  return (
    <View
      style={[
        styles.bar,
        // The demo's top bar: 64px, bg-surface/70 with a slight blur, a line below.
        pinned && [styles.pinned, { backgroundColor: `${palette.surface}b3`, borderColor: palette.border }],
      ]}
    >
      {sidebar ? null : (
        <Pressable
          role="button"
          accessibilityLabel={t('menu.open')}
          onPress={open}
          style={({ pressed }) => [styles.round, pressed && { backgroundColor: palette.border }]}
        >
          <Icon name="menu" color={palette.text} />
        </Pressable>
      )}
      <View style={styles.flex} />
      <Pressable
        role="button"
        accessibilityLabel={t('notifications.title')}
        onPress={() => router.push('/notifications')}
        style={({ pressed }) => [styles.round, pressed && { backgroundColor: palette.border }]}
      >
        <Icon name="bell" color={palette.text} />
      </Pressable>
      <Pressable
        role="button"
        accessibilityLabel={t('account.title')}
        onPress={() => router.push('/account')}
        style={({ pressed }) => [
          styles.avatar,
          { backgroundColor: palette.action, borderColor: palette.canvas },
          pressed && styles.pressed,
        ]}
      >
        {initial ? (
          <Text variant="label" color="onAction">
            {initial}
          </Text>
        ) : (
          <Icon name="account" color={palette.onAction} />
        )}
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 48 },
  flex: { flex: 1 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatar: {
    width: 40,
    height: 40,
    marginLeft: space.xs,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8 },
  pinned: { height: 64, paddingHorizontal: space.lg, borderBottomWidth: 1, backdropFilter: 'blur(4px)' } as object,
})
