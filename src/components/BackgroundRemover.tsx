import { useCallback, useEffect, useRef, useState } from 'react'
import { DEFAULT_COLOR_ADJUST, type ColorAdjustOptions } from '../lib/adjustColor'
import { type ExtractedPalette } from '../lib/extractPalette'
import {
  type BackgroundMode,
  type RemoveBackgroundOptions,
} from '../lib/removeBackground'
import {
  createImageClient,
  isStaleRenderError,
  type ImageClient,
} from '../lib/imageClient'
import { ColorAdjustPanel } from './ColorAdjustPanel'
import './BackgroundRemover.css'
import './ColorAdjustPanel.css'

const DEFAULT_OPTIONS: RemoveBackgroundOptions = {
  mode: 'black',
  blackThreshold: 15,
  whiteThreshold: 15,
  feather: 0,
}

type WorkflowStep = 'remove' | 'color'

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : '处理失败，请重试'
}

export function BackgroundRemover() {
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [resultUrl, setResultUrl] = useState<string | null>(null)
  const [bgOptions, setBgOptions] = useState<RemoveBackgroundOptions>(DEFAULT_OPTIONS)
  const [colorOptions, setColorOptions] =
    useState<ColorAdjustOptions>(DEFAULT_COLOR_ADJUST)
  const [extractedPalette, setExtractedPalette] =
    useState<ExtractedPalette | null>(null)
  const [processing, setProcessing] = useState(false)
  const [colorProcessing, setColorProcessing] = useState(false)
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(
    null,
  )
  const [error, setError] = useState<string | null>(null)
  const [hasBaseImage, setHasBaseImage] = useState(false)
  // 抠图基准版本号：每次抠图成功递增，驱动渲染 effect 恰好重渲染一次
  const [baseVersion, setBaseVersion] = useState(0)
  const [workflowStep, setWorkflowStep] = useState<WorkflowStep>('remove')

  // 图像处理客户端（Worker 优先，自动降级主线程）。
  // 用 lazy ref 避免 React StrictMode 开发环境的模拟卸载提前 dispose 后继续复用同一个 Worker。
  const clientRef = useRef<ImageClient | null>(null)
  const resultUrlRef = useRef<string | null>(null)
  const loadedFileRef = useRef<File | null>(null)
  const hasBaseRef = useRef(false)
  const renderSeqRef = useRef(0)

  const getClient = useCallback(() => {
    if (!clientRef.current) clientRef.current = createImageClient()
    return clientRef.current
  }, [])

  useEffect(
    () => () => {
      clientRef.current?.dispose()
      clientRef.current = null
    },
    [],
  )

  const revokeResult = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current)
      resultUrlRef.current = null
    }
  }, [])

  const renderFromBase = useCallback(
    async (color: ColorAdjustOptions) => {
      if (!hasBaseRef.current) return
      const client = getClient()
      const seq = ++renderSeqRef.current
      setColorProcessing(true)
      try {
        const blob = await client.render(color)
        if (seq !== renderSeqRef.current) return
        revokeResult()
        const url = URL.createObjectURL(blob)
        resultUrlRef.current = url
        setResultUrl(url)
        setError(null)
      } catch (e) {
        if (isStaleRenderError(e) || seq !== renderSeqRef.current) return
        setError(errMsg(e))
      } finally {
        if (seq === renderSeqRef.current) setColorProcessing(false)
      }
    },
    [getClient, revokeResult],
  )

  const runBackgroundRemoval = useCallback(
    async (source: File, opts: RemoveBackgroundOptions) => {
      const client = getClient()
      setProcessing(true)
      try {
        if (loadedFileRef.current !== source) {
          const { width, height } = await client.load(source)
          loadedFileRef.current = source
          setDimensions({ w: width, h: height })
        }
        const { palette } = await client.removeBackground(opts)
        setExtractedPalette(palette)
        const firstBase = !hasBaseRef.current
        hasBaseRef.current = true
        setHasBaseImage(true)
        setError(null)
        // 仅首次抠图成功时引导到颜色调节步骤，避免在步骤 1 调参时被踢回步骤 2
        if (firstBase) setWorkflowStep('color')
        // 渲染交给 [colorOptions, baseVersion] effect 统一触发，避免首次抠图后重复渲染两次
        setBaseVersion((v) => v + 1)
      } catch (e) {
        setError(errMsg(e))
      } finally {
        setProcessing(false)
      }
    },
    [getClient],
  )

  useEffect(() => {
    if (!file) return
    const timer = window.setTimeout(() => {
      void runBackgroundRemoval(file, bgOptions)
    }, 120)
    return () => window.clearTimeout(timer)
  }, [file, bgOptions, runBackgroundRemoval])

  useEffect(() => {
    if (!hasBaseImage) return
    const timer = window.setTimeout(() => {
      void renderFromBase(colorOptions)
    }, 80)
    return () => window.clearTimeout(timer)
  }, [colorOptions, hasBaseImage, baseVersion, renderFromBase])

  useEffect(() => {
    return () => {
      revokeResult()
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl, revokeResult])

  const onFile = useCallback(
    (incoming: File) => {
      if (!incoming.type.startsWith('image/')) {
        setError('请选择图片文件（PNG / JPG 等）')
        return
      }
      setFile(incoming)
      loadedFileRef.current = null
      hasBaseRef.current = false
      renderSeqRef.current += 1
      setHasBaseImage(false)
      setExtractedPalette(null)
      revokeResult()
      setResultUrl(null)
      setDimensions(null)
      setError(null)
      setColorOptions(DEFAULT_COLOR_ADJUST)
      setWorkflowStep('remove')
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return URL.createObjectURL(incoming)
      })
    },
    [revokeResult],
  )

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      const f = e.dataTransfer.files[0]
      if (f) onFile(f)
    },
    [onFile],
  )

  const download = useCallback(() => {
    if (!resultUrl || !file) return
    const a = document.createElement('a')
    a.href = resultUrl
    a.download = `${file.name.replace(/\.[^.]+$/, '')}-transparent.png`
    a.click()
  }, [resultUrl, file])

  const setMode = (mode: BackgroundMode) =>
    setBgOptions((o) => ({ ...o, mode }))

  const busy = processing || colorProcessing

  return (
    <div className="app">
      <header className="header">
        <div className="logo" aria-hidden>
          ◫
        </div>
        <div>
          <h1>在线图片背景透明化工具</h1>
          <p className="tagline">
            免费把黑色或白色背景转为透明 PNG。图片只在浏览器本地处理，无需上传或登录。
          </p>
          <nav className="header-links" aria-label="页面导航">
            <a href="#tool">开始处理</a>
            <a href="#how-it-works">使用方法</a>
            <a href="#faq">常见问题</a>
          </nav>
        </div>
      </header>

      <main className="layout" id="tool">
        <section className="panel controls">
          <nav className="workflow-steps" aria-label="处理步骤">
            <button
              type="button"
              className={`workflow-step ${workflowStep === 'remove' ? 'active' : ''}`}
              onClick={() => setWorkflowStep('remove')}
            >
              <span className="step-num">1</span>
              <span className="step-text">
                <span className="step-title">移除背景</span>
                <span className="step-desc">抠除黑白底</span>
              </span>
            </button>
            <button
              type="button"
              className={`workflow-step ${workflowStep === 'color' ? 'active' : ''} ${hasBaseImage ? 'ready' : 'locked'}`}
              disabled={!hasBaseImage}
              onClick={() => hasBaseImage && setWorkflowStep('color')}
            >
              <span className="step-num">2</span>
              <span className="step-text">
                <span className="step-title">颜色调节</span>
                <span className="step-desc">
                  {hasBaseImage ? '预设 · 智能配色 · 滑块' : '需先完成步骤 1'}
                </span>
              </span>
            </button>
          </nav>

          {error && (
            <div className="error-banner" role="alert">
              <span>⚠ {error}</span>
              <button
                type="button"
                className="error-dismiss"
                onClick={() => setError(null)}
                aria-label="关闭提示"
              >
                ×
              </button>
            </div>
          )}

          <div className="controls-scroll">
            <h2>上传图片</h2>
            <label
              className="dropzone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={onDrop}
            >
              <input
                type="file"
                accept="image/*"
                className="visually-hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  // 清空 value，保证重选同一文件也能触发 change
                  e.target.value = ''
                  if (f) onFile(f)
                }}
              />
              <span className="dropzone-text">
                {file ? file.name : '点击或拖拽图片到此处'}
              </span>
            </label>

            {workflowStep === 'remove' && (
              <div className="step-panel">
                <h2>步骤 1 · 移除背景</h2>
                <p className="hint">
                  调整模式与阈值，右侧预览会实时更新透明底结果
                </p>

                <h3 className="step-inner-heading">移除模式</h3>
                <div className="mode-group" role="group" aria-label="背景移除模式">
                  {(
                    [
                      ['black', '移除黑色背景'],
                      ['white', '移除白色背景'],
                      ['both', '同时移除黑/白'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={bgOptions.mode === value ? 'active' : ''}
                      onClick={() => setMode(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <h3 className="step-inner-heading">阈值</h3>
                <p className="hint">
                  数值越大，越接近纯黑/纯白的像素也会被抠成透明（0–255）
                </p>

                {(bgOptions.mode === 'black' || bgOptions.mode === 'both') && (
                  <label className="slider-row">
                    <span>
                      黑色阈值
                      <strong>{bgOptions.blackThreshold}</strong>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={128}
                      value={bgOptions.blackThreshold}
                      onChange={(e) =>
                        setBgOptions((o) => ({
                          ...o,
                          blackThreshold: Number(e.target.value),
                        }))
                      }
                    />
                    <span className="slider-hint">
                      RGB 各通道 ≤ {bgOptions.blackThreshold} 时透明
                    </span>
                  </label>
                )}

                {(bgOptions.mode === 'white' || bgOptions.mode === 'both') && (
                  <label className="slider-row">
                    <span>
                      白色阈值
                      <strong>{bgOptions.whiteThreshold}</strong>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={128}
                      value={bgOptions.whiteThreshold}
                      onChange={(e) =>
                        setBgOptions((o) => ({
                          ...o,
                          whiteThreshold: Number(e.target.value),
                        }))
                      }
                    />
                    <span className="slider-hint">
                      RGB 各通道 ≥ {255 - bgOptions.whiteThreshold} 时透明
                    </span>
                  </label>
                )}

                <h3 className="step-inner-heading">边缘羽化</h3>
                <p className="hint">
                  在阈值边界做 alpha 平滑过渡，消除锯齿白/黑边（0 = 硬边）
                </p>
                <label className="slider-row">
                  <span>
                    羽化
                    <strong>{bgOptions.feather}</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={64}
                    value={bgOptions.feather}
                    onChange={(e) =>
                      setBgOptions((o) => ({
                        ...o,
                        feather: Number(e.target.value),
                      }))
                    }
                  />
                  <span className="slider-hint">
                    过渡带宽度 {bgOptions.feather}（越大边缘越柔和）
                  </span>
                </label>

                {hasBaseImage && !processing && (
                  <button
                    type="button"
                    className="next-step-btn"
                    onClick={() => setWorkflowStep('color')}
                  >
                    抠图完成 · 进入颜色调节 →
                  </button>
                )}

                {file && processing && (
                  <p className="step-status processing">正在抠图…</p>
                )}
                {file && !hasBaseImage && !processing && !error && (
                  <p className="step-status">上传后将自动开始抠图</p>
                )}
              </div>
            )}

            {workflowStep === 'color' && (
              <div className="step-panel step-panel-color">
                <button
                  type="button"
                  className="back-step-btn"
                  onClick={() => setWorkflowStep('remove')}
                >
                  ← 返回步骤 1 调整抠图
                </button>

                <h2>步骤 2 · 颜色调节</h2>
                <p className="hint">
                  对透明底上保留的内容调色，可叠加预设与智能配色映射
                </p>

                {!hasBaseImage ? (
                  <div className="step-empty">
                    <p>请先上传图片并完成背景移除</p>
                    <button
                      type="button"
                      className="next-step-btn"
                      onClick={() => setWorkflowStep('remove')}
                    >
                      前往步骤 1 →
                    </button>
                  </div>
                ) : (
                  <ColorAdjustPanel
                    options={colorOptions}
                    disabled={busy}
                    palette={extractedPalette}
                    onChange={setColorOptions}
                    onReset={() => setColorOptions(DEFAULT_COLOR_ADJUST)}
                  />
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            className="download-btn"
            disabled={!resultUrl || busy}
            onClick={download}
          >
            下载 PNG
          </button>

          {dimensions && (
            <p className="meta">
              {dimensions.w} × {dimensions.h}px
              {busy ? ' · 处理中…' : ''}
            </p>
          )}
        </section>

        <section className="panel preview">
          <div className="preview-grid">
            <figure>
              <figcaption>原图</figcaption>
              <div className="frame">
                {previewUrl ? (
                  <img src={previewUrl} alt="原图预览" />
                ) : (
                  <div className="placeholder">等待上传</div>
                )}
              </div>
            </figure>
            <figure>
              <figcaption>
                {workflowStep === 'color' ? '调色后结果' : '透明底结果'}
              </figcaption>
              <div className="frame checkerboard">
                {resultUrl ? (
                  <img src={resultUrl} alt="透明背景结果" />
                ) : (
                  <div className="placeholder">
                    {file ? '处理中…' : '等待上传'}
                  </div>
                )}
                {busy && file && (
                  <div className="frame-busy" aria-hidden>
                    <span className="spinner" />
                  </div>
                )}
              </div>
            </figure>
          </div>
        </section>
      </main>

      <article className="seo-content" aria-labelledby="guide-title">
        <section className="seo-intro">
          <p className="eyebrow">免费 · 本地处理 · 无需登录</p>
          <h2 id="guide-title">什么是图片背景透明化？</h2>
          <p className="direct-answer">
            图片背景透明化是把背景像素的 Alpha
            通道改为透明，同时保留前景内容。本工具按黑白阈值处理图片，可调边缘羽化与颜色，适合背景颜色均匀的图标、商品图和设计素材。
          </p>
          <ul className="feature-list" aria-label="工具特点">
            <li>识别并移除接近纯黑或纯白的背景</li>
            <li>0–128 阈值与 0–64 羽化范围可调</li>
            <li>16 种风格预设、智能配色和光影调节</li>
            <li>通过 Canvas 与 Web Worker 在本地处理</li>
          </ul>
        </section>

        <section id="how-it-works">
          <h2>怎样把图片背景变成透明</h2>
          <ol className="how-to-list">
            <li>
              <strong>上传图片</strong>
              <span>选择 PNG、JPG 或浏览器支持的其他图片格式。</span>
            </li>
            <li>
              <strong>移除黑白背景</strong>
              <span>选择处理模式，再调整阈值与羽化，右侧会实时预览。</span>
            </li>
            <li>
              <strong>调色并下载</strong>
              <span>按需使用预设或智能配色，最后下载带透明通道的 PNG。</span>
            </li>
          </ol>
        </section>

        <section>
          <h2>黑白背景转透明的处理规则</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">模式</th>
                  <th scope="col">像素规则</th>
                  <th scope="col">适合图片</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">移除黑色</th>
                  <td>RGB 各通道不高于黑色阈值</td>
                  <td>黑底图标、线稿、光效素材</td>
                </tr>
                <tr>
                  <th scope="row">移除白色</th>
                  <td>RGB 各通道不低于 255 减白色阈值</td>
                  <td>白底商品图、扫描图、贴纸素材</td>
                </tr>
                <tr>
                  <th scope="row">同时移除</th>
                  <td>满足任一黑色或白色规则</td>
                  <td>同时含纯黑与纯白底色的素材</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="limitation-note">
            <strong>处理限制：</strong>
            这是基于颜色阈值的工具，不是人物或复杂场景的语义分割模型。背景多色、主体与背景颜色接近，或需要保留阴影时，结果可能需要进一步编辑。
          </p>
        </section>

        <section id="faq">
          <h2>图片去背景常见问题</h2>
          <div className="faq-list">
            <details open>
              <summary>怎样把图片背景变成透明？</summary>
              <p>
                上传图片，选择移除黑色、白色或两者，调整阈值与羽化，再下载透明
                PNG。所有计算都在当前浏览器中完成。
              </p>
            </details>
            <details>
              <summary>图片会上传到服务器吗？</summary>
              <p>
                不会。图片通过浏览器的 Canvas 和 Web Worker
                在设备本地处理，工具不会把原图或结果上传到服务器。
              </p>
            </details>
            <details>
              <summary>哪些图片适合转换为透明背景？</summary>
              <p>
                背景接近纯黑或纯白、主体与背景反差明显的图标、商品图和素材效果最好。复杂场景或多色背景不适合基于阈值的处理。
              </p>
            </details>
            <details>
              <summary>处理后可以下载什么格式？</summary>
              <p>
                结果以 PNG 格式下载，因为 PNG 支持透明 Alpha 通道。JPG
                不支持透明背景。
              </p>
            </details>
          </div>
        </section>
      </article>

      <footer className="footer">
        免费使用 · 图片不会上传到服务器 · 需要支持 JavaScript、Web Worker 和
        HTML Canvas 的现代浏览器
      </footer>
    </div>
  )
}
