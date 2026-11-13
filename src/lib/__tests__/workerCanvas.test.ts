import { afterEach, describe, expect, it, vi } from 'vitest'
import { imageBitmapToImageData } from '../workerCanvas'

class FakeBitmap {
  width = 10
  height = 12
  closed = false

  close() {
    this.closed = true
    this.width = 0
    this.height = 0
  }
}

class FakeContext {
  getImageDataArgs: [number, number, number, number] | null = null

  drawImage() {
    // Fake canvas context for the worker bitmap decode test.
  }

  getImageData(x: number, y: number, width: number, height: number): ImageData {
    this.getImageDataArgs = [x, y, width, height]
    return new ImageData(new Uint8ClampedArray(width * height * 4), width, height)
  }
}

class FakeOffscreenCanvas {
  static latestContext: FakeContext | null = null

  width: number
  height: number

  constructor(width: number, height: number) {
    this.width = width
    this.height = height
  }

  getContext() {
    const context = new FakeContext()
    FakeOffscreenCanvas.latestContext = context
    return context
  }
}

describe('imageBitmapToImageData', () => {
  afterEach(() => {
    FakeOffscreenCanvas.latestContext = null
    vi.unstubAllGlobals()
  })

  it('reads bitmap dimensions before close so getImageData never receives 0x0', () => {
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas)

    const bitmap = new FakeBitmap()
    const imageData = imageBitmapToImageData(bitmap as unknown as ImageBitmap)

    expect(bitmap.closed).toBe(true)
    expect(imageData.width).toBe(10)
    expect(imageData.height).toBe(12)
    expect(FakeOffscreenCanvas.latestContext?.getImageDataArgs).toEqual([
      0,
      0,
      10,
      12,
    ])
  })
})
