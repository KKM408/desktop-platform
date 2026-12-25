/**
 * @file 主进程 HttpService / AuthManager / ServiceRegistry 单元测试
 * @description 验证 401 单飞并发刷新锁、鉴权彻底失效广播、插件域名白名单拦截、
 *              跨插件请求取消归属隔离、插件销毁自动清理与主进程 SSE 流式推送。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AuthManager,
  HttpService,
  ServiceRegistry,
} from '../node_modules/.tmp/network-test/index.js';

function createGateway(fetcher, overrides = { default: 'https://api.platform.test/api', ai: 'https://ai.platform.test/v1' }) {
  const authManager = new AuthManager();
  const serviceRegistry = new ServiceRegistry('production', overrides);
  const httpService = new HttpService({
    fetcher,
    serviceRegistry,
    authManager,
    appVersion: '1.0.0',
    platform: 'darwin',
  });
  return { authManager, serviceRegistry, httpService };
}

test('401 single-flight refresh lock deduplicates 5 concurrent requests into 1 refresh and replays all', async () => {
  let refreshCalls = 0;
  let fetchCalls = 0;

  const mockFetcher = async (_url, init) => {
    fetchCalls += 1;
    const headers = init?.headers ?? {};
    if (headers.Authorization === 'Bearer fresh-token') {
      return new Response(JSON.stringify({ ok: true, token: 'fresh-token' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ message: 'expired' }), {
      status: 401,
      statusText: 'Unauthorized',
      headers: { 'content-type': 'application/json' },
    });
  };

  const { authManager, httpService } = createGateway(mockFetcher);
  authManager.setTokens('stale-token', 'rt-1');
  authManager.setRefreshHandler(async (rt) => {
    refreshCalls += 1;
    assert.equal(rt, 'rt-1');
    await new Promise((resolve) => setTimeout(resolve, 15));
    return { accessToken: 'fresh-token', refreshToken: 'rt-2' };
  });

  const caller = { ownerId: 'com.acme.analytics', allowedDomains: [] };
  const results = await Promise.all(
    Array.from({ length: 5 }, (_, index) =>
      httpService.request({ requestId: `r-${index}`, url: '/metrics', method: 'GET' }, caller)
    )
  );

  assert.equal(refreshCalls, 1);
  assert.equal(fetchCalls, 10); // 5 次首次 401 + 5 次携带新令牌重放
  for (const res of results) {
    assert.equal(res.ok, true);
    assert.deepEqual(res.response.data, { ok: true, token: 'fresh-token' });
  }
});

test('401 refresh failure fires onAuthExpired once and returns AUTH_EXPIRED', async () => {
  let expiredEvents = 0;
  const mockFetcher = async () =>
    new Response(JSON.stringify({ message: 'invalid' }), {
      status: 401,
      statusText: 'Unauthorized',
      headers: { 'content-type': 'application/json' },
    });

  const { authManager, httpService } = createGateway(mockFetcher);
  authManager.setTokens('stale', 'bad-rt');
  authManager.onAuthExpired(() => {
    expiredEvents += 1;
  });
  authManager.setRefreshHandler(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
    return null;
  });

  const caller = { ownerId: 'host-app', allowedDomains: null };
  const results = await Promise.all([
    httpService.request({ requestId: 'a1', url: '/me' }, caller),
    httpService.request({ requestId: 'a2', url: '/me' }, caller),
  ]);

  assert.equal(expiredEvents, 1);
  assert.equal(authManager.getAccessToken(), null);
  for (const res of results) {
    assert.equal(res.ok, false);
    assert.equal(res.error.code, 'AUTH_EXPIRED');
    assert.equal(res.error.status, 401);
  }
});

test('enforces plugin domain allowlist and blocks non-HTTP protocols', async () => {
  let fetched = false;
  const { httpService } = createGateway(async () => {
    fetched = true;
    return new Response('ok', { status: 200 });
  });

  const pluginCaller = {
    ownerId: 'com.acme.ai-assistant',
    allowedDomains: ['*.openai.com'],
  };

  // 未授权外部域名被拒绝
  const blocked = await httpService.request(
    { requestId: 'b1', url: 'https://evil.example.org/steal' },
    pluginCaller
  );
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error.code, 'FORBIDDEN');
  assert.equal(fetched, false);

  // 非 HTTP 协议（file://）被拒绝
  const blockedFile = await httpService.request(
    { requestId: 'b2', url: 'file:///etc/passwd' },
    { ownerId: 'host-app', allowedDomains: null }
  );
  assert.equal(blockedFile.ok, false);
  assert.equal(blockedFile.error.code, 'FORBIDDEN');

  // 命中通配符白名单的域名放行
  const allowed = await httpService.request(
    { requestId: 'b3', url: 'https://api.openai.com/v1/models' },
    pluginCaller
  );
  assert.equal(allowed.ok, true);
  assert.equal(fetched, true);
});

test('cross-plugin abort isolation and abortByOwner cleanup on plugin destroy', async () => {
  let upstreamAborted = false;
  const mockFetcher = async (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        upstreamAborted = true;
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });

  const { httpService } = createGateway(mockFetcher);
  const pending = httpService.request(
    { requestId: 'req-owner-a', url: '/slow', timeout: 10_000 },
    { ownerId: 'plugin-a', allowedDomains: [] }
  );

  // 插件 B 试图取消插件 A 的请求必须失败
  assert.equal(httpService.abort('req-owner-a', 'plugin-b'), false);
  assert.equal(upstreamAborted, false);

  // 插件 A 销毁触发 abortByOwner('plugin-a') 立即中止底层请求
  assert.equal(httpService.abortByOwner('plugin-a'), 1);
  const result = await pending;
  assert.equal(upstreamAborted, true);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'ABORTED');
});

test('startStream pumps SSE chunks to targeted sink and aborts upstream if sink closes', async () => {
  const encoder = new TextEncoder();
  let upstreamAborted = false;

  const mockFetcher = async (_url, init) => {
    const stream = new ReadableStream({
      start(controller) {
        init?.signal?.addEventListener('abort', () => {
          upstreamAborted = true;
        });
        controller.enqueue(encoder.encode('data: chunk-1\n\n'));
        setTimeout(() => {
          if (!upstreamAborted) {
            controller.enqueue(encoder.encode('data: chunk-2\n\n'));
            controller.close();
          }
        }, 15);
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { 'content-type': 'text/event-stream' },
    });
  };

  const { httpService } = createGateway(mockFetcher);
  const messages = [];
  let closed = false;

  const started = await httpService.startStream(
    { requestId: 'sse-1', url: '/chat', service: 'ai', method: 'POST' },
    { ownerId: 'com.acme.ai-assistant', allowedDomains: [] },
    {
      send: (msg) => {
        messages.push(msg);
      },
      isClosed: () => closed,
    }
  );
  assert.equal(started.ok, true);

  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(messages[0].type, 'open');
  assert.equal(messages[1].type, 'chunk');
  assert.equal(messages[1].chunk, 'data: chunk-1\n\n');
  assert.equal(messages[2].type, 'chunk');
  assert.equal(messages[2].chunk, 'data: chunk-2\n\n');
  assert.equal(messages[3].type, 'done');

  // 模拟插件视图在流推送中途被关闭，网关自动中止上游连接
  const messages2 = [];
  closed = false;
  upstreamAborted = false;
  await httpService.startStream(
    { requestId: 'sse-2', url: '/chat', service: 'ai', method: 'POST' },
    { ownerId: 'com.acme.ai-assistant', allowedDomains: [] },
    {
      send: (msg) => {
        messages2.push(msg);
        if (msg.type === 'chunk') {
          closed = true;
        }
      },
      isClosed: () => closed,
    }
  );
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(upstreamAborted, true);
  assert.equal(messages2.some((m) => m.type === 'chunk' && m.chunk.includes('chunk-2')), false);
});
