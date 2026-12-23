/**
 * @file 独立浏览器调试 Mock SDK（BrowserMockSDK）
 * @description 当插件脱离 Electron 基座在普通浏览器中单独运行 vite dev 调试时，
 *              为全部宿主能力提供安全的本地模拟实现（含 dialog.openFile/saveFile 与内存文件读写、Blob 导出）。
 */

import type {
  CapabilityPayload,
  CapabilityResult,
  OpenFilePayload,
  PluginCapability,
  ReadFilePayload,
  SaveFilePayload,
  WriteFilePayload,
} from '@desktop-platform/shared-protocol';
import { createThemeSnapshot } from '@desktop-platform/theme';

export interface RawHostBridge {
  readonly isElectronHost: boolean;
  invoke<K extends PluginCapability>(
    capability: K,
    payload?: CapabilityPayload<K>
  ): Promise<CapabilityResult<K>>;
  invoke<T = unknown>(capability: PluginCapability, payload?: unknown): Promise<T>;
  onEvent(channel: string, handler: (data: unknown) => void): () => void;
  postToHost(message: unknown): void;
  onHostMessage(handler: (message: unknown) => void): () => void;
}

const DEFAULT_MOCK_MARKDOWN = `# 浏览器调试模式示例笔记

> 当前运行在脱离 Electron 基座的 **BrowserMockBridge** 独立调试模式下。

## 功能速览

- 支持 **粗体**、*斜体*、~~删除线~~ 与 \`行内代码\` 实时预览
- [x] 光标离开自动渲染，光标移入立即显示原始 Markdown 源码
- [ ] 点击复选框可直接切换任务完成状态

\`\`\`ts
export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}
\`\`\`
`;

/**
 * 浏览器独立调试降级实现：模拟 Electron 宿主返回结构，并在内存中闭环读写文件。
 */
export class BrowserMockBridge implements RawHostBridge {
  readonly isElectronHost = false;
  private mockFiles = new Map<string, string>([
    ['/mock/workspace/notes-demo.md', DEFAULT_MOCK_MARKDOWN],
  ]);

  async invoke<T = unknown>(capability: PluginCapability, payload?: unknown): Promise<T> {
    console.info(`[PluginSDK Mock] invoke("${capability}")`, payload);

    if (capability === 'host.getAppVersion') {
      return '1.0.0-browser-mock' as T;
    }

    if (capability === 'host.getTheme') {
      const prefersLight =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: light)').matches;
      const resolved = prefersLight ? 'light' : 'dark';
      return createThemeSnapshot('system', resolved) as T;
    }

    if (capability === 'dialog.openFile') {
      const opts = (payload as OpenFilePayload | undefined) ?? {};
      const prefersMarkdown = opts.filters?.some((f) =>
        f.extensions.some((ext) => ext.toLowerCase() === 'md' || ext.toLowerCase() === 'markdown')
      );
      const mockPath = prefersMarkdown
        ? '/mock/workspace/notes-demo.md'
        : '/mock/workspace/sample.csv';
      return { canceled: false, filePaths: [mockPath] } as T;
    }

    if (capability === 'dialog.saveFile') {
      const opts = (payload as SaveFilePayload | undefined) ?? {};
      const filename = opts.defaultPath || 'export.csv';
      return { canceled: false, filePath: `/mock/exports/${filename}` } as T;
    }

    if (capability === 'fs.readFile') {
      const req = payload as ReadFilePayload;
      const content = this.mockFiles.get(req.filePath) ?? DEFAULT_MOCK_MARKDOWN;
      const bytesRead = new TextEncoder().encode(content).byteLength;
      return { filePath: req.filePath, content, bytesRead } as T;
    }

    if (capability === 'fs.writeFile') {
      const req = payload as WriteFilePayload;
      this.mockFiles.set(req.filePath, req.content);
      const bytesWritten = new TextEncoder().encode(req.content).byteLength;

      // 在浏览器独立调试模式下顺便触发真实文件下载，便于核验保存内容
      if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
        const blob = new Blob([req.content], { type: 'text/plain;charset=utf-8' });
        const blobUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = req.filePath.split('/').pop() || 'export.txt';
        anchor.click();
        URL.revokeObjectURL(blobUrl);
      }

      return { filePath: req.filePath, bytesWritten } as T;
    }

    return { ok: true } as T;
  }

  onEvent() {
    return () => {};
  }

  postToHost(message: unknown) {
    console.info('[PluginSDK Mock] postToHost:', message);
  }

  onHostMessage() {
    return () => {};
  }
}
