/**
 * @file 插件清单与运行期元数据契约定义
 * @description 定义插件权限枚举（Permission）、菜单贡献点（PluginMenuContribution）、
 *              manifest.json 结构（PluginManifest）及基座已安装插件信息（InstalledPluginInfo）。
 */

export type Permission =
  | 'fs:read:workspace'
  | 'fs:write:workspace'
  | 'dialog:openFile'
  | 'dialog:saveFile'
  | 'clipboard:read'
  | 'clipboard:write'
  | 'host:notification'
  | 'storage:local';

export interface PluginMenuContribution {
  id: string;
  title: string;
  route: string; // 插件内 Hash 路由，如 "#/dashboard"
  order?: number;
}

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  description?: string;
  engines: {
    host: string;
  };
  framework: 'vue3' | 'react' | 'vanilla';
  entry: string;
  icon?: string;
  contributes: {
    menus: PluginMenuContribution[];
  };
  permissions: Permission[];
  signature?: string;
}

export interface InstalledPluginInfo {
  manifest: PluginManifest;
  installDir: string;
  enabled: boolean;
  source: 'builtin' | 'user';
}
