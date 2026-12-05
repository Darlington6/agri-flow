import { fitWithin, preparePhoto, videoFile, videoProblem } from './media'

const mockResize = jest.fn()
const mockSaveAsync = jest.fn(async () => ({ uri: 'file:///small.jpg', width: 1600, height: 1200 }))
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => ({ resize: mockResize, renderAsync: async () => ({ saveAsync: mockSaveAsync }) }),
  },
}))

describe('listing photos and videos', () => {
  beforeEach(() => mockResize.mockClear())

  it('shrinks big photos to 1600 px on the long side, never enlarging', async () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })

    expect(await preparePhoto({ uri: 'file:///big.jpg', width: 4032, height: 3024 })).toEqual({
      uri: 'file:///small.jpg',
      name: 'photo.jpg',
      type: 'image/jpeg',
    })
    expect(mockResize).toHaveBeenCalledWith({ width: 1600, height: 1200 })
    expect(mockSaveAsync).toHaveBeenCalledWith({ compress: 0.75, format: 'jpeg' })

    mockResize.mockClear()
    await preparePhoto({ uri: 'file:///small.jpg', width: 1200, height: 900 })
    expect(mockResize).not.toHaveBeenCalled()
  })

  it('takes one short video', () => {
    expect(videoProblem({ duration: 45_000, fileSize: 20_000_000 })).toBeNull()
    expect(videoProblem({ duration: 75_000 })).toBe('long')
    expect(videoProblem({ duration: 30_000, fileSize: 80 * 1024 * 1024 })).toBe('large')
    expect(videoFile({ uri: 'file:///v.mov', mimeType: 'video/quicktime', fileName: 'v.mov' })).toEqual({
      uri: 'file:///v.mov',
      name: 'v.mov',
      type: 'video/quicktime',
    })
  })
})
