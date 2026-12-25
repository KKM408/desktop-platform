/**
 * @file IPC 通信通道与能力桥接契约
 * @description 统一定义基座主进程、基座渲染进程与插件沙箱之间的 IPC 通道常量（IPC_CHANNELS）
 *              以及受控宿主能力列表（PluginCapability）和请求体结构（BridgeRequest）。
 */

import type { PluginCapability } from './capabilities/index.js';

export const IPC_CHANNELS = {
  /** [基座渲染 -> 主进程] 获取当前全部已安装（内置/用户）插件清单及启用状态列表 */
  HOST_GET_PLUGINS: 'host:plugins:list',
  /** [基座渲染 -> 主进程] 激活指定插件的 WebContentsView 容器并跳转至目标 Hash 路由 */
  HOST_ACTIVATE_PLUGIN: 'host:plugins:activate',
  /** [基座渲染 -> 主进程] 唤起系统文件选择器导入本地 .zip 插件包并执行热安装 */
  HOST_INSTALL_ZIP: 'host:plugins:install-zip',
  /** [基座渲染 -> 主进程] 销毁目标用户插件视图并从磁盘与索引中彻底卸载 */
  HOST_UNINSTALL_PLUGIN: 'host:plugins:uninstall',
  /** [基座渲染 -> 主进程] 切换指定插件的启用/停用状态并持久化（停用时同步销毁视图） */
  HOST_TOGGLE_PLUGIN: 'host:plugins:toggle',
  /** [基座渲染 -> 主进程] 同步右侧插件插槽区域的视口坐标（x/y/width/height）以贴合布局 */
  HOST_UPDATE_BOUNDS: 'host:view:update-bounds',
  /** [基座渲染 -> 主进程] 控制当前活跃插件 WebContentsView 的显隐（切回插件中心或引导层时隐藏） */
  HOST_SET_VIEW_VISIBLE: 'host:view:set-visible',
  /** [基座渲染 -> 主进程] 查询首次启动 Onboarding 引导流程是否已完成 */
  HOST_GET_ONBOARDING_STATE: 'host:onboarding:state',
  /** [基座渲染 -> 主进程] 标记首次启动 Onboarding 引导已完成并持久化保存 */
  HOST_COMPLETE_ONBOARDING: 'host:onboarding:complete',
  /** [主进程 -> 基座渲染] 插件安装、卸载或启停变更后主动推送最新插件列表以刷新导航与卡片 */
  HOST_PLUGINS_CHANGED: 'host:plugins:changed',
  /** [基座渲染 -> 主进程] 查询当前全局主题快照（mode / resolved / tokens） */
  HOST_GET_THEME: 'host:theme:get',
  /** [基座渲染 -> 主进程] 切换全局主题模式（dark / light / system）并持久化广播 */
  HOST_SET_THEME: 'host:theme:set',
  /** [主进程 -> 基座渲染] 全局主题变化后主动推送最新 ThemeSnapshot */
  HOST_THEME_CHANGED: 'host:theme:changed',
  /** [基座渲染 -> 主进程] 获取基座版本、运行时版本与本地数据目录等系统信息 */
  HOST_GET_SYSTEM_INFO: 'host:system:info',
  /** [基座渲染 -> 主进程] 经由主进程统一网关发起标准 HTTP 请求 */
  HOST_HTTP_REQUEST: 'host:http:request',
  /** [基座渲染 -> 主进程] 经由主进程统一网关发起 SSE 流式 HTTP 请求 */
  HOST_HTTP_STREAM: 'host:http:stream',
  /** [基座渲染 -> 主进程] 中断指定 requestId 的在途请求或流式连接 */
  HOST_HTTP_ABORT: 'host:http:abort',
  /** [主进程 -> 基座渲染] 推送基座发起的 SSE 流式分片/结束/异常事件 */
  HOST_HTTP_STREAM_EVENT: 'host:http:stream-event',
  /** [主进程 -> 基座渲染] 全局鉴权彻底失效通知（401 刷新失败） */
  HOST_AUTH_EXPIRED: 'host:auth:expired',
  /** [插件沙箱 -> 主进程] 插件通过 SDK 调用受权限保护的宿主原生能力统一桥接通道（经 Capability Guard 鉴权） */
  PLUGIN_BRIDGE: 'plugin:bridge',
  /** [主进程 -> 插件沙箱] 插件页面加载完成后由主进程投递 MessageChannelMain 直连端口（port2） */
  PLUGIN_DIRECT_PORT: 'host:direct-port',
} as const;

/** 主进程向插件沙箱广播的标准事件通道名（对应 plugin-preload 中 plugin:event:<channel>） */
export const PLUGIN_EVENTS = {
  /** 全局主题模式或系统外观变更事件，载荷为 ThemeSnapshot */
  THEME_CHANGED: 'theme:changed',
  /** 主进程向发起方插件定向推送的 SSE 流式事件，载荷为 HttpStreamWireMessage */
  HTTP_STREAM: 'http:stream',
  /** 全局登录态彻底失效事件（401 刷新失败） */
  AUTH_EXPIRED: 'auth:expired',
} as const;

export interface BridgeRequest {
  capability: PluginCapability;
  payload?: unknown;
}

/** 基座运行时版本与本地存储路径信息（供设置页「存储与关于」展示） */
export interface HostSystemInfo {
  appVersion: string;
  electronVersion: string;
  chromeVersion: string;
  nodeVersion: string;
  platform: string;
  userDataDir: string;
  userPluginsDir: string;
}
