import { describe, expect, it } from 'vitest'
import { consentFormHtml } from './consentForm'

describe('consentFormHtml', () => {
  it('fills in the farmer, who sets it up and the date, and marks it a draft', () => {
    const html = consentFormHtml({
      farmerName: 'Jeanne Mukamana',
      setUpBy: 'Agnes M.',
      cooperative: 'Abahuzamugambi',
      date: '2026-11-28',
      termsVersion: '2026-11-draft',
    })
    expect(html).toContain('<strong>Jeanne Mukamana</strong>')
    expect(html).toContain('Agnes M., for Abahuzamugambi,')
    expect(html).toContain('2026-11-28')
    expect(html).toContain('Draft: this wording is being reviewed with legal advice.')
    expect(html).toContain('Signature or thumbprint')
  })

  it('never lets typed names become markup', () => {
    const html = consentFormHtml({
      farmerName: '<script>x</script>',
      setUpBy: 'A & B',
      date: '2026-11-28',
      termsVersion: 'v',
    })
    expect(html).not.toContain('<script>x')
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('A &amp; B')
  })
})
