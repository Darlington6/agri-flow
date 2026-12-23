import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Appearance, Platform, useColorScheme } from 'react-native'

import { getItem, setItem } from '@/lib/secure-storage'

import type { ColorScheme } from './colors'

/** Light, dark, or whatever the device is set to. */
export type ThemeChoice = 'system' | ColorScheme

const STORAGE_KEY = 'agriflow.theme'
const CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark']

interface ThemePreference {
  choice: ThemeChoice
  choose: (choice: ThemeChoice) => void
}

// Without the provider (e.g. in a component's test) the device's setting applies.
const ThemeContext = createContext<ThemePreference>({ choice: 'system', choose: () => {} })

/** Tells iOS and Android too, so the keyboard, alerts and Android's bottom bar match. */
function tellDevice(choice: ThemeChoice) {
  if (Platform.OS === 'web') return
  Appearance.setColorScheme?.(choice === 'system' ? 'unspecified' : choice)
}

/** The account page's Appearance choice, kept on this device. */
export function ThemePreferenceProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>('system')
  // Read while the splash screen shows, so the app opens in the chosen colours.
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let current = true
    getItem(STORAGE_KEY)
      .then((saved) => {
        if (!current || !CHOICES.includes(saved as ThemeChoice)) return
        setChoice(saved as ThemeChoice)
        tellDevice(saved as ThemeChoice)
      })
      .catch(() => null)
      .finally(() => current && setLoaded(true))
    return () => {
      current = false
    }
  }, [])

  const choose = useCallback((next: ThemeChoice) => {
    setChoice(next)
    tellDevice(next)
    void setItem(STORAGE_KEY, next)
  }, [])

  const value = useMemo(() => ({ choice, choose }), [choice, choose])
  return <ThemeContext.Provider value={value}>{loaded ? children : null}</ThemeContext.Provider>
}

export function useThemePreference(): ThemePreference {
  return useContext(ThemeContext)
}

/** Light or dark: the choice, or the device's setting. */
export function useScheme(): ColorScheme {
  const device = useColorScheme()
  const { choice } = useContext(ThemeContext)
  if (choice !== 'system') return choice
  return device === 'dark' ? 'dark' : 'light'
}
