export type Permission =
  | 'fs:read:workspace'
  | 'fs:write:workspace'
  | 'dialog:openFile'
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
