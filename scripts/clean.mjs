/**
 * @file 全仓构建产物清理脚本
 * @description 清理 Monorepo 各模块产生的 dist/、out/、release/、dist-plugins/、.turbo/ 及 Windows 安装器临时载荷，
 *              保留 node_modules 与 src-tauri/payload/.gitkeep，便于排查构建缓存串台问题。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(scriptDir, '..');

const staticTargets = [
  '.turbo',
  'dist-plugins',
  'apps/host-app/out',
  'apps/host-app/release',
  'apps/host-app/.turbo',
  'apps/installer-win/dist',
  'apps/installer-win/.turbo',
];

function collectSubpackageArtifacts(groupDir) {
  const fullGroupDir = path.join(workspaceRoot, groupDir);
  if (!fs.existsSync(fullGroupDir)) {
    return [];
  }
  const targets = [];
  for (const entry of fs.readdirSync(fullGroupDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }
    targets.push(path.join(groupDir, entry.name, 'dist'));
    targets.push(path.join(groupDir, entry.name, '.turbo'));
  }
  return targets;
}

const allTargets = [
  ...staticTargets,
  ...collectSubpackageArtifacts('packages'),
  ...collectSubpackageArtifacts('plugins'),
];

let removedCount = 0;
for (const relTarget of allTargets) {
  const absTarget = path.join(workspaceRoot, relTarget);
  if (fs.existsSync(absTarget)) {
    fs.rmSync(absTarget, { recursive: true, force: true });
    removedCount += 1;
    console.info(`[clean] Removed ${relTarget}`);
  }
}

const payloadDir = path.join(workspaceRoot, 'apps/installer-win/src-tauri/payload');
if (fs.existsSync(payloadDir)) {
  for (const entry of fs.readdirSync(payloadDir)) {
    if (entry === '.gitkeep') {
      continue;
    }
    const target = path.join(payloadDir, entry);
    fs.rmSync(target, { recursive: true, force: true });
    removedCount += 1;
    console.info(`[clean] Removed apps/installer-win/src-tauri/payload/${entry}`);
  }
}

console.info(`[clean] Done (${removedCount} target(s) cleaned).`);
