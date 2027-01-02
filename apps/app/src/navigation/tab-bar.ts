import { createContext, useContext } from 'react'

/**
 * True inside the tabs. The tab bar already keeps clear of the phone's
 * navigation bar, so screens inside it mustn't pad for it again.
 */
export const TabBarContext = createContext(false)

export function useInTabs(): boolean {
  return useContext(TabBarContext)
}

/**
 * True when the layout draws the canvas and the brand marks behind everything
 * (the web's laptop layout, so the glow runs under the see-through sidebar);
 * screens then leave theirs out.
 */
export const BrandBehindContext = createContext(false)

export function useBrandBehind(): boolean {
  return useContext(BrandBehindContext)
}
