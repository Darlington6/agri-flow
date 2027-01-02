import { useState, useRef, useEffect, useMemo } from 'react'
import { Menu, Bell, ChevronDown, LogOut, Compass } from 'lucide-react'
import { useSession } from '@/context/SessionContext'
import { scopedNotifications } from '@/lib/scope'

export function Topbar({ onMenuClick, onTourClick }: { onMenuClick: () => void; onTourClick?: () => void }) {
  const { session, logout } = useSession()
  const [notifOpen, setNotifOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const notifRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const unread = useMemo(() => scopedNotifications(session).filter((n) => !n.read), [session])

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false)
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  return (
    <header className="relative z-30 flex h-16 shrink-0 items-center justify-between border-b border-ink-100 bg-surface/70 px-4 backdrop-blur-sm sm:px-6">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="rounded-lg p-2 text-ink-600 hover:bg-ink-50 lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      <div className="flex items-center gap-2">
        {onTourClick && (
          <button
            type="button"
            onClick={onTourClick}
            className="flex items-center gap-1.5 rounded-lg p-2 text-sm font-medium text-ink-600 hover:bg-ink-50"
          >
            <Compass className="h-5 w-5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Tour</span>
          </button>
        )}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setNotifOpen((v) => !v)}
            className="relative rounded-lg p-2 text-ink-600 hover:bg-ink-50"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" />
            {unread.length > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-2 w-2 rounded-full bg-status-risk" />
            )}
          </button>
          {notifOpen && (
            <div className="absolute right-0 z-20 mt-2 w-80 rounded-2xl border border-ink-100 bg-surface p-2 shadow-[var(--shadow-card-hover)]">
              <p className="px-2 py-1.5 text-xs font-semibold tracking-wide text-ink-500 uppercase">
                Risk alerts &amp; notifications
              </p>
              <div className="max-h-80 scrollbar-thin overflow-y-auto">
                {unread.map((n) => (
                  <div key={n.id} className="rounded-xl px-2 py-2 hover:bg-ink-50">
                    <p className="text-sm font-medium text-ink-800">{n.title}</p>
                    <p className="mt-0.5 text-xs text-ink-600">{n.message}</p>
                  </div>
                ))}
                {unread.length === 0 && <p className="px-2 py-3 text-sm text-ink-500">No alerts for you right now.</p>}
              </div>
            </div>
          )}
        </div>

        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 rounded-xl border border-ink-100 py-1.5 pr-2.5 pl-1.5 hover:bg-ink-50"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-700 text-xs font-semibold text-white">
              {session?.name?.[0] ?? 'A'}
            </span>
            <span className="hidden text-left sm:block">
              <span className="block text-sm leading-tight font-medium text-ink-800">{session?.name}</span>
              <span className="block text-[11px] leading-tight text-ink-500">{session?.role}</span>
            </span>
            <ChevronDown className="h-4 w-4 text-ink-500" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 z-20 mt-2 w-48 rounded-2xl border border-ink-100 bg-surface p-1.5 shadow-[var(--shadow-card-hover)]">
              <button
                onClick={logout}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-ink-600 hover:bg-ink-50"
              >
                <LogOut className="h-4 w-4" />
                Switch role
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
