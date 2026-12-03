import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SessionProvider } from '@/context/SessionContext'
import { DemoSetUpFarmerPage } from './DemoSetUpFarmerPage'

function asRole(session: Record<string, unknown>) {
  localStorage.setItem('agriflow.demo-session', JSON.stringify(session))
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/farmers/set-up']}>
        <Routes>
          <Route path="/farmers/set-up" element={<DemoSetUpFarmerPage />} />
          <Route path="/farmers" element={<p>Farmer Network</p>} />
        </Routes>
      </MemoryRouter>
    </SessionProvider>,
  )
}

describe('the demo’s setting up a farmer', () => {
  beforeEach(() => localStorage.clear())

  it('opens for a cooperative, saying nothing is saved', async () => {
    asRole({ role: 'Cooperative', name: 'Kayonza', cooperativeId: 'G001' })
    expect(screen.getByRole('heading', { name: 'Set up a farmer’s account' })).toBeInTheDocument()
    expect(screen.getByText(/nothing you enter is saved or sent/)).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'About the farmer' })).toBeInTheDocument()
  })

  it('isn’t for buyers', () => {
    asRole({ role: 'Buyer', name: 'Didier', buyerId: 'B001' })
    expect(screen.getByText('Farmer Network')).toBeInTheDocument()
  })
})
