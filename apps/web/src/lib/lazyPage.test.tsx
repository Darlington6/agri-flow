import { render, screen } from '@testing-library/react'
import { Suspense } from 'react'
import { describe, expect, it } from 'vitest'
import { page } from './lazyPage'

function Hello() {
  return <p>Hello</p>
}

describe('page', () => {
  it('shows the page its module exports by name', async () => {
    const Page = page(async () => ({ Hello }), 'Hello')
    render(
      <Suspense fallback={<p>Loading</p>}>
        <Page />
      </Suspense>,
    )
    expect(await screen.findByText('Hello')).toBeInTheDocument()
  })

  it('keeps loading, instead of failing, while a reload fetches a new release', async () => {
    // What Vite hands back once reloadOnStaleRelease has stopped the error.
    const Page = page(async () => undefined as unknown as { Hello: typeof Hello }, 'Hello')
    render(
      <Suspense fallback={<p>Loading</p>}>
        <Page />
      </Suspense>,
    )
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.getByText('Loading')).toBeInTheDocument()
  })
})
