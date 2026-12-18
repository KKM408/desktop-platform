/**
 * @file 插件构建后自动归档脚本
 * @description 读取插件目录的 manifest.json 与 dist/，同步生成开发态免解压目录（dist-plugins/unpacked/<id>/）
 *              以及用于热拔插导入和安装包内置的标准 .zip 插件包（dist-plugins/zips/<id>-<version>.zip）。
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AdmZip = require('adm-zip');

const pluginRoot = process.cwd();
const manifestPath = path.join(pluginRoot, 'manifest.json');
const distDir = path.join(pluginRoot, 'dist');

if (!fs.existsSync(manifestPath) || !fs.existsSync(distDir)) {
  throw new Error('缺少 manifest.json 或 dist/ 目录');
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
const workspaceRoot = path.resolve(pluginRoot, '../..');
const unpackedTarget = path.join(workspaceRoot, 'dist-plugins/unpacked', manifest.id);
const zipsDir = path.join(workspaceRoot, 'dist-plugins/zips');

fs.rmSync(unpackedTarget, { recursive: true, force: true });
fs.mkdirSync(unpackedTarget, { recursive: true });
fs.mkdirSync(zipsDir, { recursive: true });

fs.copyFileSync(manifestPath, path.join(unpackedTarget, 'manifest.json'));
fs.cpSync(distDir, path.join(unpackedTarget, 'dist'), { recursive: true });

const zip = new AdmZip();
zip.addLocalFile(manifestPath);
zip.addLocalFolder(distDir, 'dist');
const zipOutput = path.join(zipsDir, `${manifest.id}-${manifest.version}.zip`);
zip.writeZip(zipOutput);

console.log(`[pack-plugin] Packed ${manifest.id}@${manifest.version} -> ${zipOutput}`);
