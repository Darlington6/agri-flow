import type { AndroidSymbol, SFSymbol } from 'expo-symbols'

import type { TabName } from '@/navigation/tabs'

export type IconName =
  | TabName
  | 'account'
  | 'menu'
  | 'more'
  | 'bell'
  | 'close'
  | 'demand'
  | 'production'
  | 'harvest'
  | 'climate'
  | 'finance'
  | 'executive'
  | 'copilot'
  | 'settings'
  | 'help'
  | 'produce'
  | 'tractor'
  | 'recycle'
  | 'package'
  | 'camera'
  | 'play'
  | 'pin'
  | 'search'
  | 'sliders'
  | 'plus'
  | 'back'
  | 'grid'

/**
 * iOS SF Symbols and Android Material Symbols for each icon, the nearest to
 * the web demo's Lucide icons (the web draws those itself, in icon.web.tsx).
 * The tab bar uses the same names.
 */
export const SYMBOLS: Record<IconName, { sf: SFSymbol; sfSelected: SFSymbol; md: AndroidSymbol }> = {
  home: { sf: 'square.grid.2x2', sfSelected: 'square.grid.2x2.fill', md: 'dashboard' },
  marketplace: { sf: 'storefront', sfSelected: 'storefront.fill', md: 'storefront' },
  contracts: { sf: 'doc.text', sfSelected: 'doc.text.fill', md: 'contract_edit' },
  orders: { sf: 'basket', sfSelected: 'basket.fill', md: 'shopping_basket' },
  members: { sf: 'person.3', sfSelected: 'person.3.fill', md: 'groups' },
  farmers: { sf: 'person.badge.plus', sfSelected: 'person.badge.plus.fill', md: 'person_add' },
  jobs: { sf: 'truck.box', sfSelected: 'truck.box.fill', md: 'local_shipping' },
  account: { sf: 'person.crop.circle', sfSelected: 'person.crop.circle.fill', md: 'account_circle' },
  menu: { sf: 'line.3.horizontal', sfSelected: 'line.3.horizontal', md: 'menu' },
  more: { sf: 'ellipsis', sfSelected: 'ellipsis', md: 'more_horiz' },
  bell: { sf: 'bell', sfSelected: 'bell.fill', md: 'notifications' },
  close: { sf: 'xmark', sfSelected: 'xmark', md: 'close' },
  demand: { sf: 'list.clipboard', sfSelected: 'list.clipboard.fill', md: 'assignment' },
  production: { sf: 'leaf', sfSelected: 'leaf.fill', md: 'eco' },
  harvest: { sf: 'archivebox', sfSelected: 'archivebox.fill', md: 'warehouse' },
  climate: { sf: 'cloud.sun', sfSelected: 'cloud.sun.fill', md: 'partly_cloudy_day' },
  finance: { sf: 'creditcard', sfSelected: 'creditcard.fill', md: 'account_balance_wallet' },
  executive: { sf: 'crown', sfSelected: 'crown.fill', md: 'workspace_premium' },
  copilot: { sf: 'sparkles', sfSelected: 'sparkles', md: 'auto_awesome' },
  settings: { sf: 'gearshape', sfSelected: 'gearshape.fill', md: 'settings' },
  help: { sf: 'questionmark.circle', sfSelected: 'questionmark.circle.fill', md: 'help' },
  produce: { sf: 'laurel.leading', sfSelected: 'laurel.leading', md: 'grass' },
  tractor: { sf: 'wrench.and.screwdriver', sfSelected: 'wrench.and.screwdriver.fill', md: 'agriculture' },
  recycle: { sf: 'arrow.3.trianglepath', sfSelected: 'arrow.3.trianglepath', md: 'recycling' },
  package: { sf: 'shippingbox', sfSelected: 'shippingbox.fill', md: 'package_2' },
  camera: { sf: 'camera', sfSelected: 'camera.fill', md: 'photo_camera' },
  play: { sf: 'play.circle', sfSelected: 'play.circle.fill', md: 'play_circle' },
  pin: { sf: 'mappin.and.ellipse', sfSelected: 'mappin.and.ellipse', md: 'location_on' },
  search: { sf: 'magnifyingglass', sfSelected: 'magnifyingglass', md: 'search' },
  sliders: { sf: 'slider.horizontal.3', sfSelected: 'slider.horizontal.3', md: 'tune' },
  plus: { sf: 'plus', sfSelected: 'plus', md: 'add' },
  back: { sf: 'arrow.left', sfSelected: 'arrow.left', md: 'arrow_back' },
  grid: { sf: 'square.grid.2x2', sfSelected: 'square.grid.2x2.fill', md: 'grid_view' },
}
