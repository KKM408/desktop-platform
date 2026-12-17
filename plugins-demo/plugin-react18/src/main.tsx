/**
 * @file React 18 示例插件入口
 * @description 初始化并挂载独立运行的 React 18 AI 助手插件应用。
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
