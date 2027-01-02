import { SymbolView } from 'expo-symbols'

import { SYMBOLS, type IconName } from './icon-names'

/**
 * An icon in the colour given: SF Symbols on iOS, Material Symbols on Android
 * (the font the tab bar already ships, so nothing extra to download).
 * Decorative: whatever it sits in carries the name.
 */
export function Icon({ name, color, size = 24 }: { name: IconName; color: string; size?: number }) {
  const symbol = SYMBOLS[name]
  return <SymbolView name={{ ios: symbol.sf, android: symbol.md }} tintColor={color} size={size} aria-hidden />
}
