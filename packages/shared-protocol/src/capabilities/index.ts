/**
 * @file 宿主受控能力契约汇总表（PluginCapabilityMap）
 * @description 将全部对外开放的能力名映射至精确的入参（payload）与返回值（result）类型，
 *              供主进程 capabilities 处理器与 plugin-sdk 共享强类型推导。
 */

import type {
  OpenFilePayload,
  OpenFileResult,
  SaveFilePayload,
  SaveFileResult,
} from './dialog.js';
import type {
  ReadFilePayload,
  ReadFileResult,
  WriteFilePayload,
  WriteFileResult,
} from './fs.js';
import type { NotifyPayload, OkResult } from './host.js';
import type {
  HttpAbortPayload,
  HttpStreamStartResult,
  HttpWireRequest,
  HttpWireResult,
} from './http.js';
import type { ThemeSnapshot } from './theme.js';

export interface PluginCapabilityMap {
  'host.getAppVersion': {
    payload: undefined;
    result: string;
  };
  'host.getTheme': {
    payload: undefined;
    result: ThemeSnapshot;
  };
  'host.notify': {
    payload: NotifyPayload;
    result: OkResult;
  };
  'dialog.openFile': {
    payload: OpenFilePayload | undefined;
    result: OpenFileResult;
  };
  'dialog.saveFile': {
    payload: SaveFilePayload | undefined;
    result: SaveFileResult;
  };
  'fs.readFile': {
    payload: ReadFilePayload;
    result: ReadFileResult;
  };
  'fs.writeFile': {
    payload: WriteFilePayload;
    result: WriteFileResult;
  };
  'clipboard.writeText': {
    payload: string;
    result: OkResult;
  };
  'http.request': {
    payload: HttpWireRequest;
    result: HttpWireResult;
  };
  'http.stream': {
    payload: HttpWireRequest;
    result: HttpStreamStartResult;
  };
  'http.abort': {
    payload: HttpAbortPayload;
    result: OkResult;
  };
}

export type PluginCapability = keyof PluginCapabilityMap;
export type CapabilityPayload<K extends PluginCapability> = PluginCapabilityMap[K]['payload'];
export type CapabilityResult<K extends PluginCapability> = PluginCapabilityMap[K]['result'];

export * from './dialog.js';
export * from './fs.js';
export * from './host.js';
export * from './http.js';
export * from './theme.js';
