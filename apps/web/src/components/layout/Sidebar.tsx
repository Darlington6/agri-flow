import { NavLink } from 'react-router-dom'
import { HelpCircle } from 'lucide-react'
import clsx from 'clsx'
import { LogoMark } from '@/components/brand/LogoMark'
import { brand } from '@/config/brand'
import { navForRole, secondaryNav } from './navigation'
import { ComingSoonBadge } from '@/components/ui'
import { useSession } from '@/context/SessionContext'

/**
 * `translucent` (the laptop's sidebar) lets the glowing mark behind the page
 * show through; the phone's drawer stays solid over the page.
 */
export function Sidebar({ onNavigate, translucent = false }: { onNavigate?: () => void; translucent?: boolean }) {
  const { session } = useSession()
  const primaryNav = navForRole(session?.role ?? 'Platform Admin')

  return (
    <div
      className={clsx(
        'flex h-full w-64 shrink-0 flex-col border-r border-ink-100',
        translucent ? 'bg-surface/60 backdrop-blur-sm' : 'bg-surface',
      )}
    >
      <div className="flex items-center gap-2 px-5 py-5">
        <LogoMark className="h-10" />
        <div>
          <p className="font-display text-lg leading-tight font-semibold text-ink-900">{brand.name}</p>
          <p className="text-[11px] leading-tight text-ink-500">{brand.country} pilot</p>
        </div>
      </div>

      <nav className="flex-1 scrollbar-thin overflow-y-auto px-3 py-2">
        <ul className="flex flex-col gap-0.5">
          {primaryNav.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive ? 'bg-primary-50 text-primary-800' : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900',
                  )
                }
              >
                <item.icon className="h-[18px] w-[18px]" />
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>

        <div className="my-3 h-px bg-ink-100" />

        <ul className="flex flex-col gap-0.5">
          {secondaryNav.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive ? 'bg-primary-50 text-primary-800' : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900',
                  )
                }
              >
                <item.icon className="h-[18px] w-[18px]" />
                {item.label}
              </NavLink>
            </li>
          ))}
          <li>
            <div className="flex cursor-default items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-500">
              <HelpCircle className="h-[18px] w-[18px]" />
              Help
              <ComingSoonBadge className="ml-auto" />
            </div>
          </li>
        </ul>
      </nav>

      <div className="border-t border-ink-100 px-5 py-4">
        <div className="flex items-center gap-2 text-xs font-medium text-ink-600">
          <span className="h-1.5 w-1.5 rounded-full bg-status-good" />
          Pilot Simulation
        </div>
      </div>
    </div>
  )
}
