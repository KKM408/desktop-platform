/**
 * @file RFC 8895 标准 SSE（Server-Sent Events）增量解析器
 * @description 处理跨 TCP/IPC 分片断裂、CRLF/LF/CR 换行、多行 data 拼接、心跳注释行及 event/id/retry 字段。
 */

import type { HttpStreamEvent } from './types.js';

export interface SseParser {
  /** 喂入一段 UTF-8 文本分片，解析出完整事件时立即触发回调 */
  feed: (chunk: string) => void;
  /** 流结束时冲刷缓冲区残留事件 */
  flush: () => void;
}

/**
 * 创建独立的增量 SSE 解析器实例。
 */
export function createSseParser(onEvent: (event: HttpStreamEvent) => void): SseParser {
  let buffer = '';
  let eventName = '';
  let dataLines: string[] = [];
  let lastEventId: string | undefined;
  let retryMs: number | undefined;
  let hasField = false;

  function dispatchCurrentEvent() {
    if (!hasField && dataLines.length === 0) {
      return;
    }
    const payload: HttpStreamEvent = {
      event: eventName || 'message',
      data: dataLines.join('\n'),
    };
    if (lastEventId !== undefined) {
      payload.id = lastEventId;
    }
    if (retryMs !== undefined) {
      payload.retry = retryMs;
    }
    eventName = '';
    dataLines = [];
    retryMs = undefined;
    hasField = false;
    onEvent(payload);
  }

  function processLine(line: string) {
    if (line === '') {
      dispatchCurrentEvent();
      return;
    }
    // 以冒号开头的为 SSE 注释/心跳行，按规范忽略
    if (line.startsWith(':')) {
      return;
    }

    const colonIndex = line.indexOf(':');
    let field: string;
    let value: string;
    if (colonIndex === -1) {
      field = line;
      value = '';
    } else {
      field = line.slice(0, colonIndex);
      value = line.slice(colonIndex + 1);
      if (value.startsWith(' ')) {
        value = value.slice(1);
      }
    }

    if (field === 'data') {
      dataLines.push(value);
      hasField = true;
    } else if (field === 'event') {
      eventName = value;
      hasField = true;
    } else if (field === 'id') {
      if (!value.includes('\0')) {
        lastEventId = value;
        hasField = true;
      }
    } else if (field === 'retry') {
      if (/^\d+$/.test(value)) {
        retryMs = Number.parseInt(value, 10);
        hasField = true;
      }
    }
  }

  function feed(chunk: string) {
    if (!chunk) {
      return;
    }
    buffer += chunk;

    let lineStart = 0;
    for (let i = 0; i < buffer.length; i += 1) {
      const ch = buffer[i];
      if (ch === '\r') {
        if (i + 1 < buffer.length && buffer[i + 1] === '\n') {
          processLine(buffer.slice(lineStart, i));
          i += 1;
          lineStart = i + 1;
        } else if (i + 1 < buffer.length) {
          processLine(buffer.slice(lineStart, i));
          lineStart = i + 1;
        } else {
          // 末尾孤立 \r 可能在下个分片紧跟 \n，留待下一次分片判断
          break;
        }
      } else if (ch === '\n') {
        processLine(buffer.slice(lineStart, i));
        lineStart = i + 1;
      }
    }

    buffer = buffer.slice(lineStart);
  }

  function flush() {
    if (buffer.length > 0) {
      const trailing = buffer.endsWith('\r') ? buffer.slice(0, -1) : buffer;
      buffer = '';
      if (trailing.length > 0) {
        processLine(trailing);
      }
    }
    dispatchCurrentEvent();
  }

  return { feed, flush };
}
