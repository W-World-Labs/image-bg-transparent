import { defineConfig } from 'vitest/config'

// Vitest 配置：纯算法测试运行在 node 环境，无需浏览器/jsdom
export default defineConfig({
  test: {
    // node 环境，搭配 setup 中的 ImageData polyfill 即可测试纯像素算法
    environment: 'node',
    // 开启全局 API（describe/it/expect），无需每个文件单独导入
    globals: true,
    // 测试启动前注入 ImageData 等运行时缺失的全局对象
    setupFiles: ['./src/test/setup.ts'],
    // 仅收集 src 下的 *.test.ts 作为测试用例
    include: ['src/**/*.test.ts'],
  },
})
