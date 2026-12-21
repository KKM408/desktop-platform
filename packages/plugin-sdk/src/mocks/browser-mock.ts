/**
 * @file 独立浏览器调试 Mock SDK（BrowserMockSDK）
 * @description 当插件脱离 Electron 基座在普通浏览器中单独运行 vite dev 调试时，
 *              为全部宿主能力提供安全的本地模拟实现（含 dialog.saveFile 与浏览器 Blob 文件导出）。
 */

import type {
  CapabilityPayload,
  CapabilityResult,
  PluginCapability,
  SaveFilePayload,
  WriteFilePayload,
} from '@desktop-platform/shared-protocol';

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

/**
 * 浏览器独立调试降级实现：模拟 Electron 宿主返回结构，并在 fs.writeFile 时触发浏览器下载。
 */
export class BrowserMockBridge implements RawHostBridge {
  readonly isElectronHost = false;

  async invoke<T = unknown>(capability: PluginCapability, payload?: unknown): Promise<T> {
    console.info(`[PluginSDK Mock] invoke("${capability}")`, payload);

    if (capability === 'host.getAppVersion') {
      return '1.0.0-browser-mock' as T;
    }

    if (capability === 'dialog.openFile') {
      return { canceled: false, filePaths: ['/mock/workspace/sample.csv'] } as T;
    }

    if (capability === 'dialog.saveFile') {
      const opts = (payload as SaveFilePayload | undefined) ?? {};
      const filename = opts.defaultPath || 'export.csv';
      return { canceled: false, filePath: `/mock/exports/${filename}` } as T;
    }

    if (capability === 'fs.writeFile') {
      const req = payload as WriteFilePayload;
      const bytesWritten = new TextEncoder().encode(req.content).byteLength;

      // 在浏览器独立调试模式下顺便触发真实文件下载，便于核验导出内容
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
