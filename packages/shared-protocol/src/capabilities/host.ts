/**
 * @file 宿主基础能力契约（host.* / clipboard.*）
 * @description 定义系统通知与剪贴板写入等基础能力的入参与返回数据结构。
 */

export interface NotifyPayload {
  title?: string;
  body?: string;
}

export interface OkResult {
  ok: true;
}
