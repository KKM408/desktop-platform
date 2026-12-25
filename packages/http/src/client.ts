/**
 * @file 跨端 HTTP 客户端工厂（createHttpClient）
 * @description 提供与 axios 一致的请求、拦截器、多实例隔离、重试、AbortSignal 取消与 SSE 流式解析能力，
 *              通过可插拔 HttpTransport 在 Electron 主进程网关与浏览器原生 fetch 间无缝切换。
 */

import type { HttpWireRequest, HttpWireResult } from '@desktop-platform/shared-protocol';
import { fromWireError, HttpError, isHttpError } from './error.js';
import { createSseParser } from './sse.js';
import type {
  HttpClient,
  HttpClientDefaults,
  HttpRequestConfig,
  HttpResponse,
  HttpStreamController,
  HttpStreamHandlers,
  HttpTransport,
  InterceptorManager,
  RequestFulfilledInterceptor,
  RequestRejectedInterceptor,
  ResponseFulfilledInterceptor,
  ResponseRejectedInterceptor,
} from './types.js';

interface InterceptorPair<TFulfilled, TRejected> {
  id: number;
  onFulfilled?: TFulfilled;
  onRejected?: TRejected;
}

let requestCounter = 0;

function generateRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  requestCounter += 1;
  return `req_${Date.now()}_${requestCounter}`;
}

function createInterceptorManager<TFulfilled, TRejected>(): {
  manager: InterceptorManager<TFulfilled, TRejected>;
  entries: () => ReadonlyArray<InterceptorPair<TFulfilled, TRejected>>;
} {
  let nextId = 1;
  const list: Array<InterceptorPair<TFulfilled, TRejected>> = [];

  return {
    manager: {
      use(onFulfilled?: TFulfilled, onRejected?: TRejected) {
        const id = nextId;
        nextId += 1;
        list.push({ id, onFulfilled, onRejected });
        return id;
      },
      eject(id: number) {
        const index = list.findIndex((item) => item.id === id);
        if (index !== -1) {
          list.splice(index, 1);
        }
      },
      clear() {
        list.length = 0;
      },
    },
    entries: () => list,
  };
}

function mergeConfig(
  defaults: HttpClientDefaults,
  config: HttpRequestConfig
): HttpRequestConfig {
  return {
    ...defaults,
    ...config,
    headers: {
      ...(defaults.headers ?? {}),
      ...(config.headers ?? {}),
    },
    params:
      defaults.params || config.params
        ? {
            ...(defaults.params ?? {}),
            ...(config.params ?? {}),
          }
        : undefined,
  };
}

function toWireRequest(requestId: string, config: HttpRequestConfig): HttpWireRequest {
  return {
    requestId,
    url: config.url,
    method: config.method ?? 'GET',
    service: config.service,
    baseURL: config.baseURL,
    params: config.params,
    headers: config.headers,
    data: config.data,
    timeout: config.timeout,
    responseType: config.responseType,
    skipAuth: config.skipAuth,
  };
}

function shouldRetryError(error: HttpError): boolean {
  if (error.code === 'ABORTED' || error.code === 'AUTH_EXPIRED' || error.code === 'UNAUTHORIZED') {
    return false;
  }
  if (error.code === 'NETWORK_ERROR' || error.code === 'TIMEOUT') {
    return true;
  }
  return typeof error.status === 'number' && error.status >= 500;
}

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Aborted'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Aborted'));
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

function normalizeError(err: unknown, requestId: string, config: HttpRequestConfig): HttpError {
  if (isHttpError(err)) {
    return err;
  }
  return new HttpError({
    code: 'NETWORK_ERROR',
    message: err instanceof Error ? err.message : String(err),
    requestId,
    url: config.url,
    config,
  });
}

/**
 * 创建独立 HTTP 客户端实例。
 */
export function createHttpClient(
  transport: HttpTransport,
  defaults: HttpClientDefaults = {}
): HttpClient {
  const requestInterceptors = createInterceptorManager<
    RequestFulfilledInterceptor,
    RequestRejectedInterceptor
  >();
  const responseInterceptors = createInterceptorManager<
    ResponseFulfilledInterceptor,
    ResponseRejectedInterceptor
  >();

  async function runRequestInterceptors(initial: HttpRequestConfig): Promise<HttpRequestConfig> {
    let current = initial;
    for (const pair of requestInterceptors.entries()) {
      try {
        if (pair.onFulfilled) {
          current = await pair.onFulfilled(current);
        }
      } catch (err) {
        if (pair.onRejected) {
          const recovered = await pair.onRejected(err);
          if (recovered && typeof recovered === 'object' && 'url' in recovered) {
            current = recovered as HttpRequestConfig;
            continue;
          }
        }
        throw err;
      }
    }
    return current;
  }

  async function runResponseErrorInterceptors(error: HttpError): Promise<never> {
    let currentError: unknown = error;
    for (const pair of responseInterceptors.entries()) {
      if (!pair.onRejected) {
        continue;
      }
      try {
        const result = await pair.onRejected(
          isHttpError(currentError)
            ? currentError
            : normalizeError(currentError, error.requestId, error.config ?? { url: '' })
        );
        // 若拦截器未重新抛出而是返回值，仅保留用于特殊恢复；流式错误分支调用方会忽略返回值
        return result as never;
      } catch (nextErr) {
        currentError = nextErr;
      }
    }
    throw currentError;
  }

  async function executeSingleAttempt<T>(
    config: HttpRequestConfig,
    requestId: string
  ): Promise<HttpResponse<T>> {
    if (config.signal?.aborted) {
      throw new HttpError({
        code: 'ABORTED',
        message: '请求已取消',
        requestId,
        url: config.url,
        config,
      });
    }

    const onAbort = () => {
      void transport.abort(requestId);
    };
    if (config.signal) {
      config.signal.addEventListener('abort', onAbort, { once: true });
    }

    try {
      const wireResult: HttpWireResult<T> = await transport.request<T>(
        toWireRequest(requestId, config)
      );
      if (!wireResult.ok) {
        throw fromWireError(wireResult.error, config);
      }
      return {
        ...wireResult.response,
        config,
      };
    } finally {
      if (config.signal) {
        config.signal.removeEventListener('abort', onAbort);
      }
    }
  }

  async function request<T = unknown>(rawConfig: HttpRequestConfig): Promise<HttpResponse<T>> {
    const merged = mergeConfig(defaults, rawConfig);
    const finalConfig = await runRequestInterceptors(merged);
    const maxRetries = Math.max(0, finalConfig.retry ?? 0);
    const retryDelay = finalConfig.retryDelay ?? 300;

    let attempt = 0;
    let response: HttpResponse<T> | undefined;
    let lastError: HttpError | undefined;

    while (attempt <= maxRetries) {
      const requestId = generateRequestId();
      try {
        response = await executeSingleAttempt<T>(finalConfig, requestId);
        lastError = undefined;
        break;
      } catch (err) {
        lastError = normalizeError(err, requestId, finalConfig);
        if (attempt >= maxRetries || !shouldRetryError(lastError)) {
          break;
        }
        attempt += 1;
        try {
          await sleepWithSignal(retryDelay, finalConfig.signal);
        } catch {
          lastError = new HttpError({
            code: 'ABORTED',
            message: '请求已取消',
            requestId,
            url: finalConfig.url,
            config: finalConfig,
          });
          break;
        }
      }
    }

    if (lastError || !response) {
      const errToReport =
        lastError ??
        new HttpError({
          code: 'NETWORK_ERROR',
          message: '未知网络错误',
          requestId: generateRequestId(),
          url: finalConfig.url,
          config: finalConfig,
        });
      return runResponseErrorInterceptors(errToReport);
    }

    let currentResponse: HttpResponse<unknown> = response;
    for (const pair of responseInterceptors.entries()) {
      try {
        if (pair.onFulfilled) {
          currentResponse = await pair.onFulfilled(currentResponse);
        }
      } catch (err) {
        const normalized = normalizeError(err, generateRequestId(), finalConfig);
        return runResponseErrorInterceptors(normalized);
      }
    }

    return currentResponse as HttpResponse<T>;
  }

  function stream(
    rawConfig: HttpRequestConfig,
    handlers: HttpStreamHandlers
  ): HttpStreamController {
    const requestId = generateRequestId();
    let settled = false;
    let aborted = false;

    let resolveDone!: () => void;
    const done = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });

    const parser = createSseParser((event) => {
      if (!settled) {
        handlers.onEvent?.(event);
      }
    });

    const cleanupSignalListeners: Array<() => void> = [];

    function finishCleanly() {
      if (settled) {
        return;
      }
      settled = true;
      for (const cleanup of cleanupSignalListeners) {
        cleanup();
      }
      cleanupSignalListeners.length = 0;
      handlers.onDone?.();
      resolveDone();
    }

    async function finishWithError(error: HttpError) {
      if (settled) {
        return;
      }
      settled = true;
      for (const cleanup of cleanupSignalListeners) {
        cleanup();
      }
      cleanupSignalListeners.length = 0;
      let finalError = error;
      try {
        await runResponseErrorInterceptors(error);
      } catch (intercepted) {
        if (isHttpError(intercepted)) {
          finalError = intercepted;
        }
      }
      handlers.onError?.(finalError);
      resolveDone();
    }

    function abort() {
      if (aborted || settled) {
        return;
      }
      aborted = true;
      void transport.abort(requestId);
      finishCleanly();
    }

    void (async () => {
      const merged = mergeConfig(defaults, rawConfig);
      let finalConfig: HttpRequestConfig;
      try {
        finalConfig = await runRequestInterceptors(merged);
      } catch (err) {
        await finishWithError(normalizeError(err, requestId, merged));
        return;
      }

      if (aborted || finalConfig.signal?.aborted) {
        finishCleanly();
        return;
      }

      if (finalConfig.signal) {
        const onAbort = () => abort();
        finalConfig.signal.addEventListener('abort', onAbort, { once: true });
        cleanupSignalListeners.push(() => {
          finalConfig.signal?.removeEventListener('abort', onAbort);
        });
      }

      const startResult = await transport.stream(
        toWireRequest(requestId, finalConfig),
        (message) => {
          if (settled || message.requestId !== requestId) {
            return;
          }
          if (message.type === 'open') {
            handlers.onOpen?.({
              status: message.status,
              headers: message.headers,
              url: message.url,
            });
          } else if (message.type === 'chunk') {
            handlers.onChunk?.(message.chunk);
            parser.feed(message.chunk);
          } else if (message.type === 'done') {
            parser.flush();
            finishCleanly();
          } else if (message.type === 'error') {
            void finishWithError(fromWireError(message.error, finalConfig));
          }
        }
      );

      if (!startResult.ok) {
        await finishWithError(fromWireError(startResult.error, finalConfig));
      }
    })();

    return {
      requestId,
      abort,
      done,
    };
  }

  return {
    interceptors: {
      request: requestInterceptors.manager,
      response: responseInterceptors.manager,
    },
    request,
    async get<T = unknown>(
      url: string,
      config?: Omit<HttpRequestConfig, 'url' | 'method' | 'data'>
    ) {
      const res = await request<T>({ ...config, url, method: 'GET' });
      return res.data;
    },
    async delete<T = unknown>(url: string, config?: Omit<HttpRequestConfig, 'url' | 'method'>) {
      const res = await request<T>({ ...config, url, method: 'DELETE' });
      return res.data;
    },
    async post<T = unknown>(
      url: string,
      data?: unknown,
      config?: Omit<HttpRequestConfig, 'url' | 'method' | 'data'>
    ) {
      const res = await request<T>({ ...config, url, method: 'POST', data });
      return res.data;
    },
    async put<T = unknown>(
      url: string,
      data?: unknown,
      config?: Omit<HttpRequestConfig, 'url' | 'method' | 'data'>
    ) {
      const res = await request<T>({ ...config, url, method: 'PUT', data });
      return res.data;
    },
    async patch<T = unknown>(
      url: string,
      data?: unknown,
      config?: Omit<HttpRequestConfig, 'url' | 'method' | 'data'>
    ) {
      const res = await request<T>({ ...config, url, method: 'PATCH', data });
      return res.data;
    },
    stream,
    create(childDefaults: HttpClientDefaults = {}) {
      const mergedDefaults: HttpClientDefaults = {
        ...defaults,
        ...childDefaults,
        headers: {
          ...(defaults.headers ?? {}),
          ...(childDefaults.headers ?? {}),
        },
      };
      return createHttpClient(transport, mergedDefaults);
    },
  };
}
