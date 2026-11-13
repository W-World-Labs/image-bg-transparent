import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_COLOR_ADJUST } from '../adjustColor'
import { createImageClient } from '../imageClient'

class FakeWorker {
  static instances: FakeWorker[] = []

  onmessage: ((ev: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  messages: Array<Record<string, unknown>> = []
  terminated = false

  constructor() {
    FakeWorker.instances.push(this)
  }

  postMessage(message: unknown) {
    this.messages.push(message as Record<string, unknown>)
  }

  terminate() {
    this.terminated = true
  }

  reply(message: unknown) {
    this.onmessage?.({ data: message } as MessageEvent)
  }
}

describe('createImageClient worker render handling', () => {
  afterEach(() => {
    FakeWorker.instances = []
    vi.unstubAllGlobals()
  })

  it('unwraps the worker render blob and rejects stale render responses', async () => {
    vi.stubGlobal('OffscreenCanvas', class FakeOffscreenCanvas {})
    vi.stubGlobal('Worker', FakeWorker)

    const client = createImageClient()
    const worker = FakeWorker.instances[0]

    const first = client.render({
      ...DEFAULT_COLOR_ADJUST,
      brightness: 10,
    })
    const second = client.render({
      ...DEFAULT_COLOR_ADJUST,
      brightness: 20,
    })

    expect(worker.messages.map((m) => m.type)).toEqual(['render', 'render'])

    const firstId = worker.messages[0].id as number
    const secondId = worker.messages[1].id as number
    const latestBlob = new Blob(['latest'], { type: 'image/png' })
    const staleBlob = new Blob(['stale'], { type: 'image/png' })

    worker.reply({
      id: secondId,
      ok: true,
      result: { blob: latestBlob },
    })
    await expect(second).resolves.toBe(latestBlob)

    worker.reply({
      id: firstId,
      ok: true,
      result: { blob: staleBlob },
    })
    await expect(first).rejects.toMatchObject({ name: 'StaleRenderError' })

    client.dispose()
    expect(worker.terminated).toBe(true)
  })

  it('Worker 崩溃后自动降级到主线程实现，不再永久挂起', async () => {
    vi.stubGlobal('OffscreenCanvas', class FakeOffscreenCanvas {})
    vi.stubGlobal('Worker', FakeWorker)

    const client = createImageClient()
    const worker = FakeWorker.instances[0]

    const inflight = client.render(DEFAULT_COLOR_ADJUST)
    worker.onerror?.()

    // 挂起请求被降级后的主线程客户端接管：尚未加载图片 → 明确报错而非悬挂
    await expect(inflight).rejects.toThrow('尚未完成背景移除')
    expect(worker.terminated).toBe(true)

    // 后续调用不再发给已死的 Worker
    await expect(client.render(DEFAULT_COLOR_ADJUST)).rejects.toThrow(
      '尚未完成背景移除',
    )
    expect(worker.messages.filter((m) => m.type === 'render')).toHaveLength(1)

    client.dispose()
  })
})
