/**
 * @file React 18 AI 助手插件主组件
 * @description 演示与 Vue 3 插件进程隔离的 React 18 运行时、Hash 路由（#/chat、#/prompts）、
 *              受控剪贴板写入能力以及经由 sdk.theme.mount() 自动同步宿主深浅主题。
 */

import { useEffect, useRef, useState } from 'react';
import { sdk } from '@desktop-platform/plugin-sdk';

export default function App() {
  const [hash, setHash] = useState(window.location.hash || '#/chat');
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unbindTheme = sdk.theme.mount();
    const onHash = () => setHash(window.location.hash || '#/chat');
    window.addEventListener('hashchange', onHash);
    return () => {
      unbindTheme();
      window.removeEventListener('hashchange', onHash);
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function copyPrompt() {
    await sdk.clipboard.writeText('请帮我总结本周核心架构产出。');
    setCopied(true);
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div
      style={{
        padding: 28,
        fontFamily: 'var(--dp-font-sans)',
        color: 'var(--dp-text-primary)',
        background: 'var(--dp-bg-canvas)',
        minHeight: '100vh',
      }}
    >
      <div
        style={{
          display: 'inline-block',
          fontSize: 12,
          padding: '4px 10px',
          borderRadius: 99,
          background: 'var(--dp-accent-soft)',
          color: 'var(--dp-accent)',
          fontWeight: 500,
          marginBottom: 12,
        }}
      >
        React 18 独立插件 · Origin: {window.location.origin}
      </div>
      <h1 style={{ fontSize: 22, marginBottom: 8 }}>AI 助手插件 ({hash})</h1>
      <p style={{ color: 'var(--dp-text-muted)', fontSize: 14, marginBottom: 16 }}>
        与 Vue 3 插件完全隔离运行在独立的 WebContentsView 进程中，并自动同步基座全局深浅主题。
      </p>

      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        <a
          href="#/chat"
          style={{
            padding: '6px 12px',
            borderRadius: 'var(--dp-radius-md)',
            background: hash === '#/chat' ? 'var(--dp-accent)' : 'var(--dp-bg-surface)',
            border: '1px solid var(--dp-border-subtle)',
            color: hash === '#/chat' ? 'var(--dp-accent-text)' : 'var(--dp-text-secondary)',
            textDecoration: 'none',
            fontSize: 13,
            fontWeight: hash === '#/chat' ? 600 : 400,
          }}
        >
          智能对话
        </a>
        <a
          href="#/prompts"
          style={{
            padding: '6px 12px',
            borderRadius: 'var(--dp-radius-md)',
            background: hash === '#/prompts' ? 'var(--dp-accent)' : 'var(--dp-bg-surface)',
            border: '1px solid var(--dp-border-subtle)',
            color: hash === '#/prompts' ? 'var(--dp-accent-text)' : 'var(--dp-text-secondary)',
            textDecoration: 'none',
            fontSize: 13,
            fontWeight: hash === '#/prompts' ? 600 : 400,
          }}
        >
          提示词库
        </a>
      </div>

      <div
        style={{
          background: 'var(--dp-bg-surface)',
          border: '1px solid var(--dp-border-subtle)',
          borderRadius: 'var(--dp-radius-lg)',
          padding: 20,
        }}
      >
        {hash === '#/chat' ? (
          <>
            <h3 style={{ marginBottom: 8 }}>对话工作台</h3>
            <p style={{ color: 'var(--dp-text-muted)', fontSize: 14 }}>
              点击下方“复制示例提示词”可测试受控剪贴板权限。
            </p>
            <button
              type="button"
              aria-label="复制示例提示词到系统剪贴板"
              onClick={copyPrompt}
              style={{
                marginTop: 12,
                background: 'var(--dp-accent)',
                color: 'var(--dp-accent-text)',
                border: 'none',
                padding: '8px 14px',
                borderRadius: 'var(--dp-radius-md)',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              {copied ? '已写入剪贴板 ✅' : '复制示例提示词'}
            </button>
          </>
        ) : (
          <>
            <h3 style={{ marginBottom: 8 }}>提示词模板库</h3>
            <p style={{ color: 'var(--dp-text-muted)', fontSize: 14 }}>
              由基座贡献菜单 #/prompts 直达。
            </p>
          </>
        )}
      </div>
    </div>
  );
}
