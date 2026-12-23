/**
 * @file 插件源码内容哈希计算工具
 * @description 为单个插件源码（src/、manifest.json、package.json、index.html、vite.config.*）
 *              及上游 @desktop-platform/plugin-sdk 产物计算确定性 SHA256 哈希，
 *              供 pack-plugin.mjs 与 ensure-dev-plugins.mjs 共享同一套变更判定口径。
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PLUGIN_ROOT_FILES = [
  'index.html',
  'manifest.json',
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'vite.config.mts',
  'vite.config.js',
  'vite.config.mjs',
];

const IGNORED_NAMES = new Set(['.DS_Store', 'node_modules', 'dist', '.turbo']);

/** 递归收集目录下所有文件路径并按相对路径排序 */
function collectSortedFiles(baseDir, currentDir = baseDir, acc = []) {
  if (!fs.existsSync(currentDir)) {
    return acc;
  }
  const entries = fs
    .readdirSync(currentDir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (IGNORED_NAMES.has(entry.name)) {
      continue;
    }
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectSortedFiles(baseDir, fullPath, acc);
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, fullPath).split(path.sep).join('/');
      acc.push({ rel, fullPath });
    }
  }
  return acc;
}

/** 将指定文件列表的路径与字节内容喂入哈希实例 */
function feedFilesToHash(hash, prefix, files) {
  for (const item of files) {
    hash.update(`${prefix}:${item.rel}\0`);
    hash.update(fs.readFileSync(item.fullPath));
    hash.update('\0');
  }
}

/**
 * 计算单个插件的源码与上游 SDK 合并 SHA256 哈希。
 */
export function computePluginSourceHash(pluginDir, workspaceRoot) {
  const hash = crypto.createHash('sha256');

  // 1. 插件根目录关键配置文件
  const rootFiles = [];
  for (const fileName of PLUGIN_ROOT_FILES) {
    const fullPath = path.join(pluginDir, fileName);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      rootFiles.push({ rel: fileName, fullPath });
    }
  }
  feedFilesToHash(hash, 'root', rootFiles);

  // 2. 插件 src/ 下全部源码文件
  const srcFiles = collectSortedFiles(path.join(pluginDir, 'src'));
  feedFilesToHash(hash, 'src', srcFiles);

  // 3. 上游 plugin-sdk 与 theme 产物（公共包变更时联动触发插件重编）
  const sdkDistDir = path.join(workspaceRoot, 'packages/plugin-sdk/dist');
  const sdkFiles = collectSortedFiles(sdkDistDir);
  feedFilesToHash(hash, 'sdk', sdkFiles);

  const themeSrcDir = path.join(workspaceRoot, 'packages/theme/src');
  const themeFiles = collectSortedFiles(themeSrcDir);
  feedFilesToHash(hash, 'theme', themeFiles);

  return hash.digest('hex');
}
