// 图像处理 Web Worker：把抠图/调色/提色板等逐像素运算移出主线程。
// 持有原始解码图与抠图基准图，调色时主线程只发参数、Worker 回传最终 PNG Blob，
// 大 ImageData 不跨线程拷贝。纯算法从 lib 直接复用，解码/导出用 OffscreenCanvas。
import {
  removeBackgroundFromImageData,
  type RemoveBackgroundOptions,
} from './removeBackground'
import {
  applyColorAdjustToImageData,
  type ColorAdjustOptions,
} from './adjustColor'
import {
  extractPaletteFromImageData,
  type ExtractedPalette,
} from './extractPalette'
import { imageBitmapToImageData } from './workerCanvas'

// 用 globalThis 断言访问 Worker 全局，规避 DOM lib 与 webworker lib 的 self 类型冲突
const ctx = globalThis as unknown as {
  postMessage(message: unknown, transfer?: Transferable[]): void
  addEventListener(type: 'message', listener: (ev: MessageEvent) => void): void
}

type WorkerRequest =
  | { id: number; type: 'load'; file: File }
  | { id: number; type: 'remove'; options: RemoveBackgroundOptions }
  | { id: number; type: 'render'; options: ColorAdjustOptions }

type WorkerResponse =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: string }

// Worker 内缓存状态
let sourceImageData: ImageData | null = null // 原始解码（未抠图）
let baseImageData: ImageData | null = null // 抠图后基准
let palette: ExtractedPalette | null = null

// 用 OffscreenCanvas 把 ImageData 导出为 PNG Blob
async function toPngBlob(imageData: ImageData): Promise<Blob> {
  const canvas = new OffscreenCanvas(imageData.width, imageData.height)
  const c2d = canvas.getContext('2d')
  if (!c2d) throw new Error('OffscreenCanvas 2D context unavailable')
  c2d.putImageData(imageData, 0, 0)
  return canvas.convertToBlob({ type: 'image/png' })
}

function reply(res: WorkerResponse) {
  ctx.postMessage(res)
}

ctx.addEventListener('message', (ev: MessageEvent) => {
  const msg = ev.data as WorkerRequest
  void (async () => {
    try {
      if (msg.type === 'load') {
        const bitmap = await createImageBitmap(msg.file)
        sourceImageData = imageBitmapToImageData(bitmap)
        baseImageData = null
        palette = null
        reply({
          id: msg.id,
          ok: true,
          result: { width: sourceImageData.width, height: sourceImageData.height },
        })
      } else if (msg.type === 'remove') {
        if (!sourceImageData) throw new Error('尚未加载图片')
        baseImageData = removeBackgroundFromImageData(sourceImageData, msg.options)
        palette = extractPaletteFromImageData(baseImageData)
        reply({ id: msg.id, ok: true, result: { palette } })
      } else if (msg.type === 'render') {
        if (!baseImageData) throw new Error('尚未完成背景移除')
        const adjusted = applyColorAdjustToImageData(baseImageData, msg.options, palette)
        const blob = await toPngBlob(adjusted)
        reply({ id: msg.id, ok: true, result: { blob } })
      }
    } catch (err) {
      reply({
        id: msg.id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  })()
})
