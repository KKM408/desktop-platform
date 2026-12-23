/**
 * @file 文件系统能力契约（fs.*）
 * @description 定义插件在用户授权路径下读取与写入 UTF-8 文本文件的入参与返回数据结构。
 */

export interface ReadFilePayload {
  /** 必须为当前插件经由 dialog.openFile 或 dialog.saveFile 获得用户确认的文件路径 */
  filePath: string;
}

export interface ReadFileResult {
  filePath: string;
  content: string;
  bytesRead: number;
}

export interface WriteFilePayload {
  /** 必须为当前插件经由 dialog.saveFile 或 dialog.openFile 获得用户确认的目标文件路径 */
  filePath: string;
  /** 待写入的 UTF-8 文本内容 */
  content: string;
}

export interface WriteFileResult {
  filePath: string;
  bytesWritten: number;
}
