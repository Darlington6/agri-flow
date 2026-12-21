import { useLocalSearchParams } from 'expo-router'

import { OrderDetail } from '@/screens/orders/detail'

export default function OrderRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <OrderDetail id={Number(id)} />
}
