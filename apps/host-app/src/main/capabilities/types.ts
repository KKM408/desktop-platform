/**
 * @file 主进程能力处理器通用类型定义
 * @description 定义能力执行上下文（CapabilityContext）、单能力注册项结构（CapabilityDefinition）
 *              及插件身份反查器签名（PluginIdentityResolver）。
 */

import type {
  CapabilityPayload,
  CapabilityResult,
  InstalledPluginInfo,
  Permission,
  PluginCapability,
} from '@desktop-platform/shared-protocol';

/** 通过主进程维护的视图映射表，根据 WebContents.id 反查绑定的插件 ID */
export type PluginIdentityResolver = (webContentsId: number) => string | undefined;

export interface CapabilityContext {
  plugin: InstalledPluginInfo;
  /** 仅向当前发起请求的插件 WebContents 定向推送事件（禁止跨插件广播） */
  sendEvent: (channel: string, payload: unknown) => void;
  /** 检查发起请求的插件 WebContents 是否已销毁 */
  isSenderDestroyed: () => boolean;
}

export interface CapabilityDefinition<K extends PluginCapability> {
  /** 执行该能力所需的 manifest.json 权限声明；为 null 表示基础只读能力无需敏感权限 */
  permission: Permission | null;
  handler: (
    ctx: CapabilityContext,
    payload: CapabilityPayload<K>
  ) => CapabilityResult<K> | Promise<CapabilityResult<K>>;
}

export type CapabilityRegistry = {
  [K in PluginCapability]: CapabilityDefinition<K>;
};
