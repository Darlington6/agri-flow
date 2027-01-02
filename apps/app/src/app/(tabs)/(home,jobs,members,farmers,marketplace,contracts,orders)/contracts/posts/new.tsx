import { useLocalSearchParams } from 'expo-router'

import { PostForm } from '@/screens/contracts/post-form'

export default function NewPostRoute() {
  const { side } = useLocalSearchParams<{ side?: string }>()
  return <PostForm side={side === 'sell' ? 'sell' : 'buy'} />
}
