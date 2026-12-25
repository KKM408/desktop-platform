/**
 * @file Electron 基座统一构建配置（electron-vite）
 * @description 统一编排主进程（main）、双沙箱 Preload（preload）与 Vue 3 渲染进程（renderer）构建及开发热重载：
 *              - main：编译输出至 out/main/index.js，自动读取 .env.<mode> 中的 MAIN_VITE_* 环境变量；
 *              - preload：启用 isolatedEntries + externalizeDeps: false，将两份 Preload 独立打包为自包含 CJS 单文件以适配 sandbox: true；
 *              - renderer：复用根目录 index.html 与 Vue 3 插件，输出至 out/renderer/。
 */

import path from 'node:path';
import { defineConfig } from 'electron-vite';
import vue from '@vitejs/plugin-vue';
import { createSvgIconsPlugin } from 'vite-plugin-svg-icons-ng';

export default defineConfig({
  // 1. Electron 主进程配置（Node.js 环境，产物默认输出至 out/main/）
  main: {
    resolve: {
      alias: {
        // 直接指向 TS 源码做 ESM 内联，确保打进 .asar 时不依赖 pnpm workspace 软链
        '@desktop-platform/shared-protocol': path.resolve(
          __dirname,
          '../../packages/shared-protocol/src/index.ts'
        ),
        '@desktop-platform/http': path.resolve(__dirname, '../../packages/http/src/index.ts'),
        '@desktop-platform/theme': path.resolve(__dirname, '../../packages/theme/src/index.ts'),
      },
    },
    build: {
      // 将纯 JS 依赖（adm-zip、semver、shared-protocol）内联进 out/main/index.js，
      // 仅保留 electron 与 Node 内置模块外置，彻底规避 pnpm Monorepo 打包 .asar 丢包问题
      externalizeDeps: false,
      rollupOptions: {
        input: {
          // 主进程启动入口，输出为 out/main/index.js（对应 package.json 的 "main" 字段）
          index: path.resolve(__dirname, 'src/main/index.ts'),
        },
      },
    },
  },

  // 2. Preload 沙箱桥接脚本配置（产物默认输出至 out/preload/）
  preload: {
    resolve: {
      alias: {
        // 直接指向 TS 源码做 ESM Tree-Shaking 内联，避免 Rollup 解析 workspace CJS 产物时报错
        '@desktop-platform/shared-protocol': path.resolve(
          __dirname,
          '../../packages/shared-protocol/src/index.ts'
        ),
      },
    },
    build: {
      // 禁用依赖外置：Electron 开启 sandbox: true 时，Preload 只能 require('electron')，
      // 因此必须把 @desktop-platform/shared-protocol 等常量全部内联打进 Preload 文件内部
      externalizeDeps: false,
      // 启用入口隔离（electron-vite v6 特性）：禁止两个 Preload 之间抽离共享 chunk，
      // 保证每个 Preload 都是 100% 独立自包含的单文件
      isolatedEntries: true,
      rollupOptions: {
        input: {
          // 基座外壳视图（hostView）使用的 Preload，注入 window.hostAPI
          'host-preload': path.resolve(__dirname, 'src/preload/host-preload.ts'),
          // 独立插件视图（WebContentsView）使用的 Preload，注入 window.__APP_SDK__
          'plugin-preload': path.resolve(__dirname, 'src/preload/plugin-preload.ts'),
        },
        output: {
          // Electron 沙箱 Preload 要求输出 CommonJS 格式
          format: 'cjs',
          // 按入口名输出为 out/preload/host-preload.js 与 out/preload/plugin-preload.js
          entryFileNames: '[name].js',
        },
      },
    },
  },

  // 3. 基座渲染进程配置（浏览器 Vue 3 环境，产物默认输出至 out/renderer/）
  renderer: {
    // 指定渲染进程根目录为当前 apps/host-app（electron-vite 默认找 src/renderer/index.html，
    // 而本项目 index.html 放在 apps/host-app/ 根目录，故显式设为 '.'）
    root: '.',
    // 使用相对路径加载静态资源，确保打包后通过 file:// 协议加载 out/renderer/index.html 时不 404
    base: './',
    // 启用 Vue 3 单文件组件（.vue）编译插件与本地 SVG 雪碧图插件
    plugins: [
      vue(),
      createSvgIconsPlugin({
        iconDirs: [path.resolve(__dirname, 'src/renderer/assets/icons')],
        symbolId: 'icon-[dir]-[name]',
        htmlMode: 'none',
      }),
    ],
    server: {
      fs: {
        // 允许开发态渲染进程读取 Monorepo 根目录 assets/ 下的公共图标
        allow: [path.resolve(__dirname, '../..')],
      },
    },
    resolve: {
      alias: {
        // 将 @ 映射至 src/renderer（与 tsconfig.json 中的 paths 保持一致）
        '@': path.resolve(__dirname, 'src/renderer'),
        // 复用全仓公共图标与静态资产目录
        '@assets': path.resolve(__dirname, '../../assets'),
      },
    },
    build: {
      rollupOptions: {
        // 指定渲染进程 HTML 入口文件
        input: path.resolve(__dirname, 'index.html'),
      },
    },
  },
});
