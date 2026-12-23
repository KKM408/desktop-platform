/**
 * @file Vue 3 示例插件入口
 * @description 引入平台统一 Design Token 并挂载独立运行的 Vue 3 数据分析插件应用。
 */

import { createApp } from 'vue';
import '@desktop-platform/theme/base.css';
import App from './App.vue';

createApp(App).mount('#app');
