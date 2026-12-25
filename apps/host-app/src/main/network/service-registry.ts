/**
 * @file 主进程多环境服务地址与域名白名单注册表（ServiceRegistry）
 * @description 按运行环境管理平台后端服务 BaseURL 映射，并在插件发起外部 URL 请求时校验协议与域名白名单，
 *              阻断 file:// 等非法协议与未授权外联。
 */

import type { AppEnv, HttpWireRequest } from '@desktop-platform/shared-protocol';
import { buildRequestUrl } from '@desktop-platform/http';

export type ServiceBaseUrlMap = Record<string, string>;

export interface ResolveUrlResult {
  ok: true;
  url: string;
}

export interface ResolveUrlFailure {
  ok: false;
  message: string;
}

const DEFAULT_ENV_SERVICES: Record<AppEnv, ServiceBaseUrlMap> = {
  development: {
    default: 'http://127.0.0.1:3000/api',
    ai: 'http://127.0.0.1:3000/api/ai',
  },
  staging: {
    default: 'https://staging-api.plugin-platform.local/api',
    ai: 'https://staging-api.plugin-platform.local/api/ai',
  },
  production: {
    default: 'https://api.plugin-platform.local/api',
    ai: 'https://api.plugin-platform.local/api/ai',
  },
};

function hasUrlScheme(value: string): boolean {
  return /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(value);
}

function matchDomainPattern(hostname: string, pattern: string): boolean {
  const normalizedHost = hostname.toLowerCase();
  const normalizedPattern = pattern.trim().toLowerCase();
  if (!normalizedPattern) {
    return false;
  }
  if (normalizedPattern.startsWith('*.')) {
    const suffix = normalizedPattern.slice(1); // '.example.com'
    return normalizedHost.endsWith(suffix) && normalizedHost.length > suffix.length;
  }
  return normalizedHost === normalizedPattern;
}

export class ServiceRegistry {
  private services: ServiceBaseUrlMap;

  constructor(appEnv: AppEnv, overrides: ServiceBaseUrlMap = {}) {
    this.services = {
      ...DEFAULT_ENV_SERVICES[appEnv],
      ...overrides,
    };
  }

  /** 注册或覆写指定服务名的 BaseURL */
  public setServiceBaseUrl(serviceName: string, baseUrl: string) {
    this.services[serviceName] = baseUrl;
  }

  /** 读取当前全部受信任平台服务的域名集合 */
  public getTrustedHostnames(): string[] {
    const hosts: string[] = [];
    for (const rawBase of Object.values(this.services)) {
      try {
        hosts.push(new URL(rawBase).hostname.toLowerCase());
      } catch {
        // 忽略非法配置项
      }
    }
    return hosts;
  }

  /**
   * 解析并校验最终请求地址。
   * @param req 跨 IPC 传入的请求配置
   * @param allowedDomains 为 null 表示基座自身（不额外限制域名）；为数组时表示插件允许访问的外部域名白名单
   */
  public resolveTargetUrl(
    req: HttpWireRequest,
    allowedDomains: ReadonlyArray<string> | null
  ): ResolveUrlResult | ResolveUrlFailure {
    const baseURL =
      req.baseURL ??
      (req.service ? this.services[req.service] : this.services.default);

    if (!hasUrlScheme(req.url) && !baseURL) {
      return {
        ok: false,
        message: req.service
          ? `未找到已注册的服务配置: "${req.service}"`
          : '请求地址缺少有效 BaseURL',
      };
    }

    const combined = buildRequestUrl(req.url, baseURL, req.params);
    let parsed: URL;
    try {
      parsed = new URL(combined);
    } catch {
      return {
        ok: false,
        message: `非法请求地址: "${combined}"`,
      };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        ok: false,
        message: `禁止访问非 HTTP/HTTPS 协议: "${parsed.protocol}"`,
      };
    }

    if (allowedDomains !== null) {
      const trustedHosts = this.getTrustedHostnames();
      const allowedList = [...trustedHosts, ...allowedDomains];
      const isPermitted = allowedList.some((pattern) =>
        matchDomainPattern(parsed.hostname, pattern)
      );
      if (!isPermitted) {
        return {
          ok: false,
          message: `域名 "${parsed.hostname}" 未在平台受信任服务或插件 allowedDomains 白名单中`,
        };
      }
    }

    return { ok: true, url: parsed.toString() };
  }
}

/**
 * 从主进程环境变量创建默认服务注册表（优先读取 MAIN_VITE_API_BASE_URL / MAIN_VITE_AI_API_BASE_URL）。
 */
export function createDefaultServiceRegistry(appEnv: AppEnv): ServiceRegistry {
  const overrides: ServiceBaseUrlMap = {};
  const envDefault =
    process.env.MAIN_VITE_API_BASE_URL || import.meta.env?.MAIN_VITE_API_BASE_URL;
  const envAi =
    process.env.MAIN_VITE_AI_API_BASE_URL || import.meta.env?.MAIN_VITE_AI_API_BASE_URL;

  if (typeof envDefault === 'string' && envDefault.trim()) {
    overrides.default = envDefault.trim();
  }
  if (typeof envAi === 'string' && envAi.trim()) {
    overrides.ai = envAi.trim();
  }
  return new ServiceRegistry(appEnv, overrides);
}
