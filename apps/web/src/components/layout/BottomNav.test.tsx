import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SessionProvider } from '@/context/SessionContext'
import { PlatformDataProvider } from '@/context/PlatformDataContext'
import { markTourSeen } from '@/lib/demoTour'
import type { DemoRole } from '@/types'
import { AppLayout } from './AppLayout'
import { bottomNavForRole } from './navigation'

function renderDemoAs(role: DemoRole, session: object = {}) {
  localStorage.setItem('agriflow.demo-session', JSON.stringify({ role, name: 'Aline', ...session }))
  markTourSeen(role)
  return render(
    <SessionProvider>
      <PlatformDataProvider>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<p>Dashboard page</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </PlatformDataProvider>
    </SessionProvider>,
  )
}

describe('bottomNavForRole', () => {
  it.each<[DemoRole, string[]]>([
    ['Farmer', ['Home', 'Market', 'Contracts', 'Orders']],
    ['Buyer', ['Home', 'Market', 'Contracts', 'Orders']],
    ['Cooperative', ['Home', 'Members', 'Market', 'Contracts']],
    ['Delivery Partner', ['Home', 'Jobs', 'Market', 'Orders']],
    ['Field Agent', ['Home', 'Farmers', 'Market', 'Orders']],
    ['Platform Admin', ['Home', 'Market', 'Contracts', 'Orders']],
    ['Super Admin', ['Home', 'Market', 'Contracts', 'Orders']],
  ])('gives a %s the pages they use most, as the Expo app does', (role, labels) => {
    expect(bottomNavForRole(role).map((item) => item.label)).toEqual(labels)
  })
})

describe('the bottom bar', () => {
  beforeEach(() => localStorage.clear())

  it('marks the page open, and More opens the full menu', async () => {
    renderDemoAs('Farmer', { farmerId: 'F001' })
    const bar = screen.getByRole('navigation', { name: 'Main' })
    expect(within(bar).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')

    await userEvent.click(within(bar).getByRole('button', { name: 'More' }))
    expect(screen.getByRole('button', { name: 'Close navigation' })).toBeInTheDocument()
  })
})
