import { isClosingSwipe, isOpeningSwipe, openness, settlesOpen } from './menu-swipe'

describe('the menu swipe', () => {
  it('opens for a sideways swipe to the right from the left half of the screen', () => {
    expect(isOpeningSwipe(40, 30, 5, 390)).toBe(true)
    expect(isOpeningSwipe(190, 30, 5, 390)).toBe(true)
  })

  it('leaves scrolling, small moves, swipes to the left and the right half alone', () => {
    expect(isOpeningSwipe(40, 30, 20, 390)).toBe(false) // mostly down: scrolling
    expect(isOpeningSwipe(40, 8, 0, 390)).toBe(false) // not yet a swipe
    expect(isOpeningSwipe(40, -30, 0, 390)).toBe(false)
    expect(isOpeningSwipe(300, 30, 0, 390)).toBe(false)
  })

  it('closes for a sideways swipe to the left', () => {
    expect(isClosingSwipe(-30, 5)).toBe(true)
    expect(isClosingSwipe(30, 5)).toBe(false)
    expect(isClosingSwipe(-30, 40)).toBe(false)
  })

  it('follows the finger, within shut and open', () => {
    expect(openness(128, 256, 0)).toBe(0.5)
    expect(openness(400, 256, 0)).toBe(1)
    expect(openness(-64, 256, 1)).toBe(0.75)
    expect(openness(-400, 256, 1)).toBe(0)
  })

  it('on letting go, a flick decides, otherwise the nearer side', () => {
    expect(settlesOpen(0.2, 0.8)).toBe(true)
    expect(settlesOpen(0.9, -0.8)).toBe(false)
    expect(settlesOpen(0.6, 0)).toBe(true)
    expect(settlesOpen(0.4, 0)).toBe(false)
  })
})
