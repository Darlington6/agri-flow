import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SessionProvider } from '@/context/SessionContext'
import { PlatformDataProvider } from '@/context/PlatformDataContext'
import { addDays } from '@/lib/date'
import { ContractDetailPage } from './contracts/ContractDetailPage'
import { DeliveryPage } from './DeliveryPage'

function open(path: string, session: Record<string, unknown>) {
  localStorage.setItem('agriflow.demo-session', JSON.stringify(session))
  render(
    <SessionProvider>
      <PlatformDataProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/delivery" element={<DeliveryPage />} />
            <Route path="/contracts/:id" element={<ContractDetailPage />} />
          </Routes>
        </MemoryRouter>
      </PlatformDataProvider>
    </SessionProvider>,
  )
}

const DRIVER = { role: 'Delivery Partner', name: 'Theogene', deliveryPartnerId: 'DP-002' }
const COOP = { role: 'Cooperative', name: 'Akua', cooperativeId: 'G001' }
const BUYER = { role: 'Buyer', name: 'Didier', buyerId: 'B001' }

const section = (name: string) => screen.getByRole('heading', { name }).closest('section')!

describe('the job board', () => {
  beforeEach(() => localStorage.clear())

  it('lets a driver book an open job in their region, pick it up and deliver it', async () => {
    open('/delivery', DRIVER)
    const openJobs = within(section('Open jobs'))
    expect(openJobs.getByText('Irish potatoes, grade A, 16 tonnes')).toBeInTheDocument()
    expect(openJobs.queryByText(/Beans, grade A/)).not.toBeInTheDocument() // Northern Province
    await userEvent.click(openJobs.getByRole('button', { name: 'Book this job' }))
    expect(screen.getByText('No open jobs in your regions')).toBeInTheDocument()

    const mine = within(section('Your jobs'))
    expect(mine.getAllByText('Booked')).toHaveLength(2)
    const potatoes = mine.getByText('Irish potatoes, grade A, 16 tonnes').closest('li')!
    expect(within(potatoes).getByRole('link', { name: /Call Kayonza Growers/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/^tel:\+250/),
    )
    await userEvent.click(within(potatoes).getByRole('button', { name: 'Picked up' }))
    await userEvent.click(within(potatoes).getByRole('button', { name: 'Delivered' }))
    expect(within(potatoes).getByText(/Waiting for Kigali Fresh Foods Ltd. to confirm/)).toBeInTheDocument()
  })

  it('won’t let a driver give a job back days before pickup, and says who to call', async () => {
    open('/delivery', DRIVER)
    const avocados = within(section('Your jobs')).getByText('Avocados, grade A, 10 tonnes').closest('li')!
    await userEvent.click(within(avocados).getByRole('button', { name: 'Give it back' }))
    expect(within(avocados).getByRole('alert')).toHaveTextContent(
      'too close to the pickup to give it back (the last day was',
    )
    expect(within(avocados).getByRole('alert')).toHaveTextContent("Call Kayonza Growers' Cooperative")
    expect(within(avocados).queryByRole('button', { name: 'Give it back' })).not.toBeInTheDocument()
  })
})

describe('transport on a contract', () => {
  beforeEach(() => localStorage.clear())

  it('shows the booked driver and their number to the cooperative', () => {
    open('/contracts/AG-188', COOP)
    expect(screen.getByText('Booked')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Call Eastern Freight Movers/ })).toBeInTheDocument()
  })

  it('lets the cooperative cancel a job nobody has booked and post a new one', async () => {
    open('/contracts/AG-204', COOP)
    expect(screen.getByText('Waiting for a driver')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel the job' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel the job' }))
    await userEvent.click(screen.getByRole('button', { name: 'Ask for transport' }))
    expect(screen.getByLabelText('Pickup province')).toHaveValue('Eastern Province')
    expect(screen.getByLabelText('Deliver to')).toHaveValue('Kigali, Kimihurura depot')
    await userEvent.type(screen.getByLabelText('Pickup day'), addDays(new Date().toISOString().slice(0, 10), 9))
    await userEvent.type(screen.getByLabelText(/Fee for the driver/), '40000')
    await userEvent.click(screen.getByRole('button', { name: 'Post the job' }))
    expect(screen.getByText('Waiting for a driver')).toBeInTheDocument()
    expect(screen.getByText(/RWF 40,000, paid to the driver/)).toBeInTheDocument()
  })

  it('shows the buyer the job they’re receiving, without asking for another', () => {
    open('/contracts/AG-204', BUYER)
    expect(screen.getByText('Waiting for a driver')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask for transport' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel the job' })).not.toBeInTheDocument()
  })
})
