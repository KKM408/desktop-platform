/**
 * @file 基座外壳布局尺寸常量（单一事实来源）
 * @description 统一定义侧边栏宽度与默认主窗口尺寸，同时供主进程 WebContentsView 坐标初始计算
 *              与渲染进程 CSS 变量（--host-sidebar-width）共享消费。
 */

export const HOST_LAYOUT = {
  /** 左侧极简插件导航轨宽度（px） */
  SIDEBAR_WIDTH: 72,
  /** 主窗口默认宽度（px） */
  DEFAULT_WINDOW_WIDTH: 1200,
  /** 主窗口默认高度（px） */
  DEFAULT_WINDOW_HEIGHT: 760,
} as const;
