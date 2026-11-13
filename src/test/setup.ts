// 测试环境初始化：node 下没有浏览器的 ImageData 构造函数，
// 纯算法代码会用到 `new ImageData(data, w, h)` 或 `new ImageData(w, h)`，
// 这里注入一个最小可用的 polyfill，仅在缺失时生效，避免覆盖真实实现。

// 与浏览器 ImageData 一致的最小形状：data / width / height / colorSpace
class ImageDataPolyfill {
  data: Uint8ClampedArray
  width: number
  height: number
  // 浏览器默认色彩空间为 'srgb'，这里保持一致
  colorSpace = 'srgb' as const

  // 重载一：new ImageData(data, width, height?)
  constructor(data: Uint8ClampedArray, width: number, height?: number)
  // 重载二：new ImageData(width, height)
  constructor(width: number, height: number)
  constructor(
    a: Uint8ClampedArray | number,
    b: number,
    c?: number,
  ) {
    if (a instanceof Uint8ClampedArray) {
      // 形式：new ImageData(data, width, height?)
      const width = b
      // 未显式给出高度时，按 data 长度反推（每像素 4 字节 RGBA）
      const height = c ?? a.length / 4 / width
      this.data = a
      this.width = width
      this.height = height
    } else {
      // 形式：new ImageData(width, height)，data 初始化为全 0（透明黑）
      const width = a
      const height = b
      this.data = new Uint8ClampedArray(width * height * 4)
      this.width = width
      this.height = height
    }
  }
}

// 仅当全局未定义 ImageData 时才注入 polyfill
if (typeof (globalThis as { ImageData?: unknown }).ImageData === 'undefined') {
  ;(globalThis as { ImageData?: unknown }).ImageData =
    ImageDataPolyfill as unknown as typeof ImageData
}
