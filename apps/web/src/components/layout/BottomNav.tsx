import { NavLink } from 'react-router-dom'
import { Ellipsis } from 'lucide-react'
import clsx from 'clsx'
import { useSession } from '@/context/SessionContext'
import { bottomNavForRole } from './navigation'

/**
 * The bar along the bottom on phones and tablets, as in the Expo app: Home,
 * the role's three most-used pages, and More, which opens the full menu.
 */
export function BottomNav({ onMore }: { onMore: () => void }) {
  const { session } = useSession()
  const items = bottomNavForRole(session?.role ?? 'Platform Admin')
  const tab = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium'

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-ink-100 bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) => clsx(tab, isActive ? 'text-primary-800' : 'text-ink-500 hover:text-ink-900')}
        >
          {({ isActive }) => (
            <>
              <item.icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.25 : 2} />
              <span className={clsx('max-w-full truncate', isActive && 'font-semibold')}>{item.label}</span>
            </>
          )}
        </NavLink>
      ))}
      <button type="button" onClick={onMore} className={clsx(tab, 'text-ink-500 hover:text-ink-900')}>
        <Ellipsis className="h-[22px] w-[22px]" />
        <span>More</span>
      </button>
    </nav>
  )
}
