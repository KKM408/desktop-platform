/**
 * @file 跨端 HTTP 客户端类型契约（@desktop-platform/http）
 * @description 定义对齐 axios 心智的请求配置、响应结构、拦截器管理、SSE 流式回调与传输层适配器接口。
 */

import type {
  HttpMethod,
  HttpQueryParams,
  HttpResponseType,
  HttpStreamStartResult,
  HttpStreamWireMessage,
  HttpWireRequest,
  HttpWireResult,
} from '@desktop-platform/shared-protocol';
import type { HttpError } from './error.js';

export interface HttpRequestConfig {
  url: string;
  method?: HttpMethod;
  /** 目标服务名（如 'default' / 'ai'），由主进程或传输层按环境映射真实 BaseURL */
  service?: string;
  /** 显式指定 BaseURL（优先级高于实例默认 baseURL） */
  baseURL?: string;
  params?: HttpQueryParams;
  headers?: Record<string, string>;
  data?: unknown;
  /** 请求超时时间（ms），默认 15000 */
  timeout?: number;
  responseType?: HttpResponseType;
  /** 跳过自动注入 Authorization 凭证 */
  skipAuth?: boolean;
  /** 单次请求静默错误标志：通知默认错误拦截器不要弹框，由调用方自行 catch 处理 */
  silentError?: boolean;
  /** 失败重试次数（默认 0；仅对网络异常/超时/5xx 重试，不重试主动取消或鉴权失效） */
  retry?: number;
  /** 重试间隔（ms），默认 300 */
  retryDelay?: number;
  /** 标准浏览器 AbortSignal，触发后自动通知传输层中断底层连接 */
  signal?: AbortSignal;
}

export type HttpClientDefaults = Omit<HttpRequestConfig, 'url' | 'method' | 'data' | 'signal'>;

export interface HttpResponse<T = unknown> {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  data: T;
  url: string;
  config: HttpRequestConfig;
}

export interface HttpStreamEvent {
  /** SSE 事件名（未显式声明时为 'message'） */
  event: string;
  /** SSE 事件数据内容 */
  data: string;
  /** SSE 事件 ID */
  id?: string;
  /** SSE 建议重连间隔（ms） */
  retry?: number;
}

export interface HttpStreamOpenMeta {
  status: number;
  headers: Record<string, string>;
  url: string;
}

export interface HttpStreamHandlers {
  onOpen?: (meta: HttpStreamOpenMeta) => void;
  /** 按 SSE 协议解析后的结构化事件回调（适合 AI 大模型流式输出） */
  onEvent?: (event: HttpStreamEvent) => void;
  /** 原始 UTF-8 文本分片回调（适合非 SSE 纯文本流或调试观测） */
  onChunk?: (chunk: string) => void;
  onError?: (error: HttpError) => void;
  onDone?: () => void;
}

export interface HttpStreamController {
  readonly requestId: string;
  /** 主动中断当前流式连接 */
  abort: () => void;
  /** 当流正常结束、主动中断或出错后结束的 Promise */
  readonly done: Promise<void>;
}

export type RequestFulfilledInterceptor = (
  config: HttpRequestConfig
) => HttpRequestConfig | Promise<HttpRequestConfig>;
export type RequestRejectedInterceptor = (error: unknown) => unknown;

export type ResponseFulfilledInterceptor<T = unknown> = (
  response: HttpResponse<T>
) => HttpResponse<T> | Promise<HttpResponse<T>>;
export type ResponseRejectedInterceptor = (error: HttpError) => unknown;

export interface InterceptorManager<TFulfilled, TRejected> {
  use: (onFulfilled?: TFulfilled, onRejected?: TRejected) => number;
  eject: (id: number) => void;
  clear: () => void;
}

/** 底层传输适配器接口：Electron 宿主走 IPC 网关，纯浏览器自动走原生 fetch */
export interface HttpTransport {
  request: <T = unknown>(req: HttpWireRequest) => Promise<HttpWireResult<T>>;
  stream: (
    req: HttpWireRequest,
    onMessage: (message: HttpStreamWireMessage) => void
  ) => Promise<HttpStreamStartResult>;
  abort: (requestId: string) => Promise<void> | void;
}

export interface HttpClient {
  readonly interceptors: {
    request: InterceptorManager<RequestFulfilledInterceptor, RequestRejectedInterceptor>;
    response: InterceptorManager<ResponseFulfilledInterceptor, ResponseRejectedInterceptor>;
  };
  request: <T = unknown>(config: HttpRequestConfig) => Promise<HttpResponse<T>>;
  get: <T = unknown>(
    url: string,
    config?: Omit<HttpRequestConfig, 'url' | 'method' | 'data'>
  ) => Promise<T>;
  delete: <T = unknown>(
    url: string,
    config?: Omit<HttpRequestConfig, 'url' | 'method'>
  ) => Promise<T>;
  post: <T = unknown>(
    url: string,
    data?: unknown,
    config?: Omit<HttpRequestConfig, 'url' | 'method' | 'data'>
  ) => Promise<T>;
  put: <T = unknown>(
    url: string,
    data?: unknown,
    config?: Omit<HttpRequestConfig, 'url' | 'method' | 'data'>
  ) => Promise<T>;
  patch: <T = unknown>(
    url: string,
    data?: unknown,
    config?: Omit<HttpRequestConfig, 'url' | 'method' | 'data'>
  ) => Promise<T>;
  stream: (
    config: HttpRequestConfig,
    handlers: HttpStreamHandlers
  ) => HttpStreamController;
  /** 创建完全独立的子实例（复用传输层与合并默认配置，不继承父实例拦截器） */
  create: (defaults?: HttpClientDefaults) => HttpClient;
}
