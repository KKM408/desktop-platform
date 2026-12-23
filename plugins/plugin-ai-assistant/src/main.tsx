/**
 * @file React 18 示例插件入口
 * @description 引入平台统一 Design Token 并挂载独立运行的 React 18 AI 助手插件应用。
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import '@desktop-platform/theme/base.css';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
