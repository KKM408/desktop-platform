/**
 * @file 标准化 HTTP 错误类与类型守卫（HttpError）
 * @description 保留跨 IPC 传回的 code / status / headers / data / requestId，并携带 handled 标记防止多层拦截器重复弹框。
 */

import type { HttpErrorCode, HttpWireError } from '@desktop-platform/shared-protocol';
import type { HttpRequestConfig } from './types.js';

export interface HttpErrorOptions {
  code: HttpErrorCode;
  message: string;
  requestId: string;
  status?: number;
  headers?: Record<string, string>;
  data?: unknown;
  url?: string;
  config?: HttpRequestConfig;
}

export class HttpError extends Error {
  public readonly code: HttpErrorCode;
  public readonly requestId: string;
  public readonly status?: number;
  public readonly headers?: Record<string, string>;
  public readonly data?: unknown;
  public readonly url?: string;
  public readonly config?: HttpRequestConfig;
  /** 标记当前错误是否已被某层渲染拦截器提示过 UI，防止重复弹窗 */
  public handled = false;

  constructor(options: HttpErrorOptions) {
    super(options.message);
    this.name = 'HttpError';
    this.code = options.code;
    this.requestId = options.requestId;
    this.status = options.status;
    this.headers = options.headers;
    this.data = options.data;
    this.url = options.url;
    this.config = options.config;
  }
}

export function isHttpError(value: unknown): value is HttpError {
  return value instanceof HttpError;
}

export function fromWireError(wire: HttpWireError, config?: HttpRequestConfig): HttpError {
  return new HttpError({
    code: wire.code,
    message: wire.message,
    requestId: wire.requestId,
    status: wire.status,
    headers: wire.headers,
    data: wire.data,
    url: wire.url,
    config,
  });
}

export function toWireError(error: HttpError): HttpWireError {
  return {
    code: error.code,
    message: error.message,
    requestId: error.requestId,
    status: error.status,
    headers: error.headers,
    data: error.data,
    url: error.url,
  };
}
