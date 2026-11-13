# image-bg-transparent — 图片背景透明化

公开源码：<https://github.com/W-World-Labs/image-bg-transparent>

纯前端工具：将图片的白色 / 黑色背景转为透明 PNG，支持可调阈值与边缘羽化，并可在第二步使用风格预设、智能配色和调节滑块编辑保留内容的颜色。所有图片处理都在浏览器本地完成。基于 **Vite + React + TanStack Router**，可部署到 **Cloudflare Pages**。

## 本地开发

```bash
npm install
npm run dev
```

## 构建

```bash
npm run build
npm run preview
```

## 部署到 Cloudflare Pages

### 方式一：Dashboard

1. 将本仓库连接到自己的 Cloudflare Pages 项目；本仓库不会自动配置或部署生产站点。
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect Git，并选择该仓库
3. 构建设置：
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Node version:** 22（或项目所用版本）

### 方式二：Wrangler CLI

```bash
npm run build
npx wrangler pages deploy dist --project-name=image-bg-transparent
```

## 阈值说明

| 模式 | 规则 |
|------|------|
| 黑色 | `max(R,G,B) ≤ 黑色阈值` 的像素变为透明 |
| 白色 | `min(R,G,B) ≥ 255 - 白色阈值` 的像素变为透明 |
| 同时 | 满足任一规则时按较透明的一侧处理 |

边缘羽化范围为 0–64。羽化为 0 时使用硬阈值；大于 0 时，在阈值边界附近平滑过渡 Alpha，阈值内仍完全透明，过渡带外保留原 Alpha。

图片仅在浏览器本地处理，不会上传服务器。

## SEO / GEO 静态资源

生产构建会直接发布以下抓取入口，避免 SPA fallback 把它们返回成首页 HTML：

- `robots.txt`：允许抓取并声明 sitemap
- `sitemap.xml`：列出规范首页 URL
- `llms.txt`：向支持该约定的 AI 代理提供工具说明与重点链接
- `_headers`：Cloudflare Pages 的安全头与缓存策略

`index.html` 包含首屏可抓取正文、Open Graph / Twitter Card 和与页面可见内容一致的 WebApplication + FAQPage JSON-LD。若更换生产域名，请同步更新这些文件中的 `https://image-bg-transparent.pages.dev/`。


## 验证与公开范围

要求 Node.js 22。GitHub Actions 在标准 PUBLIC Ubuntu runner 上执行原有入口：

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

CI 通过后提供带准确提交号和 SHA-256 的源码工件。不会部署站点，也不上传用户图片。

MIT 适用于本项目自有代码；作者署名、静态素材及第三方依赖边界见 [PUBLIC_SOURCE.md](PUBLIC_SOURCE.md)。依赖按锁文件从公开 npm 获取，保留各自许可证。没有模型、模型权重、训练数据或图片样本集。原有 Radar bootstrap 是站点遥测集成，图像算法不会调用它或发送图片。

公开源码不含原始 OG 宣传图和未引用的脚手架素材；现有 SEO URL 与测试保留。自行部署前请提供有权使用的 `public/og-image.png`（1200×630），并同步修改规范域名与相关测试。源码与 CI 验证不代表生产部署或真实浏览器端交互验收。
