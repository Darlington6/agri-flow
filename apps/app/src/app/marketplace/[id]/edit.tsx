import { useLocalSearchParams } from 'expo-router'

import { ListingForm } from '@/screens/marketplace/form'

export default function EditListingRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <ListingForm id={Number(id)} />
}
