/**
 * @file 基座本地热更新联调启动脚本
 * @description 启动 Vite 开发服务器并轮询等待 5173 端口就绪，随后注入 VITE_DEV_SERVER_URL
 *              拉起 Electron 基座窗口；窗口关闭或收到中断信号时自动清理子进程。
 */

import { spawn } from 'node:child_process';
import http from 'node:http';

const DEV_URL = 'http://localhost:5173';
const isWin = process.platform === 'win32';
const pnpmCmd = isWin ? 'pnpm.cmd' : 'pnpm';

const viteProc = spawn(pnpmCmd, ['exec', 'vite'], { stdio: 'inherit' });

function waitForVite() {
  return new Promise((resolve) => {
    const check = () => {
      http.get(DEV_URL, () => resolve()).on('error', () => setTimeout(check, 200));
    };
    check();
  });
}

await waitForVite();

const env = { ...process.env, VITE_DEV_SERVER_URL: DEV_URL };
delete env.ELECTRON_RUN_AS_NODE;

const electronProc = spawn(pnpmCmd, ['exec', 'electron', '.'], { stdio: 'inherit', env });

const cleanup = () => {
  viteProc.kill();
  electronProc.kill();
  process.exit(0);
};

electronProc.on('exit', cleanup);
process.on('SIGINT', cleanup);
