/**
 * @file Windows 自定义安装器前端入口
 * @description 加载设计 Token 样式并挂载基于 Vue 3 构建的安装向导主界面 App.vue。
 */

import { createApp } from 'vue';
import '@/styles/tokens.css';
import App from './App.vue';

createApp(App).mount('#app');
