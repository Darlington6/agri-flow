import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { radius, space, usePalette } from '@/theme'

/**
 * A tick box with its label beside it; the whole row is the target. `plain`
 * drops the card around it, for short options in a row (the marketplace's
 * filters, as the web demo's).
 */
export function Checkbox({
  checked,
  onChange,
  label,
  children,
  plain = false,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  /** What screen readers announce. */
  label: string
  /** What's shown beside the box. */
  children: ReactNode
  plain?: boolean
}) {
  const palette = usePalette()
  return (
    <Pressable
      role="checkbox"
      aria-checked={checked}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      style={({ pressed }) =>
        plain
          ? [styles.plain, pressed && styles.pressed]
          : [styles.row, { borderColor: palette.border, backgroundColor: pressed ? palette.canvas : palette.surface }]
      }
    >
      <View
        aria-hidden
        style={[
          styles.box,
          { borderColor: checked ? palette.action : palette.muted },
          checked && { backgroundColor: palette.action },
        ]}
      >
        {checked ? <View style={[styles.tick, { borderColor: palette.onAction }]} /> : null}
      </View>
      {/* Plain, the label keeps its own width: allowed to shrink in a wrapping row, iOS and Android
          measured it narrow (several lines tall) and kept that height, leaving a gap below. */}
      <View style={plain ? null : styles.label}>{children}</View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    padding: space.md,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  plain: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  pressed: { opacity: 0.6 },
  box: { width: 22, height: 22, borderWidth: 2, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  tick: {
    width: 6,
    height: 11,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    transform: [{ rotate: '45deg' }],
    marginTop: -2,
  },
  // Grows to fill a full-width row, but keeps its text's width in a
  // wrapping row of tick boxes (flex: 1 would squash it to nothing there).
  label: { flexGrow: 1, flexShrink: 1 },
})
