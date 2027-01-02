import { useLocalSearchParams } from 'expo-router'

import { ListingDetail } from '@/screens/marketplace/detail'

export default function ListingRoute() {
  const { id, photos } = useLocalSearchParams<{ id: string; photos?: 'failed' | 'off' }>()
  return <ListingDetail id={Number(id)} photos={photos} />
}
