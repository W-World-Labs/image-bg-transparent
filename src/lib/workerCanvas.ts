export function imageBitmapToImageData(bitmap: ImageBitmap): ImageData {
  const width = bitmap.width
  const height = bitmap.height
  const canvas = new OffscreenCanvas(width, height)
  const c2d = canvas.getContext('2d', { willReadFrequently: true })
  if (!c2d) throw new Error('OffscreenCanvas 2D context unavailable')

  c2d.drawImage(bitmap, 0, 0)
  bitmap.close()
  return c2d.getImageData(0, 0, width, height)
}
