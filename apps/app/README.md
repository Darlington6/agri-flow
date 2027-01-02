# AgriFlow app (`apps/app`)

One Expo app for iOS, Android and the web, on the same API and accounts as everything else. Real features are
built here; the older web app (`apps/web`) stays as the demo until its screens move over.

## Running it

From the repo root, `npm run dev` starts this app alongside the site and the web app. Metro runs on
http://localhost:8081. In its terminal:

- press `w` to open the web version in your browser;
- scan the QR code with **Expo Go** (iOS/Android) to open it on your phone, which must be on the same network.

To run only this app: `pnpm --filter @agriflow/app dev`.

**Signing in needs the API** (`docker compose up -d postgres redis mailpit api`, see the root README). In
development the app finds it on port 8000 of the computer running Expo, so a phone on the same Wi-Fi reaches it
too. Codes show in a "Dev mode" box on screen, in Metro's terminal and in Mailpit (http://localhost:8025). For
staging and production builds, set `EXPO_PUBLIC_API_URL`.

## Checks

The root commands that CI runs cover this app too:

| Command                              | What it does here                                                  |
| ------------------------------------ | ------------------------------------------------------------------ |
| `pnpm run lint`                      | oxlint                                                             |
| `pnpm run build`                     | `tsc --noEmit` (tests included), then `expo export --platform web` |
| `pnpm run test`                      | Jest with `jest-expo` and React Native Testing Library             |
| `pnpm run format:check`              | Prettier                                                           |
| `pnpm --filter @agriflow/app doctor` | `expo-doctor`: checks package versions match the Expo SDK          |

Add packages with `npx expo install <package>` (from `apps/app`), not `pnpm add`, so versions match the SDK.

## How it's put together

```
src/
  app/          routes only (Expo Router): every file here is a screen address
  screens/      what each route shows; a route file just renders its screen
  components/   shared building blocks: Text, Button, TextField, PhoneField, ChoiceField, ChipGroup,
                Checkbox, Sheet, Message, Screen, LogoMark, LogoGlow
  auth/         the API's endpoints, the saved session and useAuth()
  onboarding/   setting up an account: its types and rules (which steps, which roles)
  market/       the marketplace's and orders' types and helpers
  contracts/    contracts' and transport jobs' types
  lib/          plain helpers: the API address, phone numbers, Google, secure storage
  theme/        colour roles (light/dark), typefaces, sizes and spacing
  i18n/         languages, dictionaries and t()
  test/         test helpers (a fake API and storage) and the route tests
```

**Signing in.** Email first, phone one tap away; both send a 6-digit code (the email also has a link, for the
web app). Continue with Google uses the same redirect as the web app in the web version (`src/lib/google.ts`),
and Google's own sign-in on the device in iOS and Android builds (`src/lib/google-native.ts`, with
`@react-native-google-signin/google-signin`). That needs native code Expo Go doesn't have, so the button only
shows in a development or store build (below). The API checks the token the same way, against its list of
client IDs (`GOOGLE_CLIENT_IDS`), which includes the iOS client. The layout (`src/app/_layout.tsx`) shows the start and sign-in screens to people signed out, the welcome
steps to accounts not set up yet (or with new terms to agree to), and the tabs after that, and moves between them
by itself.

**Tabs, top bar and menu.** Signed in, the app is a tab bar: the system's own on iOS and Android
(`src/app/(tabs)/_layout.tsx`, Expo Router's native tabs: Liquid Glass on iOS 26, floating over the content;
Material 3 on Android with every label showing; icons from SF Symbols and Material Symbols through
`expo-symbols`), and on the web a bar along the bottom of a phone (`_layout.web.tsx`, drawing its own icons so
nothing is downloaded). Each person gets five (`src/navigation/tabs.ts`): Home, the three screens their roles
use most, and More. A farmer, buyer or admin has Market, Contracts and Orders; a cooperative Members, Market and
Contracts; a delivery partner Jobs, Market and Orders; a field agent Farmers, Market and Orders. More opens the
menu (`src/navigation/menu.tsx`) from the left: the web demo's sidebar (256px), each role's lines in the demo's
order (`menuFor`), greyed with "Soon" where the app has no screen yet. On iOS and Android a swipe to the right on a tab's first screen pulls it out and a swipe to the left closes it (`useMenuSwipe`, the rules in `src/navigation/menu-swipe.ts`; React Native's own touch handling, nothing added). More is a `disabled` native tab, so
pressing it opens the menu instead of switching. Each tab's first screen has a top bar (`TopBar`): ☰ for the
menu, notifications (`src/screens/notifications.tsx`, nothing sent yet) and the account as the person's first
initial. From 1024px the web shows the menu as a see-through sidebar instead of the bottom bar and ☰, and pins the top bar across every screen, both over the glowing mark (drawn once by the layout, fixed to the window). Every tab is one
shared route group, `(tabs)/(home,jobs,…)/`, so a screen opened from a tab stays in it with the bar below, and
the URLs are the same as before (`/orders`, `/contracts/12`); a page opened by its address moves into its own
tab on arrival (`landingTab`), as the router would otherwise put it in the first group by name. Screens further in
have a Back button (`BackLink`: an outlined pill inside the tabs, a teal link on sign-in and sign-up); on a laptop
it scrolls with the page under the pinned top bar, and pages the sidebar opens have none (`useIsTabRoot`).
`Screen`'s `intro` and `sticky` slots give a band that stays at the top while the rest scrolls (the
marketplace's search and categories). Every screen
has the glowing mark at the top left and the faint mark at the bottom right (`Screen`), clipped to the screen.
Android's back button goes back a screen, then to Home, and leaves the app only from Home.

**Setting up an account.** The same steps as the web app's, one per screen: who they are (full name and date of
birth as on their ID, and optionally gender, all kept private for verification later, plus the shorter name
other people see; someone under 18 also gives a parent or guardian's name, relationship and phone number),
country and language, a role and its details, a phone number (skippable; not asked of
phone sign-ups) and the terms. Each step saves as it's answered, so someone can stop and carry on later on any
device; the API says where they got to. Staff skip the role step; someone already set up only sees new terms.
Back (top left, and Android's back button) steps back through it. It needs a connection, and says so when
there isn't one.

**Your account.** Behind the top bar's initial, as on the web (`src/screens/account`): how they sign in, adding the phone (a texted
code) or email (a link, opened on any device) they don't have yet; the name others see, country and language;
their roles with details to edit, and adding another role (the setup's role step); and light, dark or the
device's setting, kept on this device (`src/theme/preference.tsx`, which also tells iOS and Android, so the
keyboard and Android's bottom bar match).

**Harvests.** Farmers record harvests (crop, quantity in kg, tonnes, bags or crates, grade, date, note) and see
totals by crop and grade for a period they choose; a cooperative's manager sees its confirmed members' totals
and records for members without a phone (`src/screens/harvests`, rules in `src/production/harvests.ts`, a copy
of the web app's). Dates are typed as day, month and year (`DateField`), the same on every platform.

**Setting up accounts for farmers.** Cooperative managers and field agents set up accounts for farmers without a
smartphone (`src/screens/assisted`): who they are, their phone if any, their farm, and their agreement, by a code
they read out or a signed paper form (printed with `expo-print`, photographed with `expo-image-picker`).

**Contracts.** The Contracts tab (`src/screens/contracts`), on the API's `/api/v1/contracts/`, as in the web demo: a
buyer posts what they're looking to buy, a farmer or cooperative a harvest they're looking to sell, and the other
side offers on it. Whoever posted accepts an offer (their signature, after ticking "I agree") and whoever offered
signs to start the contract. Then the supplier records deliveries, the buyer confirms each arrived and marks it
paid, and the supplier confirms the payment; a cooperative shares its contract among confirmed members. Once
agreed, each side can call the other.

**Deliveries.** A delivery partner's Jobs tab, and in the menu for everyone else (`src/screens/deliveries`), on `/api/v1/deliveries/jobs/`: a delivery partner sees the
open job board for the regions they serve, books a job, marks it picked up and delivered, and can give it back
within 30 minutes of booking or up to 7 days before pickup. A contract's or order's page has a Transport card to
ask for a driver, follow the job, call the driver and confirm it arrived. The fee is paid outside the app.

**Offline.** The session (the API's two tokens) and the account's details are saved in secure storage: the
keychain on iOS, the keystore on Android, `localStorage` on the web. The app opens signed in from them straight
away, then checks with the API in the background, and again whenever the app comes back to the front. No
connection is never a reason to sign someone out; only the API refusing the session is (`src/auth/api.ts`).

**Look.** Screens use colour roles (`canvas`, `surface`, `text`, `muted`, `action`, …) from `src/theme`, never
raw colours. The roles match the web app's (`src/theme/colors.test.ts` compares them). Fonts are the site's
Fraunces and IBM Plex Sans, bundled with the app so they work offline; on native each weight is its own font
family, so use the `Text` variants rather than `fontWeight`.

**Every device.** `Screen` scrolls when content doesn't fit (small phones, large text) and keeps content to a
readable width on tablets and desktop browsers. Buttons are at least 48 px tall.

**Languages.** Every string on screen goes through `t('key')` from `useI18n()`; English in
`src/i18n/dictionaries/en.ts` is the source. The codes match what the API stores on an account (`en`, `fr`, `rw`,
`sw`, `tw`). To add a language, translate `en.ts` into a new dictionary, have a native speaker review it, then set
it in `src/i18n/languages.ts`. Until then, people who use that language see English: machine translation isn't
good enough, especially for Kinyarwanda and Twi.

**Logo.** Taken from `packages/design-tokens/assets/logos`, never copied. The app icon and splash screen use
the same files.

## Development builds

Expo Go runs everything except Google's sign-in on the device. For that, build the app once with EAS
(`eas.json`) and install it instead of Expo Go; it then loads your code from Metro like Expo Go does
(`npm run dev`, then open the app). Rebuild only when native packages or `app.json` change: the marketplace
added `expo-image-manipulator` (photos are shrunk on the phone before they upload) and `expo-video`, so builds
made before it need making again.

```bash
npx eas-cli login                                         # once
npx eas-cli build --profile development-simulator --platform ios   # the iOS simulator
npx eas-cli build --profile development --platform android        # an Android phone or emulator
npx eas-cli build --profile development --platform ios            # an iPhone (needs an Apple Developer account)
```

The app is `com.agriflow.app` on both. Google's OAuth clients are made in the same Google Cloud project as
the web client: an iOS one for that bundle identifier, and an Android one for that package and the signing
key's SHA-1 (`npx eas-cli credentials -p android`). The iOS client ID is written in `src/lib/google-native.ts`
and `app.config.ts` (which turns it into the URL scheme iOS needs; `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` swaps it)
and is in the API's `GOOGLE_CLIENT_IDS`. Client IDs are public, not secrets.

## Not set up yet

- Store builds (EAS production): needs Apple and Google Play developer accounts.
- Android's adaptive icon reuses the square app icon; it needs artwork with the mark inside Android's safe zone.
- Hosting the web version.
