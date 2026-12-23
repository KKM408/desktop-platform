/**
 * @file 插件构建产物统一扫描与归档脚本
 * @description 扫描 plugins/ 下所有（或命令行按需指定的）插件目录，读取 manifest.json 与 dist/，
 *              统一输出至根目录 dist-plugins/unpacked/<id>/ 与 dist-plugins/zips/<id>-<version>.zip；
 *              当传入 --prod 或 APP_ENV=production 时自动剥离 .zip 内 manifest.json 的 devServer 调试字段。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { computePluginSourceHash } from './plugin-hash.mjs';

const require = createRequire(import.meta.url);
const AdmZip = require('adm-zip');

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(scriptDir, '..');
const pluginsRoot = path.join(workspaceRoot, 'plugins');
const unpackedRoot = path.join(workspaceRoot, 'dist-plugins/unpacked');
const zipsRoot = path.join(workspaceRoot, 'dist-plugins/zips');

/**
 * 扫描 plugins/ 根目录，发现所有包含 manifest.json 的插件条目。
 */
function discoverPlugins() {
  if (!fs.existsSync(pluginsRoot)) {
    return [];
  }
  const discovered = [];
  for (const entry of fs.readdirSync(pluginsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }
    const pluginDir = path.join(pluginsRoot, entry.name);
    const manifestPath = path.join(pluginDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      continue;
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    if (!manifest.id || !manifest.version) {
      throw new Error(`[pack-plugin] Invalid manifest.json in ${pluginDir}: missing id or version`);
    }
    discovered.push({
      dirName: entry.name,
      pluginDir,
      manifestPath,
      distDir: path.join(pluginDir, 'dist'),
      manifest,
    });
  }
  return discovered;
}

/**
 * 将单个插件归档到 dist-plugins/unpacked/<id>/ 与 dist-plugins/zips/<id>-<version>.zip。
 */
function packSinglePlugin(plugin) {
  const { pluginDir, manifestPath, distDir, manifest } = plugin;
  if (!fs.existsSync(distDir)) {
    throw new Error(
      `[pack-plugin] Missing dist/ for "${manifest.id}" (${pluginDir}). Run vite build first.`
    );
  }

  const unpackedTarget = path.join(unpackedRoot, manifest.id);
  fs.rmSync(unpackedTarget, { recursive: true, force: true });
  fs.mkdirSync(unpackedTarget, { recursive: true });
  fs.mkdirSync(zipsRoot, { recursive: true });

  fs.copyFileSync(manifestPath, path.join(unpackedTarget, 'manifest.json'));
  fs.cpSync(distDir, path.join(unpackedTarget, 'dist'), { recursive: true });
  fs.writeFileSync(
    path.join(unpackedTarget, '.source-hash'),
    `${computePluginSourceHash(pluginDir, workspaceRoot)}\n`,
    'utf-8'
  );

  const zip = new AdmZip();
  // 生产构建（--prod 或 APP_ENV=production）打正式 .zip 时自动剥离 devServer 调试字段，防止误发带调试配置
  if (isProductionPack && 'devServer' in manifest) {
    const { devServer: _removed, ...prodManifest } = manifest;
    zip.addFile(
      'manifest.json',
      Buffer.from(`${JSON.stringify(prodManifest, null, 2)}\n`, 'utf-8')
    );
  } else {
    zip.addLocalFile(manifestPath);
  }
  zip.addLocalFolder(distDir, 'dist');

  const zipOutput = path.join(zipsRoot, `${manifest.id}-${manifest.version}.zip`);
  zip.writeZip(zipOutput);
  console.info(`[pack-plugin] Packed ${manifest.id}@${manifest.version} -> ${zipOutput}`);
}

const rawArgs = process.argv.slice(2).filter((arg) => arg !== '--');
const isProductionPack =
  rawArgs.includes('--prod') || process.env.APP_ENV === 'production';
const requestedTargets = rawArgs.filter((arg) => arg !== '--prod');

const allPlugins = discoverPlugins();

let targets = allPlugins;
if (requestedTargets.length > 0) {
  targets = [];
  for (const name of requestedTargets) {
    const matched = allPlugins.find((p) => p.dirName === name || p.manifest.id === name);
    if (!matched) {
      throw new Error(
        `[pack-plugin] Plugin "${name}" not found under plugins/. Available: ${allPlugins
          .map((p) => `${p.dirName} (${p.manifest.id})`)
          .join(', ')}`
      );
    }
    if (!targets.includes(matched)) {
      targets.push(matched);
    }
  }
}

if (targets.length === 0) {
  throw new Error('[pack-plugin] No plugins found to pack under plugins/');
}

for (const plugin of targets) {
  packSinglePlugin(plugin);
}
