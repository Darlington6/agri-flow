import { Redirect } from 'expo-router'

// The tab bar's More opens the menu rather than a screen, so this route is
// never shown; it's here because every tab needs one. Reaching it by address
// goes Home.
export default function MoreRoute() {
  return <Redirect href="/home" />
}
