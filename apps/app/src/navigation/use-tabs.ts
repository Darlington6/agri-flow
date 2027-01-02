import { router, useSegments } from 'expo-router'
import { useEffect, useMemo, useRef } from 'react'

import { useAuth } from '@/auth'

import { useBrandBehind } from './tab-bar'
import { ALL_TABS, landingTab, overflowFor, TAB_ROOT, tabHref, tabsFor, type Destination, type TabName } from './tabs'

/** The signed-in person's tabs, and what's left for Home. Changes only when their roles do. */
export function useTabs(): { shown: TabName[]; overflow: Destination[] } {
  const { user } = useAuth()
  const key = (user?.roles ?? []).map((r) => r.slug).join(',')
  return useMemo(() => {
    const roles = key ? key.split(',') : []
    return { shown: tabsFor(roles), overflow: overflowFor(roles) }
  }, [key])
}

/**
 * True on the screen a tab opens on (Orders, in the Orders tab), where the tab
 * bar is the way around and a Back link would lead nowhere. The same screen
 * opened from Home keeps its Back link. On a laptop the sidebar is always
 * there, so every page it opens counts, as in the web demo.
 */
export function useIsTabRoot(): boolean {
  const segments = useSegments() as string[]
  const sidebar = useBrandBehind()
  const at = segments.indexOf('(tabs)')
  if (at < 0) return false
  const tab = segments[at + 1]?.replace(/^\((.*)\)$/, '$1') as TabName | undefined
  if (!tab || !ALL_TABS.includes(tab)) return false
  const rest = segments.slice(at + 2).filter((s) => s !== 'index')
  if (rest.length !== 1) return false
  return rest[0] === TAB_ROOT[tab] || (sidebar && SIDEBAR_PAGES.has(rest[0]))
}

/** The pages the laptop sidebar opens: the tabs' first screens, Harvests and Settings. */
const SIDEBAR_PAGES = new Set<string>([...Object.values(TAB_ROOT), 'harvests', 'account'])

/**
 * Moves a page opened by its address into its own tab, once, on arrival, so
 * the right tab is lit and there's no Back link to nowhere (see `landingTab`).
 */
export function useLandInTab(shown: TabName[]) {
  const segments = useSegments() as string[]
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    const tab = landingTab(segments, shown)
    if (tab) router.replace(tabHref(tab))
  }, [segments, shown])
}
