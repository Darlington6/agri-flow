// Which tabs someone sees, from their roles. The tab bar has room for five
// (Android's limit): Home, the three screens their roles use most, and More,
// which opens the menu with everything else. Account is in the top bar.
import type { Href } from 'expo-router'

import type { MessageKey } from '@/i18n'

/** Each tab is a route group, `(tabs)/(name)`, sharing the same screens. */
export type TabName = 'home' | 'marketplace' | 'contracts' | 'orders' | 'members' | 'farmers' | 'jobs'

/** A tab after Home: what a role uses. */
export type Destination = Exclude<TabName, 'home'>

/** Every tab, in the order the layouts declare them (each must be declared, even when hidden). */
export const ALL_TABS: readonly TabName[] = ['home', 'jobs', 'members', 'farmers', 'marketplace', 'contracts', 'orders']

/** The screen each tab opens on: a route in the shared group. */
export const TAB_ROOT: Record<TabName, string> = {
  home: 'home',
  marketplace: 'marketplace',
  contracts: 'contracts',
  orders: 'orders',
  members: 'members',
  farmers: 'set-up-farmers',
  jobs: 'deliveries',
}

export const TAB_LABEL: Record<TabName, MessageKey> = {
  home: 'tabs.home',
  marketplace: 'tabs.marketplace',
  contracts: 'tabs.contracts',
  orders: 'tabs.orders',
  members: 'tabs.members',
  farmers: 'tabs.farmers',
  jobs: 'tabs.jobs',
}

/** The tab's first screen, as an address in its own group (so opening it switches tab). */
export function tabHref(tab: TabName): Href {
  return `/(tabs)/(${tab})/${TAB_ROOT[tab]}` as Href
}

/**
 * The tab a page opened by its address (a deep link, or a refresh on the web)
 * belongs in, when it landed in another. The tabs share their pages, and the
 * router puts a shared page in the first tab by name (/marketplace would open
 * under Contracts). Null when it's already in the right place.
 */
export function landingTab(segments: string[], shown: TabName[]): TabName | null {
  const at = segments.indexOf('(tabs)')
  if (at < 0) return null
  const rest = segments.slice(at + 2).filter((s) => s !== 'index')
  if (rest.length !== 1) return null
  const group = segments[at + 1]?.replace(/^\((.*)\)$/, '$1')
  const tab = shown.find((t) => TAB_ROOT[t] === rest[0])
  return tab && tab !== group ? tab : null
}

/** On the web from this width the tabs become a sidebar holding the whole menu (no More). */
export const SIDEBAR_FROM = 1024

const IN_BAR = 3

const ADMINS = ['platform_admin', 'super_admin']

/** Roles that make and take contracts (and staff, who look after them). */
const CONTRACTS = ['farmer', 'buyer', 'cooperative', ...ADMINS]

/** Everything this person can open, most used first (Home aside). */
export function destinationsFor(roles: readonly string[]): Destination[] {
  const has = (slug: string) => roles.includes(slug)
  const places: Destination[] = []
  if (has('delivery_partner')) places.push('jobs')
  if (has('cooperative')) places.push('members')
  if (has('field_agent')) places.push('farmers')
  // Everyone can browse the marketplace and buy there.
  places.push('marketplace')
  if (roles.some((r) => CONTRACTS.includes(r))) places.push('contracts')
  places.push('orders')
  return places
}

/** The tabs shown before More: Home and the first three destinations. */
export function tabsFor(roles: readonly string[]): TabName[] {
  return ['home', ...destinationsFor(roles).slice(0, IN_BAR)]
}

/** Destinations that didn't fit in the tab bar. */
export function overflowFor(roles: readonly string[]): Destination[] {
  return destinationsFor(roles).slice(IN_BAR)
}

/**
 * A line in the menu. The menu mirrors the web demo's sidebar, role by role
 * and in the same order; lines for screens the app doesn't have yet show
 * greyed, marked "Soon", as the demo does.
 */
export type MenuKey =
  | 'home'
  | 'demand'
  | 'myFarm'
  | 'members'
  | 'farmers'
  | 'contracts'
  | 'production'
  | 'harvest'
  | 'climate'
  | 'finance'
  | 'marketplace'
  | 'orders'
  | 'jobs'
  | 'deliveries'
  | 'executive'
  | 'copilot'

const MENU_ORDER: readonly MenuKey[] = [
  'home',
  'demand',
  'myFarm',
  'members',
  'farmers',
  'contracts',
  'production',
  'harvest',
  'climate',
  'finance',
  'marketplace',
  'orders',
  'jobs',
  'deliveries',
  'executive',
  'copilot',
]

const ADMIN_MENU: MenuKey[] = [
  'home',
  'demand',
  'farmers',
  'contracts',
  'production',
  'harvest',
  'climate',
  'finance',
  'marketplace',
  'orders',
  'copilot',
]

/** Each role's lines, as the web demo's (apps/web/src/lib/permissions.ts). */
const ROLE_MENU: Record<string, MenuKey[]> = {
  farmer: ['home', 'myFarm', 'contracts', 'harvest', 'climate', 'marketplace', 'orders', 'copilot'],
  cooperative: ['home', 'members', 'contracts', 'harvest', 'climate', 'marketplace', 'orders', 'copilot'],
  buyer: ['home', 'demand', 'contracts', 'harvest', 'climate', 'finance', 'marketplace', 'orders', 'copilot'],
  field_agent: ['home', 'farmers', 'production', 'harvest', 'climate', 'marketplace', 'orders', 'copilot'],
  delivery_partner: ['home', 'jobs', 'marketplace', 'orders'],
  platform_admin: ADMIN_MENU,
  super_admin: [...ADMIN_MENU, 'executive'],
}

/** Where a line goes: a tab, a screen, or nowhere yet ("Soon"). */
export type MenuTarget = { tab: TabName } | { href: Href } | null

/**
 * The menu for someone with these roles: every line any of their roles has,
 * in the demo's order. Deliveries is added for those without the Job board,
 * to follow the deliveries of their orders: the app has that screen, the
 * demo has no line for it.
 */
export function menuFor(roles: readonly string[]): { key: MenuKey; target: MenuTarget }[] {
  const has = (slug: string) => roles.includes(slug)
  const keys = new Set<MenuKey>(
    roles.length ? roles.flatMap((r) => ROLE_MENU[r] ?? []) : ['home', 'marketplace', 'orders'],
  )
  keys.add('home')
  if (!keys.has('jobs')) keys.add('deliveries')
  const target = (key: MenuKey): MenuTarget => {
    switch (key) {
      case 'home':
      case 'members':
      case 'contracts':
      case 'marketplace':
      case 'orders':
      case 'jobs':
        return { tab: key }
      case 'farmers':
        return has('field_agent') ? { tab: 'farmers' } : null
      case 'harvest':
        return has('farmer') || has('cooperative') ? { href: '/harvests' } : null
      case 'deliveries':
        return { href: '/deliveries' }
      default:
        return null
    }
  }
  return MENU_ORDER.filter((key) => keys.has(key)).map((key) => ({ key, target: target(key) }))
}
