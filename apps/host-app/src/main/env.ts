/**
 * @file 基座环境配置与调试策略统一中心（env）
 * @description 集中管理三环境（development / staging / production）识别、本机 DevServer URL 安全校验
 *              及插件热加载判定策略：
 *              - 由 electron-vite 编译期从 .env.<mode> 静态注入 import.meta.env.MAIN_VITE_APP_ENV；
 *              - development / staging：允许按插件 manifest.devServer 加载本机开发服务；
 *              - production：强制锁定 plugin:// 静态产物，禁止一切插件调试配置。
 */

import type { AppEnv, InstalledPluginInfo } from '@desktop-platform/shared-protocol';

function isValidAppEnv(value: unknown): value is AppEnv {
  return value === 'development' || value === 'staging' || value === 'production';
}

/**
 * 判定当前主进程的运行环境：
 * - 未打包态（本地开发）：优先读 process.env.APP_ENV，其次读编译期注入的 MAIN_VITE_APP_ENV，缺省为 development；
 * - 已打包态（测试/生产客户端）：仅采信编译期注入的 staging / production，缺失或异常一律锁定 production。
 */
export function resolveAppEnv(isPackaged: boolean): AppEnv {
  const embeddedEnv: unknown = import.meta.env?.MAIN_VITE_APP_ENV;

  if (!isPackaged) {
    if (isValidAppEnv(process.env.APP_ENV)) {
      return process.env.APP_ENV;
    }
    if (isValidAppEnv(embeddedEnv)) {
      return embeddedEnv;
    }
    return 'development';
  }

  if (embeddedEnv === 'staging' || embeddedEnv === 'production') {
    return embeddedEnv;
  }
  return 'production';
}

/**
 * 判断当前环境是否允许插件通过 manifest.devServer 加载本地开发服务。
 */
export function isDevServerAllowed(appEnv: AppEnv): boolean {
  return appEnv === 'development' || appEnv === 'staging';
}

/**
 * 校验并解析本机开发服务地址，仅允许 http(s)://localhost 或 http(s)://127.0.0.1。
 */
export function parseLocalDevUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * 按当前运行环境与插件清单判定该插件是否应加载本地 DevServer：
 * - production 环境恒返回 null（强制使用打包产物）；
 * - development / staging 环境下，若插件启用且 manifest.devServer.enabled === true 且为合法本机地址则返回 URL。
 */
export function resolvePluginDevServerUrl(
  plugin: InstalledPluginInfo | undefined,
  appEnv: AppEnv
): URL | null {
  if (!isDevServerAllowed(appEnv)) {
    return null;
  }
  if (!plugin || !plugin.enabled) {
    return null;
  }
  const devServer = plugin.manifest.devServer;
  if (!devServer || !devServer.enabled) {
    return null;
  }
  const parsed = parseLocalDevUrl(devServer.url);
  if (!parsed) {
    console.warn(
      `[Env] Ignore invalid devServer.url for "${plugin.manifest.id}": "${String(devServer.url)}" (only localhost/127.0.0.1 allowed)`
    );
    return null;
  }
  return parsed;
}
