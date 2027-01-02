import { createLucideIcon } from 'lucide-react'

/**
 * Three people: Lucide's `users` with a second person mirrored on the left,
 * the same as the Expo apps' Members icon (and iOS's person.3, Android's
 * groups). Made with Lucide's own factory, so it takes the same props.
 */
export const UsersThree = createLucideIcon('users-three', [
  ['circle', { cx: '12', cy: '7', r: '3.5', key: 'head' }],
  ['path', { d: 'M6 21v-1.5a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4V21', key: 'body' }],
  ['path', { d: 'M17 3.5a3.5 3.5 0 0 1 0 7', key: 'right-head' }],
  ['path', { d: 'M21 21v-1.5a4 4 0 0 0-2.5-3.7', key: 'right-body' }],
  ['path', { d: 'M7 3.5a3.5 3.5 0 0 0 0 7', key: 'left-head' }],
  ['path', { d: 'M3 21v-1.5a4 4 0 0 1 2.5-3.7', key: 'left-body' }],
])
