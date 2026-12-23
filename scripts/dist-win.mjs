/**
 * @file Windows 单文件自定义安装器一键构建编排脚本
 * @description 跨平台串行执行：1) 构建 Electron win-unpacked 基座与生产插件包 ->
 *              2) 归集载荷至 src-tauri/payload -> 3) 构建 Tauri 2 无套娃单文件安装器 ->
 *              4) 输出标准命名产物 PluginPlatform-Setup.exe，消除旧版 PowerShell 不支持 && 的兼容问题。
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(scriptDir, '..');

function runStep(label, command, args) {
  console.info(`\n[dist:win] ${label}`);
  const result = spawnSync(command, args, {
    cwd: workspaceRoot,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

runStep('1/3 构建 Electron 基座目录 (win-unpacked) 与生产插件包', 'pnpm', ['dist:win:host']);
runStep('2/3 归集基座与插件载荷至 src-tauri/payload', process.execPath, [
  path.join(scriptDir, 'prepare-win-payload.mjs'),
]);
runStep('3/3 编译 Tauri 2 单文件自定义安装器 (--no-bundle)', 'pnpm', [
  '--filter',
  '@desktop-platform/installer-win',
  'tauri:build',
]);

const releaseDir = path.join(workspaceRoot, 'apps/installer-win/src-tauri/target/release');
const rawExe = path.join(releaseDir, 'installer-win.exe');
const setupExe = path.join(releaseDir, 'PluginPlatform-Setup.exe');

if (fs.existsSync(rawExe)) {
  fs.copyFileSync(rawExe, setupExe);
  const sizeMb = (fs.statSync(setupExe).size / 1024 / 1024).toFixed(1);
  console.info(`\n[dist:win] 完成单文件安装器产物: ${setupExe} (${sizeMb} MB)`);
} else {
  throw new Error(`[dist:win] 未找到预期构建产物: ${rawExe}`);
}
