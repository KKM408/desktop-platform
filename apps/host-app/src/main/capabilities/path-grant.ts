/**
 * @file 用户确认文件路径授权表（AuthorizedPathStore）
 * @description 记录插件经由系统文件弹窗（dialog.openFile / dialog.saveFile）获得用户亲手确认的绝对路径，
 *              供 fs.readFile 与 fs.writeFile 校验访问权限，杜绝插件越权读写宿主机任意路径。
 */

import path from 'node:path';

export class AuthorizedWritePathStore {
  private readGrantsByPlugin = new Map<string, Set<string>>();
  private writeGrantsByPlugin = new Map<string, Set<string>>();

  /**
   * 为指定插件登记用户通过系统弹窗确认的读取许可路径。
   */
  public grantRead(pluginId: string, targetPath: string) {
    this.addGrant(this.readGrantsByPlugin, pluginId, targetPath);
  }

  /**
   * 为指定插件登记用户通过系统弹窗确认的写入许可路径（兼容既有调用签名）。
   */
  public grant(pluginId: string, targetPath: string) {
    this.addGrant(this.writeGrantsByPlugin, pluginId, targetPath);
  }

  /**
   * 校验指定插件是否已被用户授权读取目标路径。
   */
  public canRead(pluginId: string, targetPath: string): boolean {
    return this.hasGrant(this.readGrantsByPlugin, pluginId, targetPath);
  }

  /**
   * 校验指定插件是否已被用户授权写入目标路径（同一会话内允许对已打开/已保存文件重复保存）。
   */
  public canWrite(pluginId: string, targetPath: string): boolean {
    return this.hasGrant(this.writeGrantsByPlugin, pluginId, targetPath);
  }

  /**
   * 向指定授权集合中写入规范化后的绝对路径。
   */
  private addGrant(store: Map<string, Set<string>>, pluginId: string, targetPath: string) {
    const normalized = path.resolve(targetPath);
    let paths = store.get(pluginId);
    if (!paths) {
      paths = new Set<string>();
      store.set(pluginId, paths);
    }
    paths.add(normalized);
  }

  /**
   * 查询指定插件在授权集合中是否持有规范化目标路径的访问权。
   */
  private hasGrant(store: Map<string, Set<string>>, pluginId: string, targetPath: string): boolean {
    const paths = store.get(pluginId);
    if (!paths) {
      return false;
    }
    return paths.has(path.resolve(targetPath));
  }
}
