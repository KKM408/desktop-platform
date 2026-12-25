/**
 * @file 插件受控 HTTP 与 SSE 流式能力处理器（http-capability）
 * @description 将插件发起的 http.request / http.stream / http.abort 路由至主进程唯一 HttpService，
 *              强制要求 manifest.json 声明 network:api 权限，并按插件 ID 隔离请求归属与定向流推送。
 */

import { PLUGIN_EVENTS } from '@desktop-platform/shared-protocol';
import type { HttpService } from '../network';
import type { CapabilityDefinition } from './types';

type HttpCapabilityKeys = 'http.request' | 'http.stream' | 'http.abort';

/**
 * 构建插件 HTTP 与 SSE 能力映射表，供 Capability Guard 统一挂载。
 */
export function createHttpCapabilities(
  httpService: HttpService
): Pick<
  { [K in HttpCapabilityKeys]: CapabilityDefinition<K> },
  HttpCapabilityKeys
> {
  return {
    'http.request': {
      permission: 'network:api',
      handler: (ctx, payload) =>
        httpService.request(payload, {
          ownerId: ctx.plugin.manifest.id,
          allowedDomains: ctx.plugin.manifest.allowedDomains ?? [],
        }),
    },
    'http.stream': {
      permission: 'network:api',
      handler: (ctx, payload) =>
        httpService.startStream(
          payload,
          {
            ownerId: ctx.plugin.manifest.id,
            allowedDomains: ctx.plugin.manifest.allowedDomains ?? [],
          },
          {
            send: (message) => ctx.sendEvent(PLUGIN_EVENTS.HTTP_STREAM, message),
            isClosed: () => ctx.isSenderDestroyed(),
          }
        ),
    },
    'http.abort': {
      permission: 'network:api',
      handler: (ctx, payload) => {
        httpService.abort(payload.requestId, ctx.plugin.manifest.id);
        return { ok: true };
      },
    },
  };
}
