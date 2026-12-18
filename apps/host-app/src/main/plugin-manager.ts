/**
 * @file 插件生命周期管理器（PluginManager）
 * @description 负责扫描内置与用户插件目录、校验 manifest.json 与 SemVer 基座版本兼容性、
 *              实现 .zip 插件包原子热安装、插件启停/卸载及 Onboarding 状态持久化。
 */

import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import semver from 'semver';
import type { InstalledPluginInfo, PluginManifest } from '@desktop-platform/shared-protocol';

interface PersistedState {
  disabledIds: string[];
  onboardingCompleted: boolean;
}

export class PluginManager {
  private plugins = new Map<string, InstalledPluginInfo>();
  private state: PersistedState = { disabledIds: [], onboardingCompleted: false };
  private stateFilePath: string;

  constructor(
    private hostVersion: string,
    private userPluginsDir: string,
    private builtinPluginsDir: string,
    userDataDir: string
  ) {
    this.stateFilePath = path.join(userDataDir, 'plugin-state.json');
    fs.mkdirSync(this.userPluginsDir, { recursive: true });
    this.loadState();
    this.scanAll();
  }

  private loadState() {
    if (fs.existsSync(this.stateFilePath)) {
      try {
        this.state = JSON.parse(fs.readFileSync(this.stateFilePath, 'utf-8'));
      } catch {
        this.state = { disabledIds: [], onboardingCompleted: false };
      }
    }
  }

  private saveState() {
    fs.writeFileSync(this.stateFilePath, JSON.stringify(this.state, null, 2), 'utf-8');
  }

  public isOnboardingCompleted(): boolean {
    return this.state.onboardingCompleted;
  }

  public completeOnboarding() {
    this.state.onboardingCompleted = true;
    this.saveState();
  }

  public scanAll() {
    this.plugins.clear();
    this.scanDirectory(this.builtinPluginsDir, 'builtin');
    this.scanDirectory(this.userPluginsDir, 'user');
  }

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

  public list(): InstalledPluginInfo[] {
    return Array.from(this.plugins.values());
  }

  public getInstalled(pluginId: string): InstalledPluginInfo | undefined {
    return this.plugins.get(pluginId);
  }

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
