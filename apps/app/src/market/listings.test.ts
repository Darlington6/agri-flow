import { columnsFor, formatMoney, NO_FILTERS, plainNumber, queryFor } from './listings'

describe('the marketplace helpers', () => {
  it('turns filters into the API’s query', () => {
    expect(queryFor(NO_FILTERS)).toBe('')
    expect(
      queryFor({ ...NO_FILTERS, category: 'produce', search: ' potatoes kayonza ', sort: 'price-low', mine: true }),
    ).toBe('?category=produce&search=potatoes%20kayonza&sort=price-low&mine=1')
    expect(queryFor({ ...NO_FILTERS, includeSold: true, region: 'Eastern Province' })).toBe(
      '?region=Eastern%20Province&include_sold=1',
    )
  })

  it('says numbers and money plainly', () => {
    expect(plainNumber('1.20')).toBe('1.2')
    expect(plainNumber('40.00')).toBe('40')
    expect(formatMoney('380000.00', 'RWF')).toBe('RWF 380,000')
  })

  it('fits more cards on wider screens', () => {
    expect(columnsFor(390)).toBe(1)
    expect(columnsFor(768)).toBe(2)
    expect(columnsFor(1024)).toBe(3)
    expect(columnsFor(1440)).toBe(4)
  })
})
