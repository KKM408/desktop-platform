/**
 * @file 跨端 HTTP 与 SSE 客户端包入口（@desktop-platform/http）
 * @description 统一导出 createHttpClient、createFetchTransport、createSseParser、HttpError 及相关类型契约。
 */

export const HTTP_STREAM_EVENT = 'http:stream' as const;
export const AUTH_EXPIRED_EVENT = 'auth:expired' as const;

export { createHttpClient } from './client.js';
export { createFetchTransport, type FetchTransportOptions } from './fetch-transport.js';
export { HttpError, isHttpError, fromWireError, toWireError, type HttpErrorOptions } from './error.js';
export { createSseParser, type SseParser } from './sse.js';
export { buildRequestUrl } from './url.js';
export type {
  HttpClient,
  HttpClientDefaults,
  HttpRequestConfig,
  HttpResponse,
  HttpStreamController,
  HttpStreamEvent,
  HttpStreamHandlers,
  HttpStreamOpenMeta,
  HttpTransport,
  InterceptorManager,
  RequestFulfilledInterceptor,
  RequestRejectedInterceptor,
  ResponseFulfilledInterceptor,
  ResponseRejectedInterceptor,
} from './types.js';
