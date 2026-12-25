/**
 * @file 主进程网络模块统一导出入口
 * @description 汇总 AuthManager、ServiceRegistry 与 HttpService，供主进程启动装配与单测消费。
 */

export { AuthManager, type AuthExpiredListener, type TokenRefreshHandler } from './auth-manager.js';
export {
  ServiceRegistry,
  createDefaultServiceRegistry,
  type ServiceBaseUrlMap,
} from './service-registry.js';
export {
  HttpService,
  type HttpCallerContext,
  type HttpServiceOptions,
  type HttpStreamSink,
} from './http-service.js';
