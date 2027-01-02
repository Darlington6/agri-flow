// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { showCurrentYear } from '../src/lib/year'

describe('showCurrentYear', () => {
  it('replaces the built year with the current one', () => {
    document.body.innerHTML = '<p>© <span data-current-year>2026</span> AgriFlow</p>'
    showCurrentYear(document, new Date(2027, 0, 1))
    expect(document.body.textContent).toBe('© 2027 AgriFlow')
  })

  it('leaves other text alone', () => {
    document.body.innerHTML = '<p id="p">Founded 2026</p>'
    showCurrentYear(document, new Date(2030, 5, 1))
    expect(document.getElementById('p')?.textContent).toBe('Founded 2026')
  })
})
