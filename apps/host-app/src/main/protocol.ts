/**
 * @file 自定义安全协议处理器（plugin://）
 * @description 注册特权协议 plugin://，并为默认 Session 与各插件独立 Session 绑定资源解析逻辑，
 *              将 plugin://<id>/... 映射至插件 dist/ 目录，同时拦截 ../ 路径穿越攻击。
 */

import { net, protocol, session, type Session } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PluginManager } from './plugin-manager';

const registeredSessions = new WeakSet<Session>();

export function registerPluginSchemePrivileges() {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'plugin',
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
      },
    },
  ]);
}

export function registerPluginProtocolForSession(
  targetSession: Session,
  pluginManager: PluginManager
) {
  if (registeredSessions.has(targetSession)) return;
  registeredSessions.add(targetSession);

  targetSession.protocol.handle('plugin', (request) => {
    const url = new URL(request.url);
    const pluginId = url.hostname;
    const plugin = pluginManager.getInstalled(pluginId);

    if (!plugin || !plugin.enabled) {
      return new Response('Plugin Not Found or Disabled', { status: 404 });
    }

    const entryDir = path.dirname(plugin.manifest.entry);
    const entryFile = path.basename(plugin.manifest.entry);
    const reqPath = decodeURIComponent(
      url.pathname === '/' ? `/${entryFile}` : url.pathname
    );
    const pluginRoot = path.resolve(plugin.installDir, entryDir);
    const targetPath = path.resolve(pluginRoot, `.${reqPath}`);

    // 防止 ../ 路径穿越
    if (targetPath !== pluginRoot && !targetPath.startsWith(pluginRoot + path.sep)) {
      return new Response('Forbidden', { status: 403 });
    }

    return net.fetch(pathToFileURL(targetPath).toString());
  });
}

export function setupPluginProtocol(pluginManager: PluginManager) {
  registerPluginProtocolForSession(session.defaultSession, pluginManager);
}
