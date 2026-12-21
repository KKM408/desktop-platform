/**
 * @file 插件生命周期管理器（PluginManager）
 * @description 负责扫描内置与用户插件目录、校验 manifest.json 与 SemVer 基座版本兼容性、
 *              实现 .zip 插件包原子热安装、插件启停/卸载及 Onboarding 状态持久化。
 */

import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import semver from 'semver';
import type { AppEnv, InstalledPluginInfo, PluginManifest } from '@desktop-platform/shared-protocol';
import { resolvePluginDevServerUrl } from './env';

interface PersistedState {
  disabledIds: string[];
  onboardingCompleted: boolean;
}

export class PluginManager {
  private plugins = new Map<string, InstalledPluginInfo>();
  private state: PersistedState = { disabledIds: [], onboardingCompleted: false };
  private stateFilePath: string;

  /**
   * 初始化插件管理器：确保存放用户插件的目录存在，读取本地持久化状态并扫描全部内置/用户插件。
   */
  constructor(
    private hostVersion: string,
    private userPluginsDir: string,
    private builtinPluginsDir: string,
    userDataDir: string,
    private appEnv: AppEnv = 'production'
  ) {
    this.stateFilePath = path.join(userDataDir, 'plugin-state.json');
    fs.mkdirSync(this.userPluginsDir, { recursive: true });
    this.loadState();
    this.scanAll();
  }

  /** 从 userData/plugin-state.json 加载已停用插件列表与 Onboarding 完成状态，异常时回退为默认空状态 */
  private loadState() {
    if (fs.existsSync(this.stateFilePath)) {
      try {
        this.state = JSON.parse(fs.readFileSync(this.stateFilePath, 'utf-8'));
      } catch {
        this.state = { disabledIds: [], onboardingCompleted: false };
      }
    }
  }

  /** 将当前插件启停与 Onboarding 状态持久化写入 userData/plugin-state.json */
  private saveState() {
    fs.writeFileSync(this.stateFilePath, JSON.stringify(this.state, null, 2), 'utf-8');
  }

  /** 查询首次启动 Onboarding 引导是否已完成 */
  public isOnboardingCompleted(): boolean {
    return this.state.onboardingCompleted;
  }

  /** 标记 Onboarding 引导已完成并立即持久化 */
  public completeOnboarding() {
    this.state.onboardingCompleted = true;
    this.saveState();
  }

  /** 清空内存索引并按“内置优先、用户覆盖”顺序重新扫描全部插件目录 */
  public scanAll() {
    this.plugins.clear();
    this.scanDirectory(this.builtinPluginsDir, 'builtin');
    this.scanDirectory(this.userPluginsDir, 'user');
  }

  /**
   * 扫描指定根目录下的子文件夹，读取并校验 manifest.json 与基座 SemVer 兼容性，
   * 合法插件将登记至内存索引表中。
   */
  private scanDirectory(rootDir: string, source: 'builtin' | 'user') {
    if (!fs.existsSync(rootDir)) return;
    for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pluginDir = path.join(rootDir, entry.name);
      const manifestPath = path.join(pluginDir, 'manifest.json');
      if (!fs.existsSync(manifestPath)) continue;

      try {
        const manifest: PluginManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        if (!manifest.id || !manifest.entry) continue;
        if (manifest.engines?.host && !semver.satisfies(this.hostVersion, manifest.engines.host)) {
          console.warn(`[PluginManager] Skip ${manifest.id}: requires host ${manifest.engines.host}`);
          continue;
        }
        this.plugins.set(manifest.id, {
          manifest,
          installDir: pluginDir,
          enabled: !this.state.disabledIds.includes(manifest.id),
          source,
        });
      } catch (err) {
        console.error(`[PluginManager] Failed to parse ${manifestPath}`, err);
      }
    }
  }

  /** 返回当前所有已扫描插件的元数据与运行状态列表 */
  public list(): InstalledPluginInfo[] {
    return Array.from(this.plugins.values());
  }

  /** 按插件 ID 查询已安装插件详情；未安装返回 undefined */
  public getInstalled(pluginId: string): InstalledPluginInfo | undefined {
    return this.plugins.get(pluginId);
  }

  /** 返回当前基座运行环境（development / staging / production） */
  public getAppEnv(): AppEnv {
    return this.appEnv;
  }

  /**
   * 委托 env.ts 按当前运行环境与插件 manifest.devServer 判定是否启用本地开发服务。
   */
  public resolveActiveDevServerUrl(pluginId: string): URL | null {
    return resolvePluginDevServerUrl(this.plugins.get(pluginId), this.appEnv);
  }

  /**
   * 从本地 .zip 插件包执行原子热安装：
   * 校验 manifest.json 必填字段与基座版本兼容 → 解压至临时目录并原子替换目标目录 →
   * 自动启用插件并重新扫描刷新内存索引。
   */
  public installFromZip(zipPath: string): InstalledPluginInfo {
    const zip = new AdmZip(zipPath);
    const manifestEntry = zip.getEntry('manifest.json');
    if (!manifestEntry) {
      throw new Error('无效插件包：缺少 manifest.json');
    }

    const manifest: PluginManifest = JSON.parse(manifestEntry.getData().toString('utf-8'));
    if (!manifest.id || !manifest.version || !manifest.entry) {
      throw new Error('manifest.json 缺少必要字段 (id/version/entry)');
    }
    if (manifest.engines?.host && !semver.satisfies(this.hostVersion, manifest.engines.host)) {
      throw new Error(`插件要求基座版本 ${manifest.engines.host}，当前版本 ${this.hostVersion}`);
    }

    const tempDir = path.join(this.userPluginsDir, `.tmp-${manifest.id}-${Date.now()}`);
    const targetDir = path.join(this.userPluginsDir, manifest.id);

    try {
      zip.extractAllTo(tempDir, true);
      if (fs.existsSync(targetDir)) {
        fs.rmSync(targetDir, { recursive: true, force: true });
      }
      fs.renameSync(tempDir, targetDir);
    } catch (err) {
      if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
      throw err;
    }

    this.state.disabledIds = this.state.disabledIds.filter((id) => id !== manifest.id);
    this.saveState();
    this.scanAll();
    const installed = this.plugins.get(manifest.id);
    if (!installed) throw new Error('插件安装后未能加载');
    return installed;
  }

  /** 卸载指定用户插件（内置插件禁止卸载），删除其磁盘目录、停用状态记录及内存索引 */
  public uninstall(pluginId: string) {
    const info = this.plugins.get(pluginId);
    if (!info) return;
    if (info.source === 'builtin') {
      throw new Error('内置插件不可卸载，可选择停用');
    }
    fs.rmSync(info.installDir, { recursive: true, force: true });
    this.state.disabledIds = this.state.disabledIds.filter((id) => id !== pluginId);
    this.saveState();
    this.plugins.delete(pluginId);
  }

  /** 切换指定插件的启用/停用状态并持久化保存 */
  public toggle(pluginId: string, enabled: boolean) {
    const info = this.plugins.get(pluginId);
    if (!info) return;
    info.enabled = enabled;
    if (enabled) {
      this.state.disabledIds = this.state.disabledIds.filter((id) => id !== pluginId);
    } else if (!this.state.disabledIds.includes(pluginId)) {
      this.state.disabledIds.push(pluginId);
    }
    this.saveState();
  }
}
