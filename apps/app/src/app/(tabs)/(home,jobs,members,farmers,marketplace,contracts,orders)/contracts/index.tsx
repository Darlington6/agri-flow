import { useLocalSearchParams } from 'expo-router'

import { Contracts } from '@/screens/contracts'

export default function ContractsRoute() {
  const { tab } = useLocalSearchParams<{ tab?: string }>()
  return <Contracts tab={tab === 'buy' || tab === 'sell' || tab === 'mine' ? tab : undefined} />
}
