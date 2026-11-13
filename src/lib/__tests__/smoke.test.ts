import { describe, it, expect } from 'vitest'

// 冒烟测试：验证测试脚手架与 ImageData polyfill 正常工作
describe('test scaffolding smoke', () => {
  it('ImageData polyfill 已注入并可按 (w, h) 构造', () => {
    // 2x2 像素 * 4 通道(RGBA) = 16 字节
    expect(new ImageData(2, 2).data.length).toBe(16)
  })
})
