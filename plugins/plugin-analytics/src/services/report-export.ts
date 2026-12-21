/**
 * @file 数据分析报表导出业务编排服务（report-export）
 * @description 演示插件内部业务层如何组合基座提供的通用原子能力（dialog.saveFile -> fs.writeFile -> host.notify）
 *              实现“生成 CSV 报表 -> 弹窗选择保存路径 -> 受控写入本地文件 -> 发送系统通知”的完整业务闭环。
 */

import { sdk } from '@desktop-platform/plugin-sdk';

export interface AnalyticsMetricRow {
  id: string;
  date: string;
  metric: string;
  value: number;
  unit: string;
}

export type ExportReportResult =
  | { canceled: true }
  | { canceled: false; filePath: string; bytesWritten: number };

export const SAMPLE_REPORT_ROWS: readonly AnalyticsMetricRow[] = [
  { id: 'dau', date: '2026-12-21', metric: '日活跃用户数 (DAU)', value: 12840, unit: '人' },
  { id: 'plugin-switch', date: '2026-12-21', metric: '插件热切换次数', value: 48320, unit: '次' },
  { id: 'avg-load', date: '2026-12-21', metric: '插件平均冷启动耗时', value: 142, unit: 'ms' },
  { id: 'crash-free', date: '2026-12-21', metric: '渲染进程无崩溃率', value: 99.96, unit: '%' },
];

/**
 * 按 RFC4180 规则转义单个 CSV 单元格，防止逗号、双引号或换行破坏列结构。
 */
function escapeCsvCell(raw: string | number): string {
  const text = String(raw);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * 将分析指标行序列化为带 UTF-8 BOM 的标准 CSV 文本（兼容 Excel 直接打开中文不乱码）。
 */
export function serializeReportToCsv(rows: readonly AnalyticsMetricRow[]): string {
  const header = ['日期', '指标名称', '数值', '单位'].map(escapeCsvCell).join(',');
  const lines = rows.map((row) =>
    [row.date, row.metric, row.value, row.unit].map(escapeCsvCell).join(',')
  );
  return `\uFEFF${[header, ...lines].join('\r\n')}\r\n`;
}

/**
 * 执行报表导出全链路：
 * 1. 调用基座 dialog.saveFile 弹出系统保存弹窗（同时在主进程登记一次性写入路径授权）
 * 2. 调用基座 fs.writeFile 将 CSV 写入用户确认的路径
 * 3. 调用基座 host.notify 推送系统完成通知
 */
export async function exportAnalyticsReportCsv(
  rows: readonly AnalyticsMetricRow[]
): Promise<ExportReportResult> {
  const dateStamp = rows[0]?.date ?? 'report';
  const saveRes = await sdk.dialog.saveFile({
    title: '导出数据分析报表 (.csv)',
    defaultPath: `analytics-report-${dateStamp}.csv`,
    filters: [{ name: 'CSV 报表', extensions: ['csv'] }],
  });

  if (saveRes.canceled || !saveRes.filePath) {
    return { canceled: true };
  }

  const csvContent = serializeReportToCsv(rows);
  const writeRes = await sdk.fs.writeFile({
    filePath: saveRes.filePath,
    content: csvContent,
  });

  await sdk.host.notify({
    title: '数据分析报表导出成功',
    body: `已写入 ${writeRes.bytesWritten} 字节至 ${writeRes.filePath}`,
  });

  return {
    canceled: false,
    filePath: writeRes.filePath,
    bytesWritten: writeRes.bytesWritten,
  };
}
