/**
 * @file 开发态插件产物增量守卫脚本
 * @description 在 pnpm dev 启动基座前快速核对 plugins/ 下各插件的源码内容哈希与 dist-plugins/unpacked/<id>/.source-hash：
 *              全部最新时毫秒级跳过；存在首次缺失、源码更新、切换分支或上游 plugin-sdk 变更时，
 *              仅针对过期插件执行增量构建与归档，免去首次必须手动 pnpm build 的前置步骤。
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { computePluginSourceHash } from './plugin-hash.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(scriptDir, '..');
const pluginsRoot = path.join(workspaceRoot, 'plugins');
const unpackedRoot = path.join(workspaceRoot, 'dist-plugins/unpacked');

/** 扫描 plugins/ 中所有合法插件目录并筛选出缺失或内容哈希过期的条目 */
function detectStalePlugins() {
  if (!fs.existsSync(pluginsRoot)) {
    return [];
  }

  const stale = [];
  const entries = fs
    .readdirSync(pluginsRoot, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const pluginDir = path.join(pluginsRoot, entry.name);
    const manifestPath = path.join(pluginDir, 'manifest.json');
    const pkgJsonPath = path.join(pluginDir, 'package.json');
    if (!fs.existsSync(manifestPath) || !fs.existsSync(pkgJsonPath)) {
      continue;
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'));
    if (!manifest.id || !pkg.name) {
      continue;
    }

    const unpackedDir = path.join(unpackedRoot, manifest.id);
    const unpackedDistDir = path.join(unpackedDir, 'dist');
    const hashFilePath = path.join(unpackedDir, '.source-hash');
    const currentHash = computePluginSourceHash(pluginDir, workspaceRoot);

    let recordedHash = '';
    if (fs.existsSync(hashFilePath)) {
      recordedHash = fs.readFileSync(hashFilePath, 'utf-8').trim();
    }

    if (!fs.existsSync(unpackedDistDir) || recordedHash !== currentHash) {
      stale.push({
        dirName: entry.name,
        pluginId: manifest.id,
        pkgName: pkg.name,
      });
    }
  }

  return stale;
}

function runCommand(command, args, useShell) {
  const result = spawnSync(command, args, {
    cwd: workspaceRoot,
    stdio: 'inherit',
    shell: useShell,
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const stalePlugins = detectStalePlugins();
if (stalePlugins.length === 0) {
  process.exit(0);
}

const names = stalePlugins.map((p) => p.dirName).join(', ');
console.info(
  `[ensure-dev-plugins] Detected ${stalePlugins.length} missing/outdated plugin(s): ${names}. Building incrementally...`
);

const turboArgs = ['exec', 'turbo', 'run', 'build'];
for (const plugin of stalePlugins) {
  turboArgs.push(`--filter=${plugin.pkgName}`);
}
runCommand('pnpm', turboArgs, process.platform === 'win32');

runCommand(
  process.execPath,
  [path.join(scriptDir, 'pack-plugin.mjs'), ...stalePlugins.map((p) => p.dirName)],
  false
);
