import { useLocalSearchParams } from 'expo-router'

import { Orders } from '@/screens/orders'

export default function OrdersRoute() {
  const { side } = useLocalSearchParams<{ side?: string }>()
  return <Orders side={side === 'buying' || side === 'selling' ? side : undefined} />
}
