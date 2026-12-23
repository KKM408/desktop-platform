/**
 * @file Markdown 笔记插件应用入口
 * @description 加载全局基础样式并挂载基于 CodeMirror 6 + Vue 3 构建的笔记工作台主组件。
 */

import { createApp } from 'vue';
import '@/styles/main.css';
import App from './App.vue';

createApp(App).mount('#app');
