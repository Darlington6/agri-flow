import { useLocalSearchParams } from 'expo-router'

import { ContractDetail } from '@/screens/contracts/detail'

export default function ContractRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <ContractDetail id={Number(id)} />
}
