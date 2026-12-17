/**
 * @file IPC 通信通道与能力桥接契约
 * @description 统一定义基座主进程、基座渲染进程与插件沙箱之间的 IPC 通道常量（IPC_CHANNELS）
 *              以及受控宿主能力列表（PluginCapability）和请求体结构（BridgeRequest）。
 */

export const IPC_CHANNELS = {
  HOST_GET_PLUGINS: 'host:plugins:list',
  HOST_ACTIVATE_PLUGIN: 'host:plugins:activate',
  HOST_INSTALL_ZIP: 'host:plugins:install-zip',
  HOST_UNINSTALL_PLUGIN: 'host:plugins:uninstall',
  HOST_TOGGLE_PLUGIN: 'host:plugins:toggle',
  HOST_UPDATE_BOUNDS: 'host:view:update-bounds',
  HOST_SET_VIEW_VISIBLE: 'host:view:set-visible',
  HOST_GET_ONBOARDING_STATE: 'host:onboarding:state',
  HOST_COMPLETE_ONBOARDING: 'host:onboarding:complete',
  HOST_PLUGINS_CHANGED: 'host:plugins:changed',
  PLUGIN_BRIDGE: 'plugin:bridge',
  PLUGIN_DIRECT_PORT: 'host:direct-port',
} as const;

export type PluginCapability =
  | 'dialog.openFile'
  | 'host.notify'
  | 'clipboard.writeText'
  | 'host.getAppVersion';

export interface BridgeRequest {
  capability: PluginCapability;
  payload?: unknown;
}
