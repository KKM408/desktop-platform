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
  | 'storage:local'
  | 'network:api';

export interface PluginMenuContribution {
  id: string;
  title: string;
  route: string; // 插件内 Hash 路由，如 "#/dashboard"
  order?: number;
}

export type AppEnv = 'development' | 'staging' | 'production';

export interface PluginDevServerConfig {
  /** 是否在开发/测试环境启用本地 Dev Server 热加载（生产环境强制忽略） */
  enabled: boolean;
  /** 本机开发服务地址，仅允许 http(s)://localhost:<port> 或 http(s)://127.0.0.1:<port> */
  url: string;
}

export interface PluginManifest {
  id: string;
  name: string;
  /** 侧边栏窄轨展示用简短名称（建议 2~4 字，未填时展示 name） */
  shortName?: string;
  version: string;
  description?: string;
  engines: {
    host: string;
  };
  framework: 'vue3' | 'react' | 'vanilla';
  entry: string;
  /** 侧边栏图标名称（对应基座 src/renderer/assets/icons/ 下的 SVG 文件名，如 chart / sparkles / notebook / puzzle） */
  icon?: string;
  contributes: {
    menus: PluginMenuContribution[];
  };
  permissions: Permission[];
  /** 可选外部 API 域名白名单（仅当插件声明 network:api 且需访问非平台默认服务域名时校验） */
  allowedDomains?: string[];
  devServer?: PluginDevServerConfig;
  signature?: string;
}

export interface InstalledPluginInfo {
  manifest: PluginManifest;
  installDir: string;
  enabled: boolean;
  source: 'builtin' | 'user';
}
