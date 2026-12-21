/**
 * @file 对话框能力契约（dialog.*）
 * @description 定义插件调用系统打开文件与保存文件对话框的入参与返回数据结构。
 */

export interface DialogFileFilter {
  name: string;
  extensions: string[];
}

export interface OpenFilePayload {
  title?: string;
  defaultPath?: string;
  filters?: DialogFileFilter[];
  properties?: Array<'openFile' | 'openDirectory' | 'multiSelections'>;
}

export interface OpenFileResult {
  canceled: boolean;
  filePaths: string[];
}

export interface SaveFilePayload {
  title?: string;
  defaultPath?: string;
  filters?: DialogFileFilter[];
}

export interface SaveFileResult {
  canceled: boolean;
  filePath?: string;
}
