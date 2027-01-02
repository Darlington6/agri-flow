import { Stack } from 'expo-router'

import { useBrandBehind } from '@/navigation/tab-bar'
import { usePalette } from '@/theme'

// Every tab is this one group, so a screen opened from any tab (an order from
// Home, a contract from Contracts) stays in that tab, with the tab bar below.
// Each tab opens on its own screen; Home is the default.
export const unstable_settings = {
  anchor: 'home',
  jobs: { anchor: 'deliveries' },
  members: { anchor: 'members' },
  farmers: { anchor: 'set-up-farmers' },
  marketplace: { anchor: 'marketplace' },
  contracts: { anchor: 'contracts' },
  orders: { anchor: 'orders' },
}

export default function TabStack() {
  const palette = usePalette()
  // Clear when the layout draws the brand behind (the web on a laptop).
  const background = useBrandBehind() ? 'transparent' : palette.canvas
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: background } }} />
}
