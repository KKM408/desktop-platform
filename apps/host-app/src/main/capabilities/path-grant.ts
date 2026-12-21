/**
 * @file 用户确认写入路径授权表（AuthorizedWritePathStore）
 * @description 记录插件经由系统保存弹窗（dialog.saveFile）获得用户亲手确认的目标路径，
 *              供 fs.writeFile 一次性消费校验，防止插件即使声明写权限后覆写宿主机任意文件。
 */

import path from 'node:path';

export class AuthorizedWritePathStore {
  private grantsByPlugin = new Map<string, Set<string>>();

  /**
   * 登记用户为指定插件确认的目标写入路径（规范化为绝对路径）。
   */
  public grant(pluginId: string, targetPath: string) {
    const normalized = path.resolve(targetPath);
    let paths = this.grantsByPlugin.get(pluginId);
    if (!paths) {
      paths = new Set<string>();
      this.grantsByPlugin.set(pluginId, paths);
    }
    paths.add(normalized);
  }

  /**
   * 校验并一次性消费指定插件对目标路径的写入授权；未授权返回 false。
   */
  public consume(pluginId: string, targetPath: string): boolean {
    const paths = this.grantsByPlugin.get(pluginId);
    if (!paths) {
      return false;
    }
    const normalized = path.resolve(targetPath);
    if (!paths.has(normalized)) {
      return false;
    }
    paths.delete(normalized);
    if (paths.size === 0) {
      this.grantsByPlugin.delete(pluginId);
    }
    return true;
  }
}
