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
