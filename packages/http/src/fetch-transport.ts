/**
 * @file 标准浏览器 / Web Fetch 传输适配器（createFetchTransport）
 * @description 供插件脱离 Electron 基座在独立浏览器调试或独立 Web 部署时自动使用，
 *              与主进程网关保持完全一致的 HttpWireResult 与 SSE 流式事件契约。
 */

import type {
  HttpErrorCode,
  HttpStreamStartResult,
  HttpStreamWireMessage,
  HttpWireRequest,
  HttpWireResult,
} from '@desktop-platform/shared-protocol';
import type { HttpTransport } from './types.js';
import { buildRequestUrl } from './url.js';

export interface FetchTransportOptions {
  /** 自定义底层 fetch 实现（默认使用 globalThis.fetch，便于测试注入） */
  fetcher?: typeof fetch;
  /** 服务名到 BaseURL 的映射表（供独立浏览器调试使用） */
  services?: Record<string, string>;
  /** 可选凭证提供函数（独立 Web 部署时注入 Bearer Token） */
  getAccessToken?: () => string | null | Promise<string | null>;
  /** 默认请求超时（ms），默认 15000 */
  defaultTimeout?: number;
}

function serializeHeaders(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, key) => {
    result[key.toLowerCase()] = value;
  });
  return result;
}

function mapStatusToErrorCode(status: number): HttpErrorCode {
  if (status === 401) {
    return 'UNAUTHORIZED';
  }
  if (status === 403) {
    return 'FORBIDDEN';
  }
  return 'HTTP_ERROR';
}

async function parseResponseBody(
  response: Response,
  responseType: HttpWireRequest['responseType']
): Promise<unknown> {
  if (response.status === 204) {
    return null;
  }
  if (responseType === 'arrayBuffer') {
    return response.arrayBuffer();
  }
  if (responseType === 'text') {
    return response.text();
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json') || contentType.includes('+json')) {
    const text = await response.text();
    if (!text) {
      return null;
    }
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return response.text();
}

function buildFetchInit(
  req: HttpWireRequest,
  token: string | null,
  signal: AbortSignal,
  isStream: boolean
): RequestInit {
  const headers: Record<string, string> = {
    ...(req.headers ?? {}),
  };
  if (isStream && !headers.Accept && !headers.accept) {
    headers.Accept = 'text/event-stream';
  }
  if (token && !req.skipAuth && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  let body: BodyInit | undefined;
  if (req.data !== undefined && req.method !== 'GET') {
    if (
      typeof req.data === 'string' ||
      req.data instanceof ArrayBuffer ||
      ArrayBuffer.isView(req.data) ||
      req.data instanceof Blob ||
      req.data instanceof FormData ||
      req.data instanceof URLSearchParams
    ) {
      body = req.data as BodyInit;
    } else {
      body = JSON.stringify(req.data);
      if (!headers['Content-Type'] && !headers['content-type']) {
        headers['Content-Type'] = 'application/json';
      }
    }
  }

  return {
    method: req.method ?? 'GET',
    headers,
    body,
    signal,
  };
}

function classifyCaughtError(
  err: unknown,
  userAborted: boolean,
  timeoutTriggered: boolean
): { code: HttpErrorCode; message: string } {
  if (userAborted) {
    return { code: 'ABORTED', message: '请求已取消' };
  }
  if (timeoutTriggered || (err instanceof Error && err.name === 'TimeoutError')) {
    return { code: 'TIMEOUT', message: '请求超时' };
  }
  if (err instanceof Error && err.name === 'AbortError') {
    return { code: 'ABORTED', message: '请求已取消' };
  }
  return {
    code: 'NETWORK_ERROR',
    message: err instanceof Error ? err.message : String(err),
  };
}

/**
 * 创建基于标准 fetch 的跨端传输适配器（支持 REST 与 SSE ReadableStream）。
 */
export function createFetchTransport(options: FetchTransportOptions = {}): HttpTransport {
  const fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
  const defaultTimeout = options.defaultTimeout ?? 15_000;
  const controllers = new Map<string, AbortController>();

  function resolveUrl(req: HttpWireRequest): string {
    const baseURL =
      req.baseURL ??
      (req.service ? options.services?.[req.service] : options.services?.default);
    return buildRequestUrl(req.url, baseURL, req.params);
  }

  return {
    async request<T = unknown>(req: HttpWireRequest): Promise<HttpWireResult<T>> {
      const controller = new AbortController();
      controllers.set(req.requestId, controller);
      const timeoutMs = req.timeout ?? defaultTimeout;
      let timeoutTriggered = false;
      const timer =
        timeoutMs > 0
          ? setTimeout(() => {
              timeoutTriggered = true;
              controller.abort();
            }, timeoutMs)
          : null;

      const finalUrl = resolveUrl(req);
      try {
        const token = req.skipAuth ? null : ((await options.getAccessToken?.()) ?? null);
        const res = await fetcher(finalUrl, buildFetchInit(req, token, controller.signal, false));
        const headers = serializeHeaders(res.headers);
        const data = await parseResponseBody(res, req.responseType);

        if (!res.ok) {
          return {
            ok: false,
            error: {
              code: mapStatusToErrorCode(res.status),
              message: res.statusText || `HTTP ${res.status}`,
              status: res.status,
              headers,
              data,
              requestId: req.requestId,
              url: finalUrl,
            },
          };
        }

        return {
          ok: true,
          response: {
            status: res.status,
            statusText: res.statusText,
            headers,
            data: data as T,
            url: res.url || finalUrl,
          },
        };
      } catch (err) {
        const classified = classifyCaughtError(
          err,
          controller.signal.aborted && !timeoutTriggered,
          timeoutTriggered
        );
        return {
          ok: false,
          error: {
            code: classified.code,
            message: classified.message,
            requestId: req.requestId,
            url: finalUrl,
          },
        };
      } finally {
        if (timer) {
          clearTimeout(timer);
        }
        controllers.delete(req.requestId);
      }
    },

    async stream(
      req: HttpWireRequest,
      onMessage: (message: HttpStreamWireMessage) => void
    ): Promise<HttpStreamStartResult> {
      const controller = new AbortController();
      controllers.set(req.requestId, controller);
      const finalUrl = resolveUrl(req);
      let timeoutTriggered = false;
      const connectTimeout = req.timeout ?? 30_000;
      const timer =
        connectTimeout > 0
          ? setTimeout(() => {
              timeoutTriggered = true;
              controller.abort();
            }, connectTimeout)
          : null;

      void (async () => {
        try {
          const token = req.skipAuth ? null : ((await options.getAccessToken?.()) ?? null);
          const res = await fetcher(finalUrl, buildFetchInit(req, token, controller.signal, true));
          if (timer) {
            clearTimeout(timer);
          }
          const headers = serializeHeaders(res.headers);

          if (!res.ok) {
            const data = await parseResponseBody(res, 'json');
            onMessage({
              requestId: req.requestId,
              type: 'error',
              error: {
                code: mapStatusToErrorCode(res.status),
                message: res.statusText || `HTTP ${res.status}`,
                status: res.status,
                headers,
                data,
                requestId: req.requestId,
                url: finalUrl,
              },
            });
            return;
          }

          onMessage({
            requestId: req.requestId,
            type: 'open',
            status: res.status,
            headers,
            url: res.url || finalUrl,
          });

          if (!res.body) {
            onMessage({ requestId: req.requestId, type: 'done' });
            return;
          }

          const reader = res.body.getReader();
          const decoder = new TextDecoder('utf-8');
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              break;
            }
            if (value) {
              const text = decoder.decode(value, { stream: true });
              if (text) {
                onMessage({ requestId: req.requestId, type: 'chunk', chunk: text });
              }
            }
          }
          const remaining = decoder.decode();
          if (remaining) {
            onMessage({ requestId: req.requestId, type: 'chunk', chunk: remaining });
          }
          onMessage({ requestId: req.requestId, type: 'done' });
        } catch (err) {
          if (timer) {
            clearTimeout(timer);
          }
          const userAborted = controller.signal.aborted && !timeoutTriggered;
          if (userAborted) {
            onMessage({ requestId: req.requestId, type: 'done' });
            return;
          }
          const classified = classifyCaughtError(err, false, timeoutTriggered);
          onMessage({
            requestId: req.requestId,
            type: 'error',
            error: {
              code: classified.code,
              message: classified.message,
              requestId: req.requestId,
              url: finalUrl,
            },
          });
        } finally {
          controllers.delete(req.requestId);
        }
      })();

      return { ok: true, requestId: req.requestId };
    },

    abort(requestId: string) {
      const controller = controllers.get(requestId);
      if (controller) {
        controller.abort();
        controllers.delete(requestId);
      }
    },
  };
}
