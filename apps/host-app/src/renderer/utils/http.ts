/**
 * @file 基座渲染进程统一 HTTP & SSE 客户端（hostHttp）
 * @description 在 Electron 环境下通过 window.hostAPI 走主进程唯一 HttpService 网关（免 CORS、共享鉴权）；
 *              在纯浏览器独立调试时自动回退至标准 FetchTransport。支持 hostHttp.create() 创建独立拦截器子实例。
 */

import type { HttpStreamWireMessage, HttpWireRequest } from '@desktop-platform/shared-protocol';
import {
  createFetchTransport,
  createHttpClient,
  type HttpClient,
  type HttpTransport,
} from '@desktop-platform/http';

function createHostIpcTransport(): HttpTransport {
  const streamListeners = new Map<string, (message: HttpStreamWireMessage) => void>();
  let unbindGlobalStream: (() => void) | null = null;

  function ensureStreamBound() {
    if (unbindGlobalStream || !window.hostAPI) {
      return;
    }
    unbindGlobalStream = window.hostAPI.onHttpStreamEvent((message) => {
      const listener = streamListeners.get(message.requestId);
      if (!listener) {
        return;
      }
      listener(message);
      if (message.type === 'done' || message.type === 'error') {
        streamListeners.delete(message.requestId);
      }
    });
  }

  return {
    request<T = unknown>(req: HttpWireRequest) {
      return window.hostAPI.httpRequest<T>(req);
    },
    async stream(req, onMessage) {
      ensureStreamBound();
      streamListeners.set(req.requestId, onMessage);
      const startResult = await window.hostAPI.httpStream(req);
      if (!startResult.ok) {
        streamListeners.delete(req.requestId);
      }
      return startResult;
    },
    async abort(requestId: string) {
      streamListeners.delete(requestId);
      await window.hostAPI.httpAbort(requestId);
    },
  };
}

function resolveHostTransport(): HttpTransport {
  if (typeof window !== 'undefined' && window.hostAPI) {
    return createHostIpcTransport();
  }
  return createFetchTransport();
}

export const hostHttp: HttpClient = createHttpClient(resolveHostTransport());
export { HttpError, isHttpError } from '@desktop-platform/http';
