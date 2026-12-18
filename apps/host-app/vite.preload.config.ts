/**
 * @file 基座 Preload 单文件打包配置
 * @description 根据 PRELOAD_ENTRY 将 host-preload / plugin-preload 分别打包为独立 CJS 文件，
 *              内联 @desktop-platform/shared-protocol 常量以适配 Electron sandbox: true 沙箱限制。
 */

import { defineConfig } from 'vite';
import path from 'node:path';

const target = process.env.PRELOAD_ENTRY || 'host-preload';

export default defineConfig({
  resolve: {
    alias: {
      '@desktop-platform/shared-protocol': path.resolve(__dirname, '../../packages/shared-protocol/src/index.ts'),
    },
  },
  build: {
    outDir: 'dist-electron/preload',
    emptyOutDir: false,
    lib: {
      entry: path.resolve(__dirname, `src/preload/${target}.ts`),
      formats: ['cjs'],
      fileName: () => `${target}.js`,
    },
    rollupOptions: {
      external: ['electron'],
    },
    minify: false,
  },
});
