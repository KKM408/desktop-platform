/**
 * @file React 18 插件 Vite 构建配置
 * @description 设置 base: './' 确保静态资源在 plugin://<id>/ 自定义协议下正确解析。
 */

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
