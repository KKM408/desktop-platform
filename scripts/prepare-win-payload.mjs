/**
 * @file Windows Tauri 安装器载荷（Payload）归集脚本
 * @description 将 electron-builder --win 产出的 apps/host-app/release/win-unpacked/ 打包为 host-app.zip，
 *              并将 dist-plugins/zips/ 下各插件包按 <pluginId>.zip 归集至 apps/installer-win/src-tauri/payload/plugins/，
 *              供 Tauri 2 构建脚本（build.rs）通过 include_bytes! 编译期内嵌至单文件安装器 .exe，并在安装期按用户勾选动态释放。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AdmZip = require('adm-zip');

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(scriptDir, '..');

const winUnpackedDir =
  process.env.WIN_UNPACKED_DIR ||
  path.join(workspaceRoot, 'apps/host-app/release/win-unpacked');
const pluginsSourceRoot = path.join(workspaceRoot, 'plugins');
const pluginZipsDir = path.join(workspaceRoot, 'dist-plugins/zips');
const payloadRoot = path.join(workspaceRoot, 'apps/installer-win/src-tauri/payload');
const payloadPluginsDir = path.join(payloadRoot, 'plugins');

if (!fs.existsSync(winUnpackedDir)) {
  throw new Error(
    `[prepare-win-payload] Missing Windows host build dir: ${winUnpackedDir}. Run "pnpm dist:win" first.`
  );
}

const hostExePath = path.join(winUnpackedDir, 'PluginPlatform.exe');
if (!fs.existsSync(hostExePath)) {
  throw new Error(
    `[prepare-win-payload] Missing PluginPlatform.exe inside ${winUnpackedDir}.`
  );
}

if (!fs.existsSync(pluginZipsDir)) {
  throw new Error(
    `[prepare-win-payload] Missing plugin zips dir: ${pluginZipsDir}. Run "pnpm build:plugins" first.`
  );
}

// 1. 清理旧载荷（保留 .gitkeep 以便空仓开发态 Tauri CLI 识别 payload/ 目录）
fs.mkdirSync(payloadRoot, { recursive: true });
for (const entry of fs.readdirSync(payloadRoot)) {
  if (entry === '.gitkeep') {
    continue;
  }
  fs.rmSync(path.join(payloadRoot, entry), { recursive: true, force: true });
}
fs.mkdirSync(payloadPluginsDir, { recursive: true });

// 2. 将 win-unpacked/ 打包为 host-app.zip
const hostZip = new AdmZip();
hostZip.addLocalFolder(winUnpackedDir);
const hostZipPath = path.join(payloadRoot, 'host-app.zip');
hostZip.writeZip(hostZipPath);
console.info(`[prepare-win-payload] Packed host-app.zip -> ${hostZipPath}`);

// 3. 扫描 plugins/*/manifest.json，按 <pluginId>.zip 精确复制各插件包
let pluginCount = 0;
for (const entry of fs.readdirSync(pluginsSourceRoot, { withFileTypes: true })) {
  if (!entry.isDirectory()) {
    continue;
  }
  const manifestPath = path.join(pluginsSourceRoot, entry.name, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    continue;
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  if (!manifest.id || !manifest.version) {
    continue;
  }
  const sourceZip = path.join(pluginZipsDir, `${manifest.id}-${manifest.version}.zip`);
  if (!fs.existsSync(sourceZip)) {
    throw new Error(
      `[prepare-win-payload] Missing plugin zip "${sourceZip}". Run "pnpm build:plugins" first.`
    );
  }
  const targetZip = path.join(payloadPluginsDir, `${manifest.id}.zip`);
  fs.copyFileSync(sourceZip, targetZip);
  pluginCount += 1;
  console.info(`[prepare-win-payload] Staged plugin payload -> ${targetZip}`);
}

if (pluginCount === 0) {
  throw new Error('[prepare-win-payload] No plugin zip payloads staged.');
}
console.info(`[prepare-win-payload] Done: host-app.zip + ${pluginCount} plugin zip(s) ready.`);
