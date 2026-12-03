import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SessionProvider } from '@/context/SessionContext'
import { PlatformDataProvider } from '@/context/PlatformDataContext'
import { DemoRecordedHarvests } from './DemoRecordedHarvests'

function asRole(session: Record<string, unknown>) {
  localStorage.setItem('agriflow.demo-session', JSON.stringify(session))
  render(
    <SessionProvider>
      <PlatformDataProvider>
        <DemoRecordedHarvests />
      </PlatformDataProvider>
    </SessionProvider>,
  )
}

describe('the demo’s recorded harvests', () => {
  beforeEach(() => localStorage.clear())

  it('shows the farmer theirs and records a new one', async () => {
    asRole({ role: 'Farmer', name: 'Aline', farmerId: 'F001' })
    expect(screen.getByRole('heading', { name: 'Your recorded harvests' })).toBeInTheDocument()
    // The last three months: 24 bags of 100 kg (A) and 1.2 tonnes (B) of Irish potatoes.
    expect(screen.getByText('3.6 t')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Quantity (kg)'), '400')
    await userEvent.click(screen.getByRole('button', { name: 'Record harvest' }))
    expect(await screen.findByText('4 t')).toBeInTheDocument()
  })

  it('shows the cooperative its members, and records for one', async () => {
    asRole({ role: 'Cooperative', name: 'Kayonza', cooperativeId: 'G001' })
    expect(screen.getByRole('heading', { name: "Kayonza Growers' Cooperative: members’ harvests" })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Record for Jean Mugabo' })).toBeInTheDocument()
  })

  it('isn’t shown to buyers', () => {
    asRole({ role: 'Buyer', name: 'Didier', buyerId: 'B001' })
    expect(screen.queryByText(/recorded harvests/i)).toBeNull()
  })
})
