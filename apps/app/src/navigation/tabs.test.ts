import { unstable_settings } from '@/app/(tabs)/(home,jobs,members,farmers,marketplace,contracts,orders)/_layout'

import { ALL_TABS, landingTab, menuFor, overflowFor, TAB_ROOT, tabsFor } from './tabs'

describe('tabsFor', () => {
  it.each([
    ['farmer', ['home', 'marketplace', 'contracts', 'orders']],
    ['buyer', ['home', 'marketplace', 'contracts', 'orders']],
    ['cooperative', ['home', 'members', 'marketplace', 'contracts']],
    ['delivery_partner', ['home', 'jobs', 'marketplace', 'orders']],
    ['field_agent', ['home', 'farmers', 'marketplace', 'orders']],
    ['platform_admin', ['home', 'marketplace', 'contracts', 'orders']],
    ['super_admin', ['home', 'marketplace', 'contracts', 'orders']],
  ])('gives a %s the tabs they use most', (role, tabs) => {
    expect(tabsFor([role])).toEqual(tabs)
  })

  it('keeps Home first and room for More: four tabs at most', () => {
    const tabs = tabsFor(['farmer', 'cooperative', 'delivery_partner', 'field_agent'])
    expect(tabs).toEqual(['home', 'jobs', 'members', 'farmers'])
  })

  it('still gives someone with no role yet somewhere to go', () => {
    expect(tabsFor([])).toEqual(['home', 'marketplace', 'orders'])
  })
})

describe('overflowFor', () => {
  it('leaves Home whatever doesn’t fit', () => {
    expect(overflowFor(['cooperative'])).toEqual(['orders'])
    expect(overflowFor(['farmer', 'cooperative', 'delivery_partner'])).toEqual(['contracts', 'orders'])
    expect(overflowFor(['farmer'])).toEqual([])
  })
})

describe('menuFor', () => {
  const keys = (roles: string[]) => menuFor(roles).map((line) => line.key)
  const soon = (roles: string[]) =>
    menuFor(roles)
      .filter((line) => !line.target)
      .map((line) => line.key)

  it.each([
    ['farmer', ['home', 'myFarm', 'contracts', 'harvest', 'climate', 'marketplace', 'orders', 'deliveries', 'copilot']],
    [
      'cooperative',
      ['home', 'members', 'contracts', 'harvest', 'climate', 'marketplace', 'orders', 'deliveries', 'copilot'],
    ],
    [
      'buyer',
      [
        'home',
        'demand',
        'contracts',
        'harvest',
        'climate',
        'finance',
        'marketplace',
        'orders',
        'deliveries',
        'copilot',
      ],
    ],
    [
      'field_agent',
      ['home', 'farmers', 'production', 'harvest', 'climate', 'marketplace', 'orders', 'deliveries', 'copilot'],
    ],
    ['delivery_partner', ['home', 'marketplace', 'orders', 'jobs']],
  ])('gives a %s the web demo’s lines, in its order', (role, lines) => {
    expect(keys([role])).toEqual(lines)
  })

  it('gives admins the demo’s lines, and a super admin Executive too', () => {
    expect(keys(['platform_admin'])).not.toContain('executive')
    expect(keys(['super_admin'])).toContain('executive')
    expect(keys(['super_admin'])).toContain('finance')
  })

  it('merges several roles’ lines without repeats', () => {
    const lines = keys(['farmer', 'cooperative'])
    expect(lines).toEqual([...new Set(lines)])
    expect(lines).toEqual(expect.arrayContaining(['myFarm', 'members']))
  })

  it('marks what the app doesn’t have yet as Soon', () => {
    expect(soon(['farmer'])).toEqual(['myFarm', 'climate', 'copilot'])
    // Harvests are a farmer's and a cooperative's; the rest see it coming.
    expect(soon(['buyer'])).toContain('harvest')
    expect(soon(['platform_admin'])).toContain('farmers')
    expect(soon(['field_agent'])).not.toContain('farmers')
  })
})

describe('the tab group', () => {
  it('opens each tab on its own screen', () => {
    const { anchor, ...groups } = unstable_settings
    expect(anchor).toBe(TAB_ROOT.home)
    for (const tab of ALL_TABS.filter((name) => name !== 'home')) {
      expect(groups[tab as keyof typeof groups]).toEqual({ anchor: TAB_ROOT[tab] })
    }
  })
})

describe('landingTab', () => {
  const shown = tabsFor(['buyer'])

  it('moves a tab’s page opened by its address into that tab', () => {
    expect(landingTab(['(tabs)', '(contracts)', 'marketplace'], shown)).toBe('marketplace')
  })

  it('leaves it where it is when it’s already there, inside a page, or not a tab', () => {
    expect(landingTab(['(tabs)', '(marketplace)', 'marketplace'], shown)).toBeNull()
    expect(landingTab(['(tabs)', '(contracts)', 'marketplace', '[id]'], shown)).toBeNull()
    expect(landingTab(['(tabs)', '(contracts)', 'harvests'], shown)).toBeNull()
    expect(landingTab(['welcome'], shown)).toBeNull()
  })
})
