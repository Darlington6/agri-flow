import {
  LayoutDashboard,
  ClipboardList,
  FileSignature,
  Sprout,
  Warehouse,
  CloudSun,
  Wallet,
  Store,
  ShoppingBasket,
  Truck,
  Crown,
  Sparkles,
  Settings,
  type LucideIcon,
} from 'lucide-react'
import type { DemoRole } from '@/types'
import { UsersThree } from './icons'
import { navKeysForRole, type NavKey } from '@/lib/permissions'

export interface NavItem {
  key: NavKey
  label: string
  to: string
  icon: LucideIcon
}

export const primaryNav: NavItem[] = [
  { key: 'dashboard', label: 'Overview', to: '/dashboard', icon: LayoutDashboard },
  { key: 'demand', label: 'Demand', to: '/buyers', icon: ClipboardList },
  { key: 'farmers', label: 'Farmers', to: '/farmers', icon: UsersThree },
  { key: 'contracts', label: 'Contracts', to: '/contracts', icon: FileSignature },
  { key: 'production', label: 'Production', to: '/production', icon: Sprout },
  { key: 'harvest', label: 'Harvest', to: '/harvest', icon: Warehouse },
  { key: 'climate', label: 'Climate', to: '/climate', icon: CloudSun },
  { key: 'finance', label: 'Finance', to: '/finance', icon: Wallet },
  { key: 'marketplace', label: 'Marketplace', to: '/marketplace', icon: Store },
  { key: 'orders', label: 'Orders', to: '/orders', icon: ShoppingBasket },
  { key: 'delivery', label: 'Job Board', to: '/delivery', icon: Truck },
  { key: 'executive', label: 'Executive', to: '/executive', icon: Crown },
  { key: 'copilot', label: 'AI Copilot', to: '/copilot', icon: Sparkles },
]

export const secondaryNav: NavItem[] = [{ key: 'settings', label: 'Settings', to: '/settings', icon: Settings }]

// Per-role label overrides for nav items whose default wording doesn't fit
// every role — e.g. a Farmer's "Farmers" link really means "my own profile."
const LABEL_OVERRIDES: Partial<Record<DemoRole, Partial<Record<NavKey, string>>>> = {
  Farmer: { farmers: 'My Farm' },
  Cooperative: { farmers: 'Members' },
}

export function navForRole(role: DemoRole): NavItem[] {
  const allowed = new Set(navKeysForRole(role))
  const overrides = LABEL_OVERRIDES[role]
  return primaryNav
    .filter((item) => allowed.has(item.key))
    .map((item) => (overrides?.[item.key] ? { ...item, label: overrides[item.key]! } : item))
}

// On phones, a bar along the bottom (as in the Expo app): Home, the three
// pages each role uses most, and More for everything else (the sidebar).
const BOTTOM_NAV: Record<DemoRole, NavKey[]> = {
  Farmer: ['dashboard', 'marketplace', 'contracts', 'orders'],
  Buyer: ['dashboard', 'marketplace', 'contracts', 'orders'],
  Cooperative: ['dashboard', 'farmers', 'marketplace', 'contracts'],
  'Delivery Partner': ['dashboard', 'delivery', 'marketplace', 'orders'],
  'Field Agent': ['dashboard', 'farmers', 'marketplace', 'orders'],
  'Platform Admin': ['dashboard', 'marketplace', 'contracts', 'orders'],
  'Super Admin': ['dashboard', 'marketplace', 'contracts', 'orders'],
}

// Shorter words where the bar is narrow.
const SHORT_LABELS: Partial<Record<NavKey, string>> = { dashboard: 'Home', marketplace: 'Market', delivery: 'Jobs' }

export function bottomNavForRole(role: DemoRole): NavItem[] {
  const items = navForRole(role)
  return BOTTOM_NAV[role]
    .map((key) => items.find((item) => item.key === key))
    .filter((item): item is NavItem => Boolean(item))
    .map((item) => ({ ...item, label: SHORT_LABELS[item.key] ?? item.label }))
}
