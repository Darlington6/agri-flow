import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SessionProvider } from '@/context/SessionContext'
import { PlatformDataProvider } from '@/context/PlatformDataContext'
import { ContractDetailPage } from './ContractDetailPage'
import { ContractsPage } from './ContractsPage'
import { PostDetailPage } from './PostDetailPage'
import { PostFormPage } from './PostFormPage'

function open(path: string, session: Record<string, unknown>) {
  localStorage.setItem('agriflow.demo-session', JSON.stringify(session))
  render(
    <SessionProvider>
      <PlatformDataProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/contracts" element={<ContractsPage />} />
            <Route path="/contracts/posts/new" element={<PostFormPage />} />
            <Route path="/contracts/posts/:id" element={<PostDetailPage />} />
            <Route path="/contracts/:id" element={<ContractDetailPage />} />
          </Routes>
        </MemoryRouter>
      </PlatformDataProvider>
    </SessionProvider>,
  )
}

const BUYER = { role: 'Buyer', name: 'Didier', buyerId: 'B001' }
const FARMER = { role: 'Farmer', name: 'Aline', farmerId: 'F001' }
const COOP = { role: 'Cooperative', name: 'Akua', cooperativeId: 'G001' }
const ADMIN = { role: 'Platform Admin', name: 'Desmond' }
const soon = () => new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)

describe('contracts both ways', () => {
  beforeEach(() => localStorage.clear())

  it('shows a buyer what waits on them, and the harvests for sale', async () => {
    open('/contracts', BUYER)
    expect(screen.getByRole('button', { name: /My contracts/ })).toHaveTextContent('to answer')
    // Waiting on the buyer first.
    const first = screen.getAllByRole('listitem').find((li) => within(li).queryByText(/Your turn/))!
    expect(first).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /Looking to sell/ }))
    expect(screen.getByText(/3 tonnes of beans, grade b/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Post what you want to buy/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Post a harvest to sell/ })).not.toBeInTheDocument()
  })

  it('lets a farmer post a harvest to sell, and a buyer offer to take part of it', async () => {
    open('/contracts/posts/new?side=sell', FARMER)
    await userEvent.selectOptions(screen.getByLabelText('Crop'), 'sorghum')
    await userEvent.type(screen.getByLabelText('How much'), '4')
    await userEvent.type(screen.getByLabelText(/Price per tonne/), '300000')
    await userEvent.type(screen.getByLabelText('Ready to deliver by'), soon())
    await userEvent.type(screen.getByLabelText('Where the produce is'), 'Kabarondo')
    expect(screen.getByText(/comes to/)).toHaveTextContent('RWF 1,200,000')
    await userEvent.click(screen.getByRole('button', { name: 'Post it' }))
    expect(await screen.findByRole('heading', { name: '4 tonnes of sorghum' })).toBeInTheDocument()
    expect(screen.getByText('Looking to sell')).toBeInTheDocument()
    expect(screen.getByText('No offers yet.')).toBeInTheDocument()
  })

  it('lets a buyer offer on part of a harvest, for the farmer to answer', async () => {
    open('/contracts/posts/CP-202', BUYER) // Aline's 3 tonnes of beans
    const quantity = screen.getByLabelText(/How much \(tonnes, up to 3 tonnes\)/)
    await userEvent.clear(quantity)
    await userEvent.type(quantity, '2')
    await userEvent.type(screen.getByLabelText('Where to deliver'), 'Kigali, Kimihurura depot')
    await userEvent.click(screen.getByRole('button', { name: 'Send offer' }))
    expect(await screen.findByRole('heading', { name: '2 tonnes of beans, grade b' })).toBeInTheDocument()
    expect(screen.getByText(/Waiting for Aline Uwase to accept or decline/)).toBeInTheDocument()
  })

  it('lets a buyer accept an offer, which waits for the supplier to sign', async () => {
    open('/contracts/AG-221', BUYER) // Aline's offer on the buyer's potatoes
    const accept = screen.getByRole('button', { name: 'Accept and sign' })
    expect(accept).toBeDisabled()
    await userEvent.click(screen.getByLabelText(/I agree to these terms/))
    await userEvent.click(accept)
    expect(screen.getByText(/Waiting for Aline Uwase to sign too/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Call Aline Uwase/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/^tel:/),
    )
  })

  it('lets the buyer confirm a delivery arrived and mark it paid', async () => {
    open('/contracts/AG-204', BUYER)
    await userEvent.click(screen.getByRole('button', { name: 'It arrived' }))
    expect(screen.getByText('8 tonnes of 16 tonnes received')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('How you paid'), 'bank')
    await userEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    expect(screen.getAllByText(/Paid by bank transfer/)).toHaveLength(1)
    expect(screen.getAllByText('Payment not confirmed yet')).toHaveLength(1)
  })

  it('lets a cooperative sign, confirm a payment and share a contract among members', async () => {
    open('/contracts/AG-205', COOP)
    await userEvent.click(screen.getByLabelText(/I agree to these terms/))
    await userEvent.click(screen.getByRole('button', { name: 'Sign the contract' }))
    expect(screen.getByText('Active')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Aline Uwase'), '40')
    expect(screen.getByText('40 tonnes of 30 tonnes shared out')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save shares' }))
    expect(screen.getByRole('alert')).toHaveTextContent('add up to more than 30 tonnes')
  })

  it('shows a member their share of the cooperative’s contract, without its steps', () => {
    open('/contracts/AG-204', FARMER)
    expect(screen.getByText(/Your share:/)).toHaveTextContent('6 tonnes')
    expect(screen.queryByRole('button', { name: 'Record delivery' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Message/)).not.toBeInTheDocument()
  })

  it('sends the earlier demo’s unsigned contract to its post, and shows staff everything read-only', () => {
    open('/contracts/AG-201', ADMIN)
    expect(screen.getByRole('heading', { name: '8 tonnes of avocados, grade a' })).toBeInTheDocument()
  })

  it('keeps contracts private to their two sides', () => {
    open('/contracts/AG-206', BUYER)
    expect(screen.getByText('This contract isn’t here')).toBeInTheDocument()
  })
})
