/**
 * @file React 18 AI 助手插件主组件
 * @description 演示与 Vue 3 插件完全进程隔离的 React 18 运行时、Hash 路由（#/chat、#/prompts）
 *              及通过 @desktop-platform/plugin-sdk 调用受控剪贴板写入能力。
 */

import { useEffect, useState } from 'react';
import { sdk } from '@desktop-platform/plugin-sdk';

export default function App() {
  const [hash, setHash] = useState(window.location.hash || '#/chat');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onHash = () => setHash(window.location.hash || '#/chat');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  async function copyPrompt() {
    await sdk.invoke('clipboard.writeText', '请帮我总结本周核心架构产出。');
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div style={{ padding: 28, fontFamily: 'system-ui, sans-serif', color: '#e2e8f0', background: '#111827', minHeight: '100vh' }}>
      <div style={{ display: 'inline-block', fontSize: 12, padding: '4px 10px', borderRadius: 99, background: '#1e3a8a', color: '#60a5fa', marginBottom: 12 }}>
        React 18 独立插件 · Origin: {window.location.origin}
      </div>
      <h1 style={{ fontSize: 22, marginBottom: 8 }}>AI 助手插件 ({hash})</h1>
      <p style={{ color: '#94a3b8', fontSize: 14, marginBottom: 16 }}>
        与 Vue 3 插件完全隔离运行在独立的 WebContentsView 进程中。
      </p>

      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        <a href="#/chat" style={{ padding: '6px 12px', borderRadius: 6, background: hash === '#/chat' ? '#3b82f6' : '#1f2937', color: '#fff', textDecoration: 'none', fontSize: 13 }}>
          智能对话
        </a>
        <a href="#/prompts" style={{ padding: '6px 12px', borderRadius: 6, background: hash === '#/prompts' ? '#3b82f6' : '#1f2937', color: '#fff', textDecoration: 'none', fontSize: 13 }}>
          提示词库
        </a>
      </div>

      <div style={{ background: '#1f2937', border: '1px solid #374151', borderRadius: 10, padding: 20 }}>
        {hash === '#/chat' ? (
          <>
            <h3 style={{ marginBottom: 8 }}>对话工作台</h3>
            <p style={{ color: '#9ca3af', fontSize: 14 }}>点击上方“复制提示词”可测试受控剪贴板权限。</p>
            <button onClick={copyPrompt} style={{ marginTop: 12, background: '#3b82f6', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: 6, cursor: 'pointer' }}>
              {copied ? '已写入剪贴板 ✅' : '复制示例提示词'}
            </button>
          </>
        ) : (
          <>
            <h3 style={{ marginBottom: 8 }}>提示词模板库</h3>
            <p style={{ color: '#9ca3af', fontSize: 14 }}>由基座贡献菜单 #/prompts 直达。</p>
          </>
        )}
      </div>
    </div>
  );
}
