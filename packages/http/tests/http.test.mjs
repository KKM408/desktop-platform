/**
 * @file @desktop-platform/http 单元测试套件
 * @description 验证 URL 参数拼接、拦截器隔离（防双弹窗）、silentError/handled 标记、错误信封保真、
 *              AbortSignal 取消、重试策略以及 RFC 8895 SSE 流式分片解析与中断。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRequestUrl,
  createFetchTransport,
  createHttpClient,
  createSseParser,
  HttpError,
  isHttpError,
} from '../dist/index.js';

test('buildRequestUrl merges baseURL, existing query and array params cleanly', () => {
  const url = buildRequestUrl('/reports?sort=desc', 'https://api.example.com/v1/', {
    page: 2,
    tag: ['a', 'b'],
    empty: null,
    missing: undefined,
  });
  assert.equal(url, 'https://api.example.com/v1/reports?sort=desc&page=2&tag=a&tag=b');
});

test('default instance and create() child instance keep error interceptors isolated (zero double popup)', async () => {
  const transport = {
    async request(req) {
      return {
        ok: false,
        error: {
          code: 'HTTP_ERROR',
          status: 500,
          message: 'Server Error',
          data: { detail: 'db down' },
          requestId: req.requestId,
          url: req.url,
        },
      };
    },
    async stream(req) {
      return { ok: true, requestId: req.requestId };
    },
    abort() {},
  };

  const defaultPopups = [];
  const pluginPopups = [];

  const defaultClient = createHttpClient(transport, { service: 'default' });
  defaultClient.interceptors.response.use(undefined, (err) => {
    if (!err.config?.silentError && !err.handled) {
      err.handled = true;
      defaultPopups.push(err.message);
    }
    return Promise.reject(err);
  });

  const pluginClient = defaultClient.create({ service: 'ai', timeout: 30_000 });
  pluginClient.interceptors.response.use(undefined, (err) => {
    if (!err.config?.silentError && !err.handled) {
      err.handled = true;
      pluginPopups.push(`plugin:${err.message}`);
    }
    return Promise.reject(err);
  });

  // 1. 插件自建实例报错：仅触发插件弹框，绝不触发默认弹框
  await assert.rejects(
    () => pluginClient.get('/chat'),
    (err) => {
      assert.equal(isHttpError(err), true);
      assert.equal(err.status, 500);
      assert.deepEqual(err.data, { detail: 'db down' });
      assert.equal(err.handled, true);
      return true;
    }
  );
  assert.deepEqual(pluginPopups, ['plugin:Server Error']);
  assert.deepEqual(defaultPopups, []);

  // 2. 默认实例传 silentError: true：不触发默认弹框
  await assert.rejects(() => defaultClient.get('/health', { silentError: true }));
  assert.deepEqual(defaultPopups, []);

  // 3. 默认实例普通报错：仅触发默认弹框
  await assert.rejects(() => defaultClient.get('/health'));
  assert.deepEqual(defaultPopups, ['Server Error']);
});

test('retries transient 5xx failures and stops immediately on AbortSignal', async () => {
  let attempts = 0;
  const abortedIds = [];
  const transport = {
    async request(req) {
      attempts += 1;
      if (attempts < 3) {
        return {
          ok: false,
          error: {
            code: 'HTTP_ERROR',
            status: 503,
            message: 'Unavailable',
            requestId: req.requestId,
          },
        };
      }
      return {
        ok: true,
        response: {
          status: 200,
          statusText: 'OK',
          headers: {},
          data: { ok: true, attempt: attempts },
          url: req.url,
        },
      };
    },
    async stream(req) {
      return { ok: true, requestId: req.requestId };
    },
    abort(id) {
      abortedIds.push(id);
    },
  };

  const client = createHttpClient(transport);
  const data = await client.get('/retry-demo', { retry: 2, retryDelay: 5 });
  assert.deepEqual(data, { ok: true, attempt: 3 });

  // 验证预取消的 AbortSignal 直接返回 ABORTED 且不触发网络请求
  const controller = new AbortController();
  controller.abort();
  const prevAttempts = attempts;
  await assert.rejects(
    () => client.get('/cancelled', { signal: controller.signal, retry: 3 }),
    (err) => err instanceof HttpError && err.code === 'ABORTED'
  );
  assert.equal(attempts, prevAttempts);
  assert.equal(abortedIds.length, 0);
});

test('createSseParser handles split chunks, CRLF, comments, multi-line data and metadata', () => {
  const events = [];
  const parser = createSseParser((ev) => events.push(ev));

  parser.feed(': keep-alive\r\n');
  parser.feed('event: delta\r\nid: 42\r\nretry: 1500\r\ndata: hello');
  parser.feed(' world\r\ndata: line 2\r\n\r\n');
  parser.feed('data: [DONE]');
  parser.flush();

  assert.equal(events.length, 2);
  assert.deepEqual(events[0], {
    event: 'delta',
    id: '42',
    retry: 1500,
    data: 'hello world\nline 2',
  });
  assert.deepEqual(events[1], {
    event: 'message',
    id: '42',
    data: '[DONE]',
  });
});

test('client.stream parses real ReadableStream SSE chunks and supports mid-stream abort', async () => {
  const encoder = new TextEncoder();
  let streamAborted = false;

  const mockFetcher = async (_url, init) => {
    const stream = new ReadableStream({
      start(controller) {
        init?.signal?.addEventListener('abort', () => {
          streamAborted = true;
          try {
            controller.close();
          } catch {
            // ignore
          }
        });
        // 故意拆分中文多字节 UTF-8 与 SSE 分片边界
        const firstPayload = encoder.encode('data: {"token":"你"}\n\n');
        const secondPayload = encoder.encode('data: {"token":"好"}\n\n');
        controller.enqueue(firstPayload.slice(0, 16));
        setTimeout(() => {
          if (streamAborted) {
            return;
          }
          controller.enqueue(firstPayload.slice(16));
          controller.enqueue(secondPayload);
          controller.close();
        }, 10);
      },
    });

    return new Response(stream, {
      status: 200,
      headers: { 'content-type': 'text/event-stream' },
    });
  };

  const client = createHttpClient(
    createFetchTransport({ fetcher: mockFetcher, services: { ai: 'https://ai.example.com' } })
  );

  const received = [];
  let openedStatus = 0;
  let doneCalled = false;

  const handle = client.stream(
    { url: '/chat', method: 'POST', service: 'ai', data: { prompt: 'hi' } },
    {
      onOpen: (meta) => {
        openedStatus = meta.status;
      },
      onEvent: (ev) => {
        received.push(JSON.parse(ev.data).token);
      },
      onDone: () => {
        doneCalled = true;
      },
    }
  );

  await handle.done;
  assert.equal(openedStatus, 200);
  assert.deepEqual(received, ['你', '好']);
  assert.equal(doneCalled, true);

  // 测试中途主动 abort
  const hangingFetcher = async (_url, init) => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: part1\n\n'));
        init?.signal?.addEventListener('abort', () => {
          streamAborted = true;
          try {
            controller.close();
          } catch {
            // ignore
          }
        });
      },
    });
    return new Response(stream, { status: 200 });
  };

  streamAborted = false;
  const abortClient = createHttpClient(createFetchTransport({ fetcher: hangingFetcher }));
  const abortEvents = [];
  const abortHandle = abortClient.stream(
    { url: 'https://ai.example.com/stream', method: 'POST' },
    {
      onEvent: (ev) => {
        abortEvents.push(ev.data);
        abortHandle.abort();
      },
    }
  );
  await abortHandle.done;
  assert.deepEqual(abortEvents, ['part1']);
  assert.equal(streamAborted, true);
});
