# image-bg-transparent — 图片背景透明化

公开源码：<https://github.com/W-World-Labs/image-bg-transparent>

纯前端工具：将图片的白色 / 黑色背景转为透明 PNG，支持可调阈值与边缘羽化，并可在第二步使用风格预设、智能配色和调节滑块编辑保留内容的颜色。所有图片处理都在浏览器本地完成。基于 **Vite + React + TanStack Router**，可部署到 **Cloudflare Pages**。

## 本地开发

```bash
npm ci
npm run dev
```

## 构建

```bash
npm run build
npm run preview
```

## 部署到 Cloudflare Pages

发布 GitHub 正式 Release 或在 main 手动运行 Production release。工作流通过类型检查、Lint、测试和构建后，将同一份静态产物部署到 https://image-bg-transparent.pages.dev/ 。仓库变量 `CLOUDFLARE_ACCOUNT_ID` 指定目标账户，仅向本仓库开放的组织级 Actions Secret `CLOUDFLARE_API_TOKEN` 使用该账户的 Cloudflare Pages Edit 权限。线上 `/version.json` 记录对应的 GitHub 提交。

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

CI 通过后提供带准确提交号和 SHA-256 的源码工件。生产静态包同时包含项目许可及打包依赖的许可说明。

MIT 适用于本项目自有代码；作者署名、静态素材及第三方依赖边界见 [PUBLIC_SOURCE.md](PUBLIC_SOURCE.md)。依赖按锁文件从公开 npm 获取，保留各自许可证。没有模型、模型权重、训练数据或图片样本集。公开版本只加载本站脚本，图片处理和 PNG 导出均在浏览器内完成。
