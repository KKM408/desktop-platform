import { defineConfig } from 'vite';
import path from 'node:path';

const target = process.env.PRELOAD_ENTRY || 'host-preload';

export default defineConfig({
  resolve: {
    alias: {
      '@app/shared-protocol': path.resolve(__dirname, '../../packages/shared-protocol/src/index.ts'),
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
