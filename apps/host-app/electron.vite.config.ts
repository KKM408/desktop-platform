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

export default defineConfig({
  main: {
    build: {
      externalizeDeps: true,
      rollupOptions: {
        input: {
          index: path.resolve(__dirname, 'src/main/index.ts'),
        },
      },
    },
  },
  preload: {
    resolve: {
      alias: {
        '@desktop-platform/shared-protocol': path.resolve(
          __dirname,
          '../../packages/shared-protocol/src/index.ts'
        ),
      },
    },
    build: {
      externalizeDeps: false,
      isolatedEntries: true,
      rollupOptions: {
        input: {
          'host-preload': path.resolve(__dirname, 'src/preload/host-preload.ts'),
          'plugin-preload': path.resolve(__dirname, 'src/preload/plugin-preload.ts'),
        },
        output: {
          format: 'cjs',
          entryFileNames: '[name].js',
        },
      },
    },
  },
  renderer: {
    root: '.',
    base: './',
    plugins: [vue()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src/renderer'),
      },
    },
    build: {
      rollupOptions: {
        input: path.resolve(__dirname, 'index.html'),
      },
    },
  },
});
