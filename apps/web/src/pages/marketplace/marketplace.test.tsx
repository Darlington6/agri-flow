import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SessionProvider } from '@/context/SessionContext'
import { PlatformDataProvider } from '@/context/PlatformDataContext'
import { MarketplacePage } from '@/pages/MarketplacePage'
import { ListingDetailPage } from './ListingDetailPage'
import { EditListingPage, NewListingPage } from './ListingFormPage'

beforeAll(() => {
  // jsdom has no object URLs.
  URL.createObjectURL = vi.fn((blob: Blob) => `blob:${(blob as File).name ?? 'file'}`)
  URL.revokeObjectURL = vi.fn()
})

function open(path: string, session: Record<string, unknown>) {
  localStorage.setItem('agriflow.demo-session', JSON.stringify(session))
  render(
    <SessionProvider>
      <PlatformDataProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/marketplace" element={<MarketplacePage />} />
            <Route path="/marketplace/new" element={<NewListingPage />} />
            <Route path="/marketplace/:id" element={<ListingDetailPage />} />
            <Route path="/marketplace/:id/edit" element={<EditListingPage />} />
          </Routes>
        </MemoryRouter>
      </PlatformDataProvider>
    </SessionProvider>,
  )
}

const BUYER = { role: 'Buyer', name: 'Didier', buyerId: 'B001' }
const FARMER = { role: 'Farmer', name: 'Aline', farmerId: 'F001' }

describe('the marketplace', () => {
  beforeEach(() => localStorage.clear())

  it('shows everything for sale, with photos where there are some, and filters it', async () => {
    open('/marketplace', BUYER)
    expect(screen.getByText('11 listings')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Crates of tomatoes/ })).toBeInTheDocument()
    expect(screen.getAllByText('No photo yet').length).toBeGreaterThan(0)
    // Buyers browse; they don't sell.
    expect(screen.queryByRole('link', { name: 'New listing' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: /Equipment/ }))
    expect(screen.getByText('2 listings')).toBeInTheDocument()
    expect(screen.getByText(/Drying tarpaulins/)).toBeInTheDocument()

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search the marketplace' }), 'threshing machine')
    expect(screen.getByText('Nothing matches')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('11 listings')).toBeInTheDocument()
  })

  it('folds the filters away under a button that counts the ones on', async () => {
    open('/marketplace', BUYER)
    const toggle = screen.getByRole('button', { name: /^Filters/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('combobox', { name: 'Crop' })).toBeNull()

    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show sold' }))
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'price-low')

    await userEvent.click(toggle)
    expect(screen.queryByRole('checkbox', { name: 'Show sold' })).toBeNull()
    expect(toggle).toHaveAccessibleName('Filters, 2 on')

    // Clear filters, in the panel, turns them all off at once.
    await userEvent.click(toggle)
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(toggle).toHaveAccessibleName('Filters')
    expect(screen.getByRole('checkbox', { name: 'Show sold' })).not.toBeChecked()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
  })

  it('lets a buyer say they’re interested, with how much and a message', async () => {
    open('/marketplace/ML-001', BUYER)
    expect(screen.getByRole('heading', { name: /Irish potatoes, grade A/ })).toBeInTheDocument()
    expect(screen.getByText('RWF 380,000 / tonne')).toBeInTheDocument()
    // Ordering comes first; a question is one step away.
    expect(screen.getByRole('button', { name: 'Place order' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Just a question/ }))
    await userEvent.type(screen.getByLabelText(/How much would you like/), '1')
    await userEvent.type(screen.getByLabelText(/Message to the seller/), 'I can collect on Friday.')
    await userEvent.click(screen.getByRole('button', { name: 'I’m interested' }))
    expect(screen.getByText(/Sent. Jean Mugabo will see your message/)).toBeInTheDocument()
  })

  it('lets a farmer list a recorded harvest, with photos, and manage it', async () => {
    open('/marketplace/new', FARMER)
    expect(screen.getByText(/Selling as Aline Uwase/)).toBeInTheDocument()

    await userEvent.selectOptions(
      screen.getByLabelText(/Start from a harvest you recorded/),
      screen.getAllByRole('option', { name: /Irish potatoes, 24 bags/ })[0],
    )
    expect(screen.getByLabelText('Title')).toHaveValue('Irish potatoes, grade A: 24 bags of 100 kg')
    expect(screen.getByLabelText('Quantity')).toHaveValue(24)

    const photo = new File(['jpeg'], 'potatoes.jpg', { type: 'image/jpeg' })
    await userEvent.upload(screen.getByLabelText('Photos or a video'), photo)
    expect(await screen.findByText('Cover')).toBeInTheDocument()
    // A file the picker's filter would hide ("All files" on a phone) is still refused.
    fireEvent.change(screen.getByLabelText('Photos or a video'), {
      target: { files: [new File(['x'], 'notes.pdf', { type: 'application/pdf' })] },
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('notes.pdf: Add photos')

    // Province and district come from the farmer's profile.
    expect(screen.getByLabelText('District')).toHaveValue('Kayonza')
    await userEvent.click(screen.getByRole('button', { name: 'Post listing' }))
    expect(screen.getByText('Enter how much there is and the price.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Price per bag/), '40000')
    await userEvent.click(screen.getByRole('button', { name: 'Post listing' }))

    expect(
      await screen.findByRole('heading', { name: 'Irish potatoes, grade A: 24 bags of 100 kg' }),
    ).toBeInTheDocument()
    expect(screen.getByText('RWF 40,000 / bag')).toBeInTheDocument()
    expect(screen.getByText(/Your listing: 0 open orders, and 0 people interested/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Mark reserved' }))
    expect(
      within(screen.getByRole('heading', { name: /24 bags/ }).parentElement!).getByText('Reserved'),
    ).toBeInTheDocument()
  })

  it('lets a seller edit their listing, and delete it after asking', async () => {
    open('/marketplace/ML-010', { role: 'Cooperative', name: 'Akua', cooperativeId: 'G001' })
    await userEvent.click(screen.getByRole('link', { name: 'Edit' }))
    expect(screen.getByRole('heading', { name: 'Edit listing' })).toBeInTheDocument()
    expect(screen.getByText('Cover')).toBeInTheDocument() // its photo comes along
    const price = screen.getByLabelText(/Price per crate/)
    await userEvent.clear(price)
    await userEvent.type(price, '20000')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('RWF 20,000 / crate')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Delete this listing?')
    await userEvent.click(screen.getByRole('button', { name: 'Delete it' }))
    expect(await screen.findByText('10 listings')).toBeInTheDocument()
  })

  it('doesn’t let anyone else edit a listing', () => {
    open('/marketplace/ML-010/edit', FARMER)
    expect(screen.getByRole('heading', { name: /Tomatoes, peppers/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
  })

  it('takes things outside the categories, saying what they are', async () => {
    open('/marketplace/new', FARMER)
    await userEvent.click(screen.getByLabelText('Other'))
    await userEvent.type(screen.getByLabelText('Title'), 'Beeswax: 5 kg')
    await userEvent.type(screen.getByLabelText('Quantity'), '5')
    await userEvent.type(screen.getByLabelText(/Price per kg/), '6000')
    await userEvent.click(screen.getByRole('button', { name: 'Post listing' }))
    expect(screen.getByText('Say what you’re selling.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('What is it?'), 'Beeswax')
    await userEvent.click(screen.getByRole('button', { name: 'Post listing' }))
    expect(await screen.findByRole('heading', { name: 'Beeswax: 5 kg' })).toBeInTheDocument()
    expect(screen.getAllByText('Beeswax').length).toBeGreaterThan(0)
  })

  it('keeps selling to farmers and cooperatives', () => {
    open('/marketplace/new', BUYER)
    expect(screen.getByRole('heading', { name: 'Marketplace' })).toBeInTheDocument()
  })
})
