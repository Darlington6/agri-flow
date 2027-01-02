import { Pressable, StyleSheet, View } from 'react-native'

import { useInTabs } from '@/navigation/tab-bar'
import { radius, space, usePalette } from '@/theme'

import { Icon } from './icon'
import { Text } from './text'

/**
 * A visible way back, top left, for people who don't know the iOS edge swipe
 * or Android's back gesture. Inside the app (the tabs) it's an outlined pill
 * with an arrow, as the web demo's Back button; on the sign-in and sign-up
 * screens it stays a teal link with a drawn chevron (the same in every font).
 */
export function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  const palette = usePalette()
  const inTabs = useInTabs()
  if (inTabs) {
    return (
      <Pressable
        role="button"
        accessibilityLabel={label}
        onPress={onPress}
        hitSlop={4}
        style={({ pressed }) => [
          styles.pill,
          { borderColor: palette.border, backgroundColor: pressed ? palette.canvas : palette.surface },
        ]}
      >
        <Icon name="back" color={palette.text} size={16} />
        <Text variant="label">{label}</Text>
      </Pressable>
    )
  }
  return (
    <Pressable role="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={styles.link}>
      {({ pressed }) => (
        <>
          <View aria-hidden style={[styles.chevron, { borderColor: palette.link }]} />
          <Text variant="label" color="link" style={pressed && styles.pressed}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 40,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    alignSelf: 'flex-start',
  },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'flex-start' },
  chevron: {
    width: 10,
    height: 10,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    transform: [{ rotate: '45deg' }],
    marginLeft: 2,
  },
  pressed: { opacity: 0.6 },
})
