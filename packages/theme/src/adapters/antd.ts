/**
 * @file Ant Design 5 主题适配器（@desktop-platform/theme/adapters/antd）
 * @description 将宿主下发的 ThemeSnapshot 转换为 Ant Design 5 ConfigProvider 所需的 ThemeConfig，
 *              零 antd 运行时硬依赖，使 React + AntD 5 插件与 Vue + Element Plus 插件视觉密度与配色保持一致。
 */

import type { ThemeSnapshot } from '@desktop-platform/shared-protocol';

export interface AntdThemeAlgorithms<TAlgo = unknown> {
  defaultAlgorithm: TAlgo;
  darkAlgorithm: TAlgo;
}

export interface AntdThemeConfig<TAlgo = unknown> {
  algorithm: TAlgo;
  token: {
    colorPrimary: string;
    colorSuccess: string;
    colorWarning: string;
    colorError: string;
    colorBgBase: string;
    colorBgContainer: string;
    colorBgElevated: string;
    colorTextBase: string;
    colorTextSecondary: string;
    colorBorder: string;
    colorBorderSecondary: string;
    borderRadius: number;
    borderRadiusSM: number;
    borderRadiusLG: number;
    fontFamily: string;
    fontFamilyCode: string;
  };
  components: {
    Button: { controlHeight: number };
    Input: { controlHeight: number };
    Select: { controlHeight: number };
    Table: { headerBg: string };
  };
}

/**
 * 基于平台 ThemeSnapshot 生成 Ant Design 5 ConfigProvider 的 theme 配置对象。
 */
export function createAntdThemeConfig<TAlgo = unknown>(
  snapshot: ThemeSnapshot,
  algorithms: AntdThemeAlgorithms<TAlgo>
): AntdThemeConfig<TAlgo> {
  const { resolved, tokens } = snapshot;

  return {
    algorithm: resolved === 'dark' ? algorithms.darkAlgorithm : algorithms.defaultAlgorithm,
    token: {
      colorPrimary: tokens.accent,
      colorSuccess: tokens.success,
      colorWarning: tokens.warning,
      colorError: tokens.danger,
      colorBgBase: tokens.bgCanvas,
      colorBgContainer: tokens.bgSurface,
      colorBgElevated: tokens.bgElevated,
      colorTextBase: tokens.textPrimary,
      colorTextSecondary: tokens.textSecondary,
      colorBorder: tokens.borderSubtle,
      colorBorderSecondary: tokens.borderSubtle,
      borderRadius: tokens.radiusMd,
      borderRadiusSM: tokens.radiusSm,
      borderRadiusLG: tokens.radiusLg,
      fontFamily: tokens.fontSans,
      fontFamilyCode: tokens.fontMono,
    },
    components: {
      Button: { controlHeight: 32 },
      Input: { controlHeight: 32 },
      Select: { controlHeight: 32 },
      Table: { headerBg: tokens.bgElevated },
    },
  };
}
