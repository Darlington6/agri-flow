import { colors, type Palette } from './colors'
import { useScheme } from './preference'

export { colors, type ColorRole, type ColorScheme, type Palette } from './colors'
export {
  fontFiles,
  fonts,
  maxContentWidth,
  radius,
  space,
  type,
  type TextVariant,
  wideContentWidth,
} from './typography'

export { ThemePreferenceProvider, useScheme, useThemePreference, type ThemeChoice } from './preference'

/** The colour roles for the current light or dark setting. */
export function usePalette(): Palette {
  return colors[useScheme()]
}
