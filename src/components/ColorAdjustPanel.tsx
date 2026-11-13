import {
  colorAdjustIsDefault,
  DEFAULT_COLOR_ADJUST,
  type ColorAdjustOptions,
} from '../lib/adjustColor'
import { COLOR_PRESETS, SMART_PALETTE_MODES } from '../lib/colorPresets'
import type { ExtractedPalette, PaletteRemapMode } from '../lib/extractPalette'
import { rgbToHex } from '../lib/colorUtils'
import './ColorAdjustPanel.css'

type SliderDef = {
  key: keyof ColorAdjustOptions
  label: string
  min: number
  max: number
  defaultValue: number
  format: (v: number) => string
}

const LIGHT_SLIDERS: SliderDef[] = [
  { key: 'exposure', label: '曝光', min: -100, max: 100, defaultValue: 0, format: (v) => (v > 0 ? `+${v}` : `${v}`) },
  { key: 'brightness', label: '亮度', min: -100, max: 100, defaultValue: 0, format: (v) => (v > 0 ? `+${v}` : `${v}`) },
  { key: 'contrast', label: '对比度', min: -100, max: 100, defaultValue: 0, format: (v) => (v > 0 ? `+${v}` : `${v}`) },
  { key: 'gamma', label: '伽马', min: 50, max: 200, defaultValue: 100, format: (v) => `${v}%` },
  { key: 'shadows', label: '阴影', min: -100, max: 100, defaultValue: 0, format: (v) => (v > 0 ? `+${v}` : `${v}`) },
  { key: 'highlights', label: '高光', min: -100, max: 100, defaultValue: 0, format: (v) => (v > 0 ? `+${v}` : `${v}`) },
]

const COLOR_SLIDERS: SliderDef[] = [
  { key: 'saturation', label: '饱和度', min: 0, max: 200, defaultValue: 100, format: (v) => `${v}%` },
  { key: 'hue', label: '色相', min: -180, max: 180, defaultValue: 0, format: (v) => (v > 0 ? `+${v}°` : `${v}°`) },
  { key: 'vibrance', label: '自然饱和', min: -100, max: 100, defaultValue: 0, format: (v) => (v > 0 ? `+${v}` : `${v}`) },
  { key: 'temperature', label: '色温', min: -100, max: 100, defaultValue: 0, format: (v) => (v > 0 ? `暖 ${v}` : v < 0 ? `冷 ${-v}` : '0') },
  { key: 'tint', label: '色调', min: -100, max: 100, defaultValue: 0, format: (v) => (v > 0 ? `绿 ${v}` : v < 0 ? `品 ${-v}` : '0') },
]

const FX_SLIDERS: SliderDef[] = [
  { key: 'sepia', label: '复古褐', min: 0, max: 100, defaultValue: 0, format: (v) => `${v}%` },
  { key: 'fade', label: '褪色', min: 0, max: 100, defaultValue: 0, format: (v) => `${v}%` },
  { key: 'vignette', label: '暗角', min: 0, max: 100, defaultValue: 0, format: (v) => `${v}%` },
  { key: 'sharpen', label: '锐化', min: 0, max: 100, defaultValue: 0, format: (v) => `${v}%` },
]

function SliderGroup({
  title,
  sliders,
  options,
  disabled,
  onChange,
}: {
  title: string
  sliders: SliderDef[]
  options: ColorAdjustOptions
  disabled: boolean
  onChange: (patch: Partial<ColorAdjustOptions>) => void
}) {
  return (
    <>
      <h3 className="color-subheading">{title}</h3>
      {sliders.map(({ key, label, min, max, defaultValue, format }) => (
        <label key={key} className="slider-row">
          <span>
            {label}
            <strong>{format(options[key] as number)}</strong>
          </span>
          <input
            type="range"
            min={min}
            max={max}
            disabled={disabled}
            value={options[key] as number}
            onChange={(e) =>
              onChange({
                [key]: Number(e.target.value),
                presetId: 'none',
              })
            }
          />
          <span className="slider-hint">默认 {format(defaultValue)}</span>
        </label>
      ))}
    </>
  )
}

export function ColorAdjustPanel({
  options,
  disabled,
  palette,
  onChange,
  onReset,
}: {
  options: ColorAdjustOptions
  disabled: boolean
  palette: ExtractedPalette | null
  onChange: (opts: ColorAdjustOptions) => void
  onReset: () => void
}) {
  const patch = (p: Partial<ColorAdjustOptions>) =>
    onChange({ ...options, ...p })

  const applyPreset = (presetId: (typeof COLOR_PRESETS)[number]['id']) => {
    const preset = COLOR_PRESETS.find((p) => p.id === presetId)
    if (!preset) return
    onChange({
      ...DEFAULT_COLOR_ADJUST,
      ...preset.options,
      paletteMode: preset.paletteMode ?? 'off',
      paletteStrength: preset.paletteMode ? 72 : 0,
      presetId,
    })
  }

  const applySmartPalette = (mode: PaletteRemapMode) => {
    patch({
      paletteMode: mode,
      paletteStrength: options.paletteStrength > 0 ? options.paletteStrength : 78,
      presetId: 'none',
    })
  }

  return (
    <div className={`color-panel ${disabled ? 'is-disabled' : ''}`}>
      <h3 className="color-subheading">风格预设</h3>
      <div className="preset-grid" role="list">
        <button
          type="button"
          className={`preset-chip ${options.presetId === 'none' ? 'active' : ''}`}
          disabled={disabled}
          onClick={() => onReset()}
        >
          <span className="preset-emoji">◎</span>
          原图
        </button>
        {COLOR_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="listitem"
            className={`preset-chip ${options.presetId === p.id ? 'active' : ''}`}
            disabled={disabled}
            onClick={() => applyPreset(p.id)}
            title={p.label}
          >
            <span className="preset-emoji">{p.emoji}</span>
            {p.label}
          </button>
        ))}
      </div>

      <h3 className="color-subheading">智能配色</h3>
      <p className="hint">
        自动分析画面主色，一键做互补 / 冷暖 / 莫兰迪等映射
      </p>

      {palette && palette.colors.length > 0 ? (
        <>
          <div className="palette-detect">
            <span className="palette-label">识别配色</span>
            <div className="palette-swatches">
              {palette.colors.map((c, i) => (
                <span
                  key={i}
                  className="swatch"
                  style={{
                    backgroundColor: rgbToHex(c.r, c.g, c.b),
                    flex: Math.max(0.35, c.weight * 4),
                  }}
                  title={`${rgbToHex(c.r, c.g, c.b)} · ${Math.round(c.weight * 100)}%`}
                />
              ))}
            </div>
            <span className="palette-meta">
              主色相 {Math.round(palette.dominantHue)}° ·{' '}
              {palette.isWarm ? '偏暖' : '偏冷'} · 明度{' '}
              {Math.round(palette.avgLightness)}
            </span>
          </div>

          <div className="smart-palette-grid">
            {SMART_PALETTE_MODES.map(({ mode, label, desc }) => (
              <button
                key={mode}
                type="button"
                className={`smart-chip ${options.paletteMode === mode ? 'active' : ''}`}
                disabled={disabled}
                onClick={() => applySmartPalette(mode)}
                title={desc}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="slider-row">
            <span>
              映射强度
              <strong>{options.paletteStrength}%</strong>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              disabled={disabled}
              value={options.paletteStrength}
              onChange={(e) =>
                patch({
                  paletteStrength: Number(e.target.value),
                  presetId: 'none',
                })
              }
            />
            <span className="slider-hint">
              {options.paletteMode === 'off'
                ? '选择上方映射模式后生效'
                : `当前：${SMART_PALETTE_MODES.find((m) => m.mode === options.paletteMode)?.label ?? options.paletteMode}`}
            </span>
          </label>

          {options.paletteMode !== 'off' && (
            <button
              type="button"
              className="reset-color-btn subtle"
              disabled={disabled}
              onClick={() => patch({ paletteMode: 'off', paletteStrength: 0 })}
            >
              关闭配色映射
            </button>
          )}
        </>
      ) : (
        <p className="hint">抠图完成后自动识别主色</p>
      )}

      <SliderGroup
        title="光影"
        sliders={LIGHT_SLIDERS}
        options={options}
        disabled={disabled}
        onChange={patch}
      />

      <SliderGroup
        title="色彩"
        sliders={COLOR_SLIDERS}
        options={options}
        disabled={disabled}
        onChange={patch}
      />

      <SliderGroup
        title="特效"
        sliders={FX_SLIDERS}
        options={options}
        disabled={disabled}
        onChange={patch}
      />

      <div className="toggle-row">
        <label className="toggle-chip">
          <input
            type="checkbox"
            checked={options.grayscale}
            disabled={disabled}
            onChange={(e) =>
              patch({ grayscale: e.target.checked, presetId: 'none' })
            }
          />
          黑白
        </label>
        <label className="toggle-chip">
          <input
            type="checkbox"
            checked={options.invert}
            disabled={disabled}
            onChange={(e) =>
              patch({ invert: e.target.checked, presetId: 'none' })
            }
          />
          反相
        </label>
      </div>

      <button
        type="button"
        className="reset-color-btn"
        disabled={disabled || colorAdjustIsDefault(options)}
        onClick={onReset}
      >
        重置全部调色
      </button>
    </div>
  )
}