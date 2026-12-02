// 图像处理客户端：封装 Web Worker 为 promise API，并在无 Worker/OffscreenCanvas
// 的环境降级到主线程同步路径。组件只依赖此接口，不直接碰 Worker 或像素算法。
import {
  removeBackgroundFromImageData,
  type RemoveBackgroundOptions,
} from './removeBackground'
import {
  applyColorAdjustToImageData,
  imageDataToPngBlob,
  type ColorAdjustOptions,
} from './adjustColor'
import {
  extractPaletteFromImageData,
  type ExtractedPalette,
} from './extractPalette'

export interface ImageClient {
  /** 加载并解码图片，返回尺寸（缓存原始解码图） */
  load(file: File): Promise<{ width: number; height: number }>
  /** 在原始图上按阈值抠背景并提取主色板 */
  removeBackground(options: RemoveBackgroundOptions): Promise<{ palette: ExtractedPalette }>
  /** 在抠图基准上应用调色，返回 PNG Blob */
  render(options: ColorAdjustOptions): Promise<Blob>
  /** 释放底层资源 */
  dispose(): void
}

type PendingResolvers = {
  resolve: (value: unknown) => void
  reject: (reason: Error) => void
  type: WorkerCallPayload['type']
}

type WorkerCallPayload =
  | { type: 'load'; file: File }
  | { type: 'remove'; options: RemoveBackgroundOptions }
  | { type: 'render'; options: ColorAdjustOptions }

export class StaleRenderError extends Error {
  constructor() {
    super('渲染结果已过期')
    this.name = 'StaleRenderError'
  }
}

export function isStaleRenderError(error: unknown): boolean {
  return error instanceof Error && error.name === 'StaleRenderError'
}

// Worker 致命错误（脚本加载失败/运行时崩溃）：捕获后触发主线程降级
class WorkerFatalError extends Error {
  constructor() {
    super('图像处理 Worker 异常')
    this.name = 'WorkerFatalError'
  }
}

function isWorkerFatalError(error: unknown): boolean {
  return error instanceof Error && error.name === 'WorkerFatalError'
}

function unwrapRenderBlob(result: Blob | { blob: Blob }): Blob {
  if (result instanceof Blob) return result
  if (result.blob instanceof Blob) return result.blob
  throw new Error('Worker 未返回 PNG Blob')
}

// 基于 Web Worker 的实现；若环境不支持则返回 null
function createWorkerClient(): ImageClient | null {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
    return null
  }

  let worker: Worker
  try {
    worker = new Worker(new URL('./imageProcessor.worker.ts', import.meta.url), {
      type: 'module',
    })
  } catch {
    return null
  }

  let seq = 0
  let latestRenderId = 0
  let dead = false
  const pending = new Map<number, PendingResolvers>()

  worker.onmessage = (ev: MessageEvent) => {
    const data = ev.data as
      | { id: number; ok: true; result: unknown }
      | { id: number; ok: false; error: string }
    const p = pending.get(data.id)
    if (!p) return
    pending.delete(data.id)
    if (p.type === 'render' && data.id !== latestRenderId) {
      p.reject(new StaleRenderError())
      return
    }
    if (data.ok) p.resolve(data.result)
    else p.reject(new Error(data.error))
  }

  worker.onerror = () => {
    // Worker 致命错误：标记失效并拒绝所有挂起请求，避免 promise 永久悬挂；
    // 后续调用立即拒绝，由外层 createImageClient 降级到主线程实现
    dead = true
    for (const p of pending.values()) p.reject(new WorkerFatalError())
    pending.clear()
    worker.terminate()
  }

  function call<T>(payload: WorkerCallPayload): Promise<T> {
    if (dead) return Promise.reject(new WorkerFatalError())
    const id = ++seq
    return new Promise<T>((resolve, reject) => {
      if (payload.type === 'render') {
        latestRenderId = id
        for (const [pendingId, p] of pending) {
          if (p.type === 'render') {
            pending.delete(pendingId)
            p.reject(new StaleRenderError())
          }
        }
      }

      pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        type: payload.type,
      })

      try {
        worker.postMessage({ id, ...payload })
      } catch (err) {
        pending.delete(id)
        reject(err instanceof Error ? err : new Error(String(err)))
      }
    })
  }

  return {
    load: (file) => call({ type: 'load', file }),
    removeBackground: (options) => call({ type: 'remove', options }),
    render: async (options) => {
      const result = await call<Blob | { blob: Blob }>({
        type: 'render',
        options,
      })
      return unwrapRenderBlob(result)
    },
    dispose: () => {
      for (const p of pending.values()) {
        p.reject(new Error('图像处理客户端已销毁'))
      }
      pending.clear()
      worker.terminate()
    },
  }
}

// 主线程降级实现：在不支持 Worker 的环境（含 SSR/老浏览器）保证可用
function createMainThreadClient(): ImageClient {
  let source: ImageData | null = null
  let base: ImageData | null = null
  let palette: ExtractedPalette | null = null

  return {
    async load(file) {
      const bitmap = await createImageBitmap(file)
      try {
        const canvas = document.createElement('canvas')
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        const c2d = canvas.getContext('2d', { willReadFrequently: true })
        if (!c2d) throw new Error('Canvas 2D context unavailable')
        c2d.drawImage(bitmap, 0, 0)
        source = c2d.getImageData(0, 0, canvas.width, canvas.height)
        base = null
        palette = null
        return { width: canvas.width, height: canvas.height }
      } finally {
        bitmap.close()
      }
    },
    async removeBackground(options) {
      if (!source) throw new Error('尚未加载图片')
      base = removeBackgroundFromImageData(source, options)
      palette = extractPaletteFromImageData(base)
      return { palette }
    },
    async render(options) {
      if (!base) throw new Error('尚未完成背景移除')
      const adjusted = applyColorAdjustToImageData(base, options, palette)
      return imageDataToPngBlob(adjusted)
    },
    dispose() {
      source = null
      base = null
      palette = null
    },
  }
}

// 对外客户端：优先 Worker；Worker 崩溃时自动降级到主线程并重放
// 已加载文件与抠图参数，调用方无感恢复
export function createImageClient(): ImageClient {
  let inner: ImageClient = createWorkerClient() ?? createMainThreadClient()
  let loadedFile: File | null = null
  let removeOptions: RemoveBackgroundOptions | null = null
  // 单次恢复承诺：多个挂起请求同时失败时只重放一次状态
  let recovering: Promise<void> | null = null

  function recover(): Promise<void> {
    recovering ??= (async () => {
      inner.dispose()
      inner = createMainThreadClient()
      if (loadedFile) {
        await inner.load(loadedFile)
        if (removeOptions) await inner.removeBackground(removeOptions)
      }
    })()
    return recovering
  }

  async function withFallback<T>(op: (client: ImageClient) => Promise<T>): Promise<T> {
    try {
      return await op(inner)
    } catch (err) {
      if (!isWorkerFatalError(err)) throw err
      await recover()
      return op(inner)
    }
  }

  return {
    async load(file) {
      const dims = await withFallback((c) => c.load(file))
      loadedFile = file
      removeOptions = null
      return dims
    },
    async removeBackground(options) {
      const result = await withFallback((c) => c.removeBackground(options))
      removeOptions = options
      return result
    },
    render: (options) => withFallback((c) => c.render(options)),
    dispose() {
      inner.dispose()
      loadedFile = null
      removeOptions = null
    },
  }
}
