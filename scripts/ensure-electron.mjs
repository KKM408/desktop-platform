/**
 * @file Electron 运行时受控安装脚本（替代黑盒 postinstall）
 * @description 配合 pnpm-workspace.yaml 禁用 electron 内置 postinstall，
 *              提供可观测、带超时重试与多镜像自动回退（npmmirror / GitHub）的 Electron 下载，
 *              支持复用本机缓存、SHA256 完整性校验及系统原生高速解压（规避 Node v26 软链解压故障与 Windows 解压卡顿）。
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(scriptDir, '..');

const CONNECT_TIMEOUT_MS = 20_000;
const IDLE_TIMEOUT_MS = 25_000;

/** 判断是否设置了跳过二进制下载开关 */
function shouldSkipDownload() {
  const raw = process.env.ELECTRON_SKIP_BINARY_DOWNLOAD;
  if (!raw) {
    return false;
  }
  const normalized = raw.trim().toLowerCase();
  return normalized !== '' && normalized !== '0' && normalized !== 'false';
}

/** 定位 apps/host-app 依赖的 electron 包物理目录 */
function resolveElectronDir() {
  const hostPkgPath = path.join(workspaceRoot, 'apps/host-app/package.json');
  if (!fs.existsSync(hostPkgPath)) {
    return null;
  }
  const hostRequire = createRequire(hostPkgPath);
  try {
    const electronPkgJson = hostRequire.resolve('electron/package.json');
    return path.dirname(electronPkgJson);
  } catch {
    return null;
  }
}

/** 根据目标平台返回写入 path.txt 的相对可执行文件路径 */
function getPlatformExecutableRelPath(platform) {
  switch (platform) {
    case 'mas':
    case 'darwin':
      return 'Electron.app/Contents/MacOS/Electron';
    case 'freebsd':
    case 'openbsd':
    case 'linux':
      return 'electron';
    case 'win32':
      return 'electron.exe';
    default:
      throw new Error(`[ensure-electron] Unsupported Electron platform: ${platform}`);
  }
}

/** 检测目标平台与架构（兼容 macOS Rosetta 2 转译环境） */
function detectTargetPlatformArch() {
  const platform = process.env.npm_config_platform || process.platform;
  let arch = process.env.npm_config_arch || process.arch;

  if (
    platform === 'darwin' &&
    process.platform === 'darwin' &&
    arch === 'x64' &&
    process.env.npm_config_arch === undefined
  ) {
    try {
      const translated = execFileSync('sysctl', ['-in', 'sysctl.proc_translated'], {
        encoding: 'utf-8',
      }).trim();
      if (translated === '1') {
        arch = 'arm64';
      }
    } catch {
      // 非 Rosetta 环境忽略
    }
  }

  return { platform, arch };
}

/** 校验当前 electron 包是否已完整安装对应版本 */
function isAlreadyInstalled(electronDir, version, platformRelPath) {
  try {
    const installedVersion = fs
      .readFileSync(path.join(electronDir, 'dist', 'version'), 'utf-8')
      .trim()
      .replace(/^v/, '');
    if (installedVersion !== version) {
      return false;
    }

    const recordedPath = fs.readFileSync(path.join(electronDir, 'path.txt'), 'utf-8').trim();
    if (recordedPath !== platformRelPath) {
      return false;
    }
  } catch {
    return false;
  }

  const executablePath =
    process.env.ELECTRON_OVERRIDE_DIST_PATH || path.join(electronDir, 'dist', platformRelPath);
  return fs.existsSync(executablePath);
}

/** 返回当前系统的 Electron 缓存根目录 */
function getElectronCacheRoot() {
  if (process.env.ELECTRON_CACHE) {
    return process.env.ELECTRON_CACHE;
  }
  if (process.env.electron_config_cache) {
    return process.env.electron_config_cache;
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Caches', 'electron');
  }
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(localAppData, 'electron', 'Cache');
  }
  const xdgCache = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
  return path.join(xdgCache, 'electron');
}

/** 计算文件 SHA256（流式计算，避免大文件占满堆内存） */
function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

/** 校验缓存 zip 完整性；若提供期望 SHA256 则必须完全匹配 */
async function verifyZipIntegrity(zipPath, expectedSha256) {
  if (!fs.existsSync(zipPath)) {
    return false;
  }
  const stat = fs.statSync(zipPath);
  if (stat.size < 1024 * 1024) {
    return false;
  }
  if (!expectedSha256) {
    return true;
  }
  const actual = await computeFileSha256(zipPath);
  return actual.toLowerCase() === expectedSha256.toLowerCase();
}

/** 在本机缓存目录中查找已存在的完整 zip（兼容官方 @electron/get 历史哈希子目录） */
async function findReusableCachedZip(cacheRoot, zipFileName, expectedSha256) {
  const directCandidate = path.join(cacheRoot, 'direct', zipFileName);
  if (await verifyZipIntegrity(directCandidate, expectedSha256)) {
    return directCandidate;
  }

  if (!fs.existsSync(cacheRoot)) {
    return null;
  }

  for (const entry of fs.readdirSync(cacheRoot, { withFileTypes: true })) {
    const candidate = entry.isDirectory()
      ? path.join(cacheRoot, entry.name, zipFileName)
      : entry.name === zipFileName
        ? path.join(cacheRoot, entry.name)
        : null;
    if (!candidate) {
      continue;
    }
    if (await verifyZipIntegrity(candidate, expectedSha256)) {
      return candidate;
    }
  }
  return null;
}

/** 构造下载源优先级列表（本地默认 npmmirror 优先，CI 默认 GitHub 优先，互为灾备） */
function buildDownloadUrls(version, zipFileName) {
  const urls = [];

  if (process.env.ELECTRON_MIRROR) {
    const base = process.env.ELECTRON_MIRROR.replace(/\/+$/, '');
    const customDir = (process.env.ELECTRON_CUSTOM_DIR || version).replace(
      /\{\{\s*version\s*\}\}/g,
      version
    );
    urls.push(`${base}/${customDir}/${zipFileName}`);
  }

  const npmMirrorUrl = `https://npmmirror.com/mirrors/electron/${version}/${zipFileName}`;
  const githubUrl = `https://github.com/electron/electron/releases/download/v${version}/${zipFileName}`;

  if (process.env.CI === 'true') {
    urls.push(githubUrl, npmMirrorUrl);
  } else {
    urls.push(npmMirrorUrl, githubUrl);
  }

  return [...new Set(urls)];
}

/** 带连接超时 + 分片空闲超时 + 实时进度打印的流式下载 */
async function downloadWithTimeout(url, targetPath) {
  const tempPath = `${targetPath}.part-${process.pid}`;
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });

  const controller = new AbortController();
  let timeoutReason = '';
  let idleTimer = setTimeout(() => {
    timeoutReason = `connect timeout (${CONNECT_TIMEOUT_MS / 1000}s)`;
    controller.abort();
  }, CONNECT_TIMEOUT_MS);

  const resetIdleTimer = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      timeoutReason = `stream idle timeout (${IDLE_TIMEOUT_MS / 1000}s without data)`;
      controller.abort();
    }, IDLE_TIMEOUT_MS);
  };

  let writeStream = null;
  try {
    console.info(`[ensure-electron] Downloading: ${url}`);
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
    });

    if (!response.ok || !response.body) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }

    const totalBytes = Number(response.headers.get('content-length') || '0');
    writeStream = fs.createWriteStream(tempPath);

    let downloadedBytes = 0;
    let lastReportedPct = -10;
    let lastLogTime = Date.now();
    const reader = response.body.getReader();

    resetIdleTimer();
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      resetIdleTimer();
      downloadedBytes += value.byteLength;

      if (!writeStream.write(value)) {
        await new Promise((resolve, reject) => {
          writeStream.once('drain', resolve);
          writeStream.once('error', reject);
        });
      }

      const now = Date.now();
      if (totalBytes > 0) {
        const pct = Math.floor((downloadedBytes / totalBytes) * 100);
        if (pct >= lastReportedPct + 10 || (now - lastLogTime >= 3000 && pct > lastReportedPct)) {
          lastReportedPct = pct;
          lastLogTime = now;
          const mb = (downloadedBytes / 1024 / 1024).toFixed(1);
          const totalMb = (totalBytes / 1024 / 1024).toFixed(1);
          console.info(`[ensure-electron] Progress: ${pct}% (${mb} MB / ${totalMb} MB)`);
        }
      } else if (now - lastLogTime >= 3000) {
        lastLogTime = now;
        const mb = (downloadedBytes / 1024 / 1024).toFixed(1);
        console.info(`[ensure-electron] Downloaded: ${mb} MB`);
      }
    }

    await new Promise((resolve, reject) => {
      writeStream.end(() => resolve());
      writeStream.once('error', reject);
    });
    writeStream = null;

    fs.renameSync(tempPath, targetPath);
  } catch (err) {
    if (writeStream) {
      writeStream.destroy();
    }
    if (fs.existsSync(tempPath)) {
      fs.rmSync(tempPath, { force: true });
    }
    if (timeoutReason) {
      throw new Error(timeoutReason);
    }
    throw err;
  } finally {
    clearTimeout(idleTimer);
  }
}

/** 使用系统原生工具高速解压（macOS/Linux 用 unzip 保留 .app 软链；Windows 用内置 tar） */
function extractArchiveNative(zipPath, distDir) {
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  if (process.platform === 'win32') {
    try {
      execFileSync('tar', ['-xf', zipPath, '-C', distDir], { stdio: 'inherit' });
      return;
    } catch {
      execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${distDir.replace(/'/g, "''")}' -Force`,
        ],
        { stdio: 'inherit' }
      );
      return;
    }
  }

  execFileSync('unzip', ['-q', '-o', zipPath, '-d', distDir], { stdio: 'inherit' });
}

async function main() {
  if (shouldSkipDownload()) {
    console.info('[ensure-electron] Skipped (ELECTRON_SKIP_BINARY_DOWNLOAD is set).');
    return;
  }

  const electronDir = resolveElectronDir();
  if (!electronDir) {
    console.info('[ensure-electron] Electron package not found under apps/host-app; skipping.');
    return;
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(electronDir, 'package.json'), 'utf-8'));
  const version = pkg.version;
  const { platform, arch } = detectTargetPlatformArch();
  const platformRelPath = getPlatformExecutableRelPath(platform);

  if (isAlreadyInstalled(electronDir, version, platformRelPath)) {
    return;
  }

  const zipFileName = `electron-v${version}-${platform}-${arch}.zip`;
  const checksumsPath = path.join(electronDir, 'checksums.json');
  let expectedSha256 = null;
  if (fs.existsSync(checksumsPath)) {
    const checksums = JSON.parse(fs.readFileSync(checksumsPath, 'utf-8'));
    expectedSha256 = checksums[zipFileName] || null;
  }

  const cacheRoot = getElectronCacheRoot();
  let zipPath = await findReusableCachedZip(cacheRoot, zipFileName, expectedSha256);

  if (zipPath) {
    console.info(`[ensure-electron] Reusing verified local cache: ${zipPath}`);
  } else {
    const targetCachePath = path.join(cacheRoot, 'direct', zipFileName);
    const urls = buildDownloadUrls(version, zipFileName);
    let lastError = null;

    for (const url of urls) {
      try {
        await downloadWithTimeout(url, targetCachePath);
        const valid = await verifyZipIntegrity(targetCachePath, expectedSha256);
        if (!valid) {
          fs.rmSync(targetCachePath, { force: true });
          throw new Error(`SHA256 checksum mismatch for ${zipFileName}`);
        }
        zipPath = targetCachePath;
        break;
      } catch (err) {
        lastError = err;
        console.warn(
          `[ensure-electron] Failed from ${url}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    if (!zipPath) {
      throw new Error(
        `[ensure-electron] Unable to download ${zipFileName} from any mirror. Last error: ${
          lastError instanceof Error ? lastError.message : String(lastError)
        }`
      );
    }
  }

  const distDir = path.join(electronDir, 'dist');
  console.info(`[ensure-electron] Extracting ${zipFileName} -> ${distDir}`);
  extractArchiveNative(zipPath, distDir);

  const extractedTypeDef = path.join(distDir, 'electron.d.ts');
  if (fs.existsSync(extractedTypeDef)) {
    fs.renameSync(extractedTypeDef, path.join(electronDir, 'electron.d.ts'));
  }

  fs.writeFileSync(path.join(electronDir, 'path.txt'), platformRelPath, 'utf-8');
  console.info(`[ensure-electron] Ready: Electron v${version} (${platform}-${arch})`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
