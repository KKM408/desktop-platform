/**
 * @file 基座全局主题状态中心（ThemeManager）
 * @description 持久化用户主题模式（dark / light / system）至 userData/theme-state.json，
 *              同步 Electron nativeTheme 并在系统外观变化或用户切换时广播最新 ThemeSnapshot。
 */

import fs from 'node:fs';
import path from 'node:path';
import { nativeTheme } from 'electron';
import type { ResolvedTheme, ThemeMode, ThemeSnapshot } from '@desktop-platform/shared-protocol';
import { createThemeSnapshot } from '@desktop-platform/theme';

interface PersistedThemeState {
  mode: ThemeMode;
}

const VALID_MODES = new Set<ThemeMode>(['dark', 'light', 'system']);

export class ThemeManager {
  private mode: ThemeMode = 'dark';
  private stateFilePath: string;
  private listeners = new Set<(snapshot: ThemeSnapshot) => void>();
  private readonly handleSystemThemeUpdated: () => void;

  /**
   * 初始化主题管理器：加载持久化主题偏好，同步 Electron nativeTheme 并监听系统外观切换。
   */
  constructor(userDataDir: string) {
    this.stateFilePath = path.join(userDataDir, 'theme-state.json');
    this.loadState();
    this.applyNativeThemeSource();

    this.handleSystemThemeUpdated = () => {
      if (this.mode === 'system') {
        this.emitChanged();
      }
    };
    nativeTheme.on('updated', this.handleSystemThemeUpdated);
  }

  /** 读取当前生效的完整主题快照（供基座、插件能力与防闪白底色共同消费） */
  public getSnapshot(): ThemeSnapshot {
    const resolved = this.resolveCurrentTheme();
    return createThemeSnapshot(this.mode, resolved);
  }

  /** 切换全局主题模式，持久化保存并向全部监听方广播最新快照 */
  public setMode(nextMode: ThemeMode): ThemeSnapshot {
    if (!VALID_MODES.has(nextMode)) {
      throw new Error(`[ThemeManager] Invalid theme mode: ${String(nextMode)}`);
    }
    this.mode = nextMode;
    this.saveState();
    this.applyNativeThemeSource();
    const snapshot = this.getSnapshot();
    this.emitChanged(snapshot);
    return snapshot;
  }

  /** 订阅主题快照变化，返回取消订阅函数 */
  public onChange(listener: (snapshot: ThemeSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** 释放系统主题监听与回调集合 */
  public dispose() {
    nativeTheme.removeListener('updated', this.handleSystemThemeUpdated);
    this.listeners.clear();
  }

  private resolveCurrentTheme(): ResolvedTheme {
    if (this.mode === 'system') {
      return nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
    }
    return this.mode;
  }

  private applyNativeThemeSource() {
    nativeTheme.themeSource = this.mode;
  }

  private emitChanged(snapshot = this.getSnapshot()) {
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private loadState() {
    if (!fs.existsSync(this.stateFilePath)) {
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.stateFilePath, 'utf-8')) as Partial<PersistedThemeState>;
      if (parsed.mode && VALID_MODES.has(parsed.mode)) {
        this.mode = parsed.mode;
      }
    } catch {
      this.mode = 'dark';
    }
  }

  private saveState() {
    fs.mkdirSync(path.dirname(this.stateFilePath), { recursive: true });
    const payload: PersistedThemeState = { mode: this.mode };
    fs.writeFileSync(this.stateFilePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf-8');
  }
}
