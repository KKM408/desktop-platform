/**
 * @file 主进程统一网络网关（HttpService）
 * @description 基于 Electron net.fetch（可注入自定义 fetcher 用于单测）统一代理基座与全部插件的 REST 及 SSE 流式请求：
 *              负责多环境 URL 解析、域名白名单校验、公共头与凭证注入、401 单飞刷新重放、按调用方隔离的请求取消与卸载清理。
 *              遵循「纯数据不碰 UI」原则，所有错误以 HttpWireResult / HttpStreamWireMessage 结构保真返回渲染层。
 */

import type {
  HttpErrorCode,
  HttpStreamStartResult,
  HttpStreamWireMessage,
  HttpWireError,
  HttpWireRequest,
  HttpWireResult,
} from '@desktop-platform/shared-protocol';
import type { AuthManager } from './auth-manager.js';
import type { ServiceRegistry } from './service-registry.js';

export interface HttpCallerContext {
  /** 调用方归属标识：基座为 'host-app'，插件为可信 boundPluginId */
  ownerId: string;
  /** 为 null 表示基座内部不限制目标域名；为数组表示插件允许访问的额外外部域名白名单 */
  allowedDomains: ReadonlyArray<string> | null;
}

export interface HttpStreamSink {
  send: (message: HttpStreamWireMessage) => void;
  isClosed: () => boolean;
}

export type HttpFetcher = (input: string, init?: RequestInit) => Promise<Response>;

export interface HttpServiceOptions {
  fetcher: HttpFetcher;
  serviceRegistry: ServiceRegistry;
  authManager: AuthManager;
  appVersion: string;
  platform: string;
  defaultTimeout?: number;
  defaultStreamConnectTimeout?: number;
}

interface InFlightEntry {
  controller: AbortController;
  ownerId: string;
}

function serializeHeaders(headers: Headers): Record<string, string> {
  const record: Record<string, string> = {};
  headers.forEach((value, key) => {
    record[key.toLowerCase()] = value;
  });
  return record;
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

export class HttpService {
  private readonly fetcher: HttpFetcher;
  private readonly serviceRegistry: ServiceRegistry;
  private readonly authManager: AuthManager;
  private readonly appVersion: string;
  private readonly platform: string;
  private readonly defaultTimeout: number;
  private readonly defaultStreamConnectTimeout: number;
  private readonly inFlight = new Map<string, InFlightEntry>();
  private disposed = false;

  constructor(options: HttpServiceOptions) {
    this.fetcher = options.fetcher;
    this.serviceRegistry = options.serviceRegistry;
    this.authManager = options.authManager;
    this.appVersion = options.appVersion;
    this.platform = options.platform;
    this.defaultTimeout = options.defaultTimeout ?? 15_000;
    this.defaultStreamConnectTimeout = options.defaultStreamConnectTimeout ?? 30_000;
  }

  /** 执行标准 REST 请求，返回保真 HttpWireResult 信封 */
  public async request<T = unknown>(
    req: HttpWireRequest,
    caller: HttpCallerContext
  ): Promise<HttpWireResult<T>> {
    if (this.disposed) {
      return {
        ok: false,
        error: {
          code: 'ABORTED',
          message: '网络网关已关闭',
          requestId: req.requestId,
        },
      };
    }

    const resolved = this.serviceRegistry.resolveTargetUrl(req, caller.allowedDomains);
    if (!resolved.ok) {
      return {
        ok: false,
        error: {
          code: 'FORBIDDEN',
          message: resolved.message,
          requestId: req.requestId,
          url: req.url,
        },
      };
    }

    const controller = new AbortController();
    this.inFlight.set(req.requestId, { controller, ownerId: caller.ownerId });
    const timeoutMs = req.timeout ?? this.defaultTimeout;
    let timeoutTriggered = false;
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timeoutTriggered = true;
            controller.abort();
          }, timeoutMs)
        : null;

    try {
      const initialToken = req.skipAuth ? null : this.authManager.getAccessToken();
      let res = await this.fetcher(
        resolved.url,
        this.buildFetchInit(req, caller, initialToken, controller.signal, false)
      );

      // 401 单飞刷新并重放一次（仅在非 skipAuth 且调用方未自行覆盖 Authorization 时触发）
      if (res.status === 401 && !req.skipAuth && !this.hasExplicitAuthHeader(req.headers)) {
        const refreshedToken = await this.authManager.refreshAccessToken();
        if (!refreshedToken) {
          return {
            ok: false,
            error: await this.buildErrorFromResponse(
              res,
              req.requestId,
              resolved.url,
              'AUTH_EXPIRED'
            ),
          };
        }
        res = await this.fetcher(
          resolved.url,
          this.buildFetchInit(req, caller, refreshedToken, controller.signal, false)
        );
      }

      if (!res.ok) {
        return {
          ok: false,
          error: await this.buildErrorFromResponse(res, req.requestId, resolved.url),
        };
      }

      const headers = serializeHeaders(res.headers);
      const data = await parseResponseBody(res, req.responseType);
      return {
        ok: true,
        response: {
          status: res.status,
          statusText: res.statusText,
          headers,
          data: data as T,
          url: res.url || resolved.url,
        },
      };
    } catch (err) {
      return {
        ok: false,
        error: this.classifyCaughtError(
          err,
          req.requestId,
          resolved.url,
          controller.signal.aborted && !timeoutTriggered,
          timeoutTriggered
        ),
      };
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
      this.inFlight.delete(req.requestId);
    }
  }

  /** 启动 SSE 流式请求，并在后台持续向调用方专属 sink 定向推送事件分片 */
  public async startStream(
    req: HttpWireRequest,
    caller: HttpCallerContext,
    sink: HttpStreamSink
  ): Promise<HttpStreamStartResult> {
    if (this.disposed) {
      return {
        ok: false,
        error: {
          code: 'ABORTED',
          message: '网络网关已关闭',
          requestId: req.requestId,
        },
      };
    }

    const resolved = this.serviceRegistry.resolveTargetUrl(req, caller.allowedDomains);
    if (!resolved.ok) {
      return {
        ok: false,
        error: {
          code: 'FORBIDDEN',
          message: resolved.message,
          requestId: req.requestId,
          url: req.url,
        },
      };
    }

    const controller = new AbortController();
    this.inFlight.set(req.requestId, { controller, ownerId: caller.ownerId });
    const connectTimeout = req.timeout ?? this.defaultStreamConnectTimeout;
    let timeoutTriggered = false;
    const timer =
      connectTimeout > 0
        ? setTimeout(() => {
            timeoutTriggered = true;
            controller.abort();
          }, connectTimeout)
        : null;

    void this.pumpStream(req, caller, resolved.url, controller, sink, () => timeoutTriggered, () => {
      if (timer) {
        clearTimeout(timer);
      }
    });

    return { ok: true, requestId: req.requestId };
  }

  /** 取消指定归属方发起的在途请求或 SSE 流（跨插件归属隔离） */
  public abort(requestId: string, ownerId: string): boolean {
    const entry = this.inFlight.get(requestId);
    if (!entry || entry.ownerId !== ownerId) {
      return false;
    }
    this.inFlight.delete(requestId);
    entry.controller.abort();
    return true;
  }

  /** 按归属方批量取消全部在途请求（如插件停用、卸载或视图销毁时调用） */
  public abortByOwner(ownerId: string): number {
    let count = 0;
    for (const [requestId, entry] of Array.from(this.inFlight.entries())) {
      if (entry.ownerId === ownerId) {
        this.inFlight.delete(requestId);
        entry.controller.abort();
        count += 1;
      }
    }
    return count;
  }

  /** 关闭网关并中断所有未完成请求 */
  public dispose() {
    this.disposed = true;
    for (const entry of this.inFlight.values()) {
      entry.controller.abort();
    }
    this.inFlight.clear();
  }

  private async pumpStream(
    req: HttpWireRequest,
    caller: HttpCallerContext,
    targetUrl: string,
    controller: AbortController,
    sink: HttpStreamSink,
    isTimeoutTriggered: () => boolean,
    clearConnectTimer: () => void
  ) {
    try {
      const initialToken = req.skipAuth ? null : this.authManager.getAccessToken();
      let res = await this.fetcher(
        targetUrl,
        this.buildFetchInit(req, caller, initialToken, controller.signal, true)
      );

      if (res.status === 401 && !req.skipAuth && !this.hasExplicitAuthHeader(req.headers)) {
        const refreshedToken = await this.authManager.refreshAccessToken();
        if (!refreshedToken) {
          clearConnectTimer();
          if (!sink.isClosed()) {
            sink.send({
              requestId: req.requestId,
              type: 'error',
              error: await this.buildErrorFromResponse(
                res,
                req.requestId,
                targetUrl,
                'AUTH_EXPIRED'
              ),
            });
          }
          return;
        }
        res = await this.fetcher(
          targetUrl,
          this.buildFetchInit(req, caller, refreshedToken, controller.signal, true)
        );
      }

      clearConnectTimer();

      if (sink.isClosed()) {
        controller.abort();
        return;
      }

      if (!res.ok) {
        sink.send({
          requestId: req.requestId,
          type: 'error',
          error: await this.buildErrorFromResponse(res, req.requestId, targetUrl),
        });
        return;
      }

      sink.send({
        requestId: req.requestId,
        type: 'open',
        status: res.status,
        headers: serializeHeaders(res.headers),
        url: res.url || targetUrl,
      });

      if (!res.body) {
        sink.send({ requestId: req.requestId, type: 'done' });
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');

      while (true) {
        if (sink.isClosed()) {
          controller.abort();
          await reader.cancel().catch(() => {});
          return;
        }
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        if (value) {
          const text = decoder.decode(value, { stream: true });
          if (text && !sink.isClosed()) {
            sink.send({ requestId: req.requestId, type: 'chunk', chunk: text });
          }
        }
      }

      const trailing = decoder.decode();
      if (trailing && !sink.isClosed()) {
        sink.send({ requestId: req.requestId, type: 'chunk', chunk: trailing });
      }
      if (!sink.isClosed()) {
        sink.send({ requestId: req.requestId, type: 'done' });
      }
    } catch (err) {
      clearConnectTimer();
      const timeoutHit = isTimeoutTriggered();
      const userAborted = controller.signal.aborted && !timeoutHit;
      if (userAborted || sink.isClosed()) {
        if (!sink.isClosed()) {
          sink.send({ requestId: req.requestId, type: 'done' });
        }
        return;
      }
      sink.send({
        requestId: req.requestId,
        type: 'error',
        error: this.classifyCaughtError(err, req.requestId, targetUrl, false, timeoutHit),
      });
    } finally {
      clearConnectTimer();
      this.inFlight.delete(req.requestId);
    }
  }

  private hasExplicitAuthHeader(headers?: Record<string, string>): boolean {
    if (!headers) {
      return false;
    }
    return Object.keys(headers).some((key) => key.toLowerCase() === 'authorization');
  }

  private buildFetchInit(
    req: HttpWireRequest,
    caller: HttpCallerContext,
    accessToken: string | null,
    signal: AbortSignal,
    isStream: boolean
  ): RequestInit {
    const headers: Record<string, string> = {
      ...(req.headers ?? {}),
      'X-App-Version': this.appVersion,
      'X-Platform': this.platform,
      'X-Client-Id': caller.ownerId,
    };

    if (isStream && !headers.Accept && !headers.accept) {
      headers.Accept = 'text/event-stream';
    }
    if (accessToken && !req.skipAuth && !this.hasExplicitAuthHeader(headers)) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    let body: BodyInit | undefined;
    if (req.data !== undefined && req.method !== 'GET') {
      if (
        typeof req.data === 'string' ||
        req.data instanceof ArrayBuffer ||
        ArrayBuffer.isView(req.data)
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

  private async buildErrorFromResponse(
    response: Response,
    requestId: string,
    url: string,
    overrideCode?: HttpErrorCode
  ): Promise<HttpWireError> {
    const headers = serializeHeaders(response.headers);
    const data = await parseResponseBody(response, 'json').catch(() => null);
    return {
      code: overrideCode ?? mapStatusToErrorCode(response.status),
      message: response.statusText || `HTTP ${response.status}`,
      status: response.status,
      headers,
      data,
      requestId,
      url: response.url || url,
    };
  }

  private classifyCaughtError(
    err: unknown,
    requestId: string,
    url: string,
    userAborted: boolean,
    timeoutTriggered: boolean
  ): HttpWireError {
    if (userAborted) {
      return {
        code: 'ABORTED',
        message: '请求已取消',
        requestId,
        url,
      };
    }
    if (timeoutTriggered || (err instanceof Error && err.name === 'TimeoutError')) {
      return {
        code: 'TIMEOUT',
        message: '请求超时',
        requestId,
        url,
      };
    }
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        code: 'ABORTED',
        message: '请求已取消',
        requestId,
        url,
      };
    }
    return {
      code: 'NETWORK_ERROR',
      message: err instanceof Error ? err.message : String(err),
      requestId,
      url,
    };
  }
}
