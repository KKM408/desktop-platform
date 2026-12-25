/**
 * @file HTTP 与 SSE 流式网络能力契约定义
 * @description 定义主进程网络网关与渲染进程（基座 / 插件）跨 IPC 传输的标准请求、响应、错误信封与流式事件结构。
 */

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type HttpResponseType = 'json' | 'text' | 'arrayBuffer';

export type HttpErrorCode =
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'UNAUTHORIZED'
  | 'AUTH_EXPIRED'
  | 'FORBIDDEN'
  | 'HTTP_ERROR'
  | 'BUSINESS_ERROR';

export type HttpQueryParamValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | ReadonlyArray<string | number | boolean>;

export type HttpQueryParams = Record<string, HttpQueryParamValue>;

/** 跨 IPC 传输的可序列化请求体（不含 JS 函数与 AbortSignal） */
export interface HttpWireRequest {
  /** 本次请求唯一标识，供主进程取消表与 SSE 流事件路由使用 */
  requestId: string;
  url: string;
  method?: HttpMethod;
  /** 目标后端服务标识（如 'default' / 'ai'），由主进程按当前运行环境映射 BaseURL */
  service?: string;
  /** 显式覆盖 BaseURL（插件调用外部域名时受域名白名单约束） */
  baseURL?: string;
  params?: HttpQueryParams;
  headers?: Record<string, string>;
  data?: unknown;
  timeout?: number;
  responseType?: HttpResponseType;
  /** 跳过主进程自动注入的 Authorization 凭证 */
  skipAuth?: boolean;
}

/** 跨 IPC 传输的标准成功响应 */
export interface HttpWireResponse<T = unknown> {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  data: T;
  url: string;
}

/** 跨 IPC 传输的保真错误结构（避免 Electron IPC 抛错剥离自定义属性） */
export interface HttpWireError {
  code: HttpErrorCode;
  message: string;
  status?: number;
  headers?: Record<string, string>;
  data?: unknown;
  requestId: string;
  url?: string;
}

/** 跨 IPC 请求-响应判别式信封 */
export type HttpWireResult<T = unknown> =
  | { ok: true; response: HttpWireResponse<T> }
  | { ok: false; error: HttpWireError };

/** 取消在途请求 / SSE 流的载荷 */
export interface HttpAbortPayload {
  requestId: string;
}

/** 启动 SSE 流式请求的握手返回（成功启动后由主进程持续推送 HttpStreamWireMessage） */
export type HttpStreamStartResult =
  | { ok: true; requestId: string }
  | { ok: false; error: HttpWireError };

/** 主进程向调用方定向推送的 SSE 流式事件消息 */
export type HttpStreamWireMessage =
  | {
      requestId: string;
      type: 'open';
      status: number;
      headers: Record<string, string>;
      url: string;
    }
  | {
      requestId: string;
      type: 'chunk';
      chunk: string;
    }
  | {
      requestId: string;
      type: 'done';
    }
  | {
      requestId: string;
      type: 'error';
      error: HttpWireError;
    };
