/**
 * @file 基座渲染进程入口
 * @description 挂载基座外壳根组件 App.vue，负责渲染全局导航栏、插件中心与引导层。
 */

import { createApp } from 'vue';
import '@/styles/main.css';
import App from './App.vue';

createApp(App).mount('#app');
