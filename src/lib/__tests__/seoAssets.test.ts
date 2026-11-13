import { describe, expect, it } from 'vitest'
import html from '../../../index.html?raw'
import llms from '../../../public/llms.txt?raw'
import robots from '../../../public/robots.txt?raw'
import sitemap from '../../../public/sitemap.xml?raw'
import component from '../../components/BackgroundRemover.tsx?raw'

describe('SEO assets', () => {
  it('ships crawlable metadata and structured data in the source HTML', () => {
    expect(html).toContain('<html lang="zh-CN">')
    expect(html).toContain('name="description"')
    expect(html).toContain('rel="canonical"')
    expect(html).toContain('property="og:image"')
    expect(html).toContain('type="application/ld+json"')
    expect(html).toContain('"@type": "WebApplication"')
    expect(html).toContain('"@type": "FAQPage"')
    expect(html).toContain('<h1>在线图片背景透明化工具</h1>')

    const jsonLd = html.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
    )
    expect(jsonLd).not.toBeNull()
    expect(() => JSON.parse(jsonLd?.[1] ?? '')).not.toThrow()
  })

  it('publishes crawler discovery files with the canonical URL', () => {
    const canonical = 'https://image-bg-transparent.pages.dev/'

    expect(robots).toContain(`${canonical}sitemap.xml`)
    expect(sitemap).toContain(`<loc>${canonical}</loc>`)
    expect(llms).toContain(canonical)
  })

  it('keeps FAQ schema aligned with visible FAQ questions', () => {
    const questions = [
      '怎样把图片背景变成透明？',
      '图片会上传到服务器吗？',
      '哪些图片适合转换为透明背景？',
      '处理后可以下载什么格式？',
    ]

    for (const question of questions) {
      expect(html).toContain(question)
      expect(component).toContain(question)
    }
  })
})
