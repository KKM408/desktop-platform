/**
 * @file Markdown 笔记插件应用入口
 * @description 引入平台统一 Design Token 样式并挂载基于 CodeMirror 6 + Vue 3 构建的笔记工作台主组件。
 */

import { createApp } from 'vue';
import '@desktop-platform/theme/base.css';
import '@/styles/main.css';
import App from './App.vue';

createApp(App).mount('#app');
