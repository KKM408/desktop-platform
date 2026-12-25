/**
 * @file URL 与查询参数拼接工具
 * @description 统一处理绝对 URL、baseURL 拼接与 params 序列化（自动跳过 null/undefined 并展开数组参数）。
 */

import type { HttpQueryParams } from '@desktop-platform/shared-protocol';

function hasUrlScheme(url: string): boolean {
  return /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(url);
}

/**
 * 拼接 baseURL、path 与查询参数，返回标准请求 URL 字符串。
 */
export function buildRequestUrl(
  url: string,
  baseURL?: string,
  params?: HttpQueryParams
): string {
  let combined = url;
  if (!hasUrlScheme(url) && baseURL) {
    const cleanBase = baseURL.replace(/\/+$/, '');
    const cleanPath = url.replace(/^\/+/, '');
    combined = cleanPath ? `${cleanBase}/${cleanPath}` : cleanBase;
  }

  if (!params || Object.keys(params).length === 0) {
    return combined;
  }

  const hashIndex = combined.indexOf('#');
  const hashSuffix = hashIndex >= 0 ? combined.slice(hashIndex) : '';
  const withoutHash = hashIndex >= 0 ? combined.slice(0, hashIndex) : combined;
  const queryIndex = withoutHash.indexOf('?');
  const pathPart = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;
  const existingQuery = queryIndex >= 0 ? withoutHash.slice(queryIndex + 1) : '';

  const searchParams = new URLSearchParams(existingQuery);
  for (const [key, rawValue] of Object.entries(params)) {
    if (rawValue === null || rawValue === undefined) {
      continue;
    }
    if (Array.isArray(rawValue)) {
      for (const item of rawValue) {
        searchParams.append(key, String(item));
      }
    } else {
      searchParams.append(key, String(rawValue));
    }
  }

  const queryString = searchParams.toString();
  if (!queryString) {
    return `${pathPart}${hashSuffix}`;
  }
  return `${pathPart}?${queryString}${hashSuffix}`;
}
