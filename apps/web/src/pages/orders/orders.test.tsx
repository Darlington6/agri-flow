import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SessionProvider } from '@/context/SessionContext'
import { PlatformDataProvider } from '@/context/PlatformDataContext'
import { ListingDetailPage } from '@/pages/marketplace/ListingDetailPage'
import { OrderDetailPage } from './OrderDetailPage'
import { OrdersPage } from './OrdersPage'

function open(path: string, session: Record<string, unknown>) {
  localStorage.setItem('agriflow.demo-session', JSON.stringify(session))
  render(
    <SessionProvider>
      <PlatformDataProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/marketplace/:id" element={<ListingDetailPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/orders/:id" element={<OrderDetailPage />} />
          </Routes>
        </MemoryRouter>
      </PlatformDataProvider>
    </SessionProvider>,
  )
}

const BUYER = { role: 'Buyer', name: 'Didier', buyerId: 'B001' }
const COOP = { role: 'Cooperative', name: 'Akua', cooperativeId: 'G001' }
const ADMIN = { role: 'Platform Admin', name: 'Desmond' }

describe('marketplace orders', () => {
  beforeEach(() => localStorage.clear())

  it('lets a buyer order from a listing and follow it', async () => {
    open('/marketplace/ML-001', BUYER) // 1.2 tonnes of potatoes at 380,000, fixed price
    const quantity = screen.getByLabelText(/How much\? \(tonnes, up to 1.2 tonnes\)/)
    await userEvent.type(quantity, '2')
    expect(screen.getByRole('alert')).toHaveTextContent('Only 1.2 tonnes available.')
    expect(screen.getByRole('button', { name: 'Place order' })).toBeDisabled()

    await userEvent.clear(quantity)
    await userEvent.type(quantity, '0.5')
    expect(screen.getByText('RWF 190,000')).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText(/Deliver it to me/))
    await userEvent.type(screen.getByLabelText(/Note to the seller/), 'To our Kimihurura store, please.')
    await userEvent.click(screen.getByRole('button', { name: 'Place order' }))

    expect(await screen.findByRole('heading', { name: /Irish potatoes, grade A/ })).toBeInTheDocument()
    expect(screen.getByText('New')).toBeInTheDocument()
    expect(screen.getByText('0.5 tonnes at RWF 380,000 / tonne')).toBeInTheDocument()
    expect(screen.getByText(/Waiting for Jean Mugabo/)).toBeInTheDocument()
    expect(screen.getByText('“To our Kimihurura store, please.”')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Message Jean Mugabo'), 'We can pay by mobile money.')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(screen.getByText('We can pay by mobile money.')).toBeInTheDocument()
  })

  it('shows a seller what to answer first, and lets them counter', async () => {
    open('/orders', COOP)
    const selling = screen.getByRole('button', { name: /Selling/ })
    expect(selling).toHaveAttribute('aria-pressed', 'true')
    expect(selling).toHaveTextContent('2 to answer')
    const rows = screen.getAllByRole('link')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByText('Your turn')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('link', { name: /Tomatoes, peppers and cucumbers/ }))
    expect(await screen.findByText(/would like 8 crates at RWF 16,000/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Counter-offer' }))
    const price = screen.getByLabelText('Price per crate (RWF)')
    await userEvent.clear(price)
    await userEvent.type(price, '17000')
    expect(screen.getByText('RWF 136,000')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Send counter-offer' }))

    expect(screen.getByText('Counter-offer')).toBeInTheDocument()
    expect(screen.getByText(/Waiting for Kigali Fresh Foods Ltd. to answer/)).toBeInTheDocument()
    expect(screen.getByText((_, el) => el?.textContent === 'You made a counter-offer')).toBeInTheDocument()
  })

  it('lets a buyer accept a counter-offer', async () => {
    open('/orders/MO-1003', BUYER)
    expect(screen.getByText('0.5 tonnes at RWF 920,000 / tonne')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Accept the counter-offer' }))
    expect(screen.getByText('Accepted')).toBeInTheDocument()
    expect(screen.getByText(/Collect it from Fidele Twagirayezu, and pay RWF 460,000/)).toBeInTheDocument()
  })

  it('completes an order once the seller marks it handed over and paid', async () => {
    open('/orders/MO-1002', COOP)
    await userEvent.click(screen.getByRole('button', { name: 'Mark handed over' }))
    await userEvent.selectOptions(screen.getByLabelText('How it was paid'), 'cash')
    await userEvent.click(screen.getByRole('button', { name: 'Payment received' }))
    expect(screen.getByText('Handed over and paid. This order is complete.')).toBeInTheDocument()
    expect(screen.getByText(/Received, cash/)).toBeInTheDocument()
  })

  it('lets staff see every order without changing them', async () => {
    open('/orders', ADMIN)
    expect(screen.getAllByRole('link')).toHaveLength(4)
    await userEvent.click(screen.getByRole('link', { name: /Hass avocados/ }))
    expect(await screen.findByText(/as AgriFlow staff/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Message/)).toBeNull()
  })
})
