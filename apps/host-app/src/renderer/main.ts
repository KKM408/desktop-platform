/**
 * @file 基座渲染进程入口
 * @description 引入统一 Design Token 样式并挂载基座外壳根组件 App.vue。
 */

import { createApp } from 'vue';
import 'virtual:svg-icons/register';
import '@desktop-platform/theme/base.css';
import '@/styles/main.css';
import App from './App.vue';

createApp(App).mount('#app');
