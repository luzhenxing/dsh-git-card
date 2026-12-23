import { resolve } from 'node:path';
import { collectGitStatus, GitError } from './git-core.js';

const API_PATH = '/git-status/api';
const BASE_TTL_MS = 1000;
const DETAIL_TTL_MS = 2000;
const MAX_CACHE_ENTRIES = 160;
const SESSION_ID_PATTERN = /^[^\u0000-\u001f\u007f]{1,200}$/;

export const inject = ['webServer', 'sessionController'];

function sessionCode(cwd) {
  const absolute = resolve(cwd);
  return process.platform === 'win32' ? absolute.toLowerCase() : absolute;
}

/**
 * Resolve the working directory without restoring an agent. Projections are the
 * authoritative source for a session (including inactive ones); the bounded
 * session list is a fallback when the projection is unavailable.
 */
export async function resolveSessionDirectory(ctx, sessionId) {
  try {
    const projection = await ctx.sessionController.projections({ sessionId }, AbortSignal.timeout(3000));
    const cwd = projection?.values?.workingDirectory;
    if (typeof cwd === 'string' && cwd.trim()) return cwd;
  } catch {
    // Fall through to the session list.
  }
  try {
    const listed = await ctx.sessionController.list({}, AbortSignal.timeout(3000));
    const item = Array.isArray(listed?.items) ? listed.items.find(entry => entry?.sessionId === sessionId) : null;
    if (typeof item?.cwd === 'string' && item.cwd.trim()) return item.cwd;
  } catch {
    // The caller reports the session as unavailable.
  }
  return null;
}

export function createStatusService(ctx, options = {}) {
  const now = options.now || (() => Date.now());
  const collect = options.collect || collectGitStatus;
  const resolveDirectory = options.resolveDirectory || (sessionId => resolveSessionDirectory(ctx, sessionId));
  const cache = new Map();
  const inflight = new Map();

  function prune() {
    if (cache.size <= MAX_CACHE_ENTRIES) return;
    const cutoff = now();
    for (const [key, entry] of cache) {
      if (entry.expires <= cutoff) cache.delete(key);
    }
    while (cache.size > MAX_CACHE_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }

  async function load(key, ttl, refresh, loader) {
    if (!refresh) {
      const cached = cache.get(key);
      if (cached && cached.expires > now()) return cached.value;
      const pending = inflight.get(key);
      if (pending) return pending;
    }
    const promise = Promise.resolve().then(loader).then(value => {
      cache.set(key, { value, expires: now() + ttl });
      prune();
      return value;
    });
    if (!refresh) {
      inflight.set(key, promise);
      promise.finally(() => {
        if (inflight.get(key) === promise) inflight.delete(key);
      }).catch(() => {});
    }
    return promise;
  }

  async function read(sessionId, { detail = false, refresh = false } = {}) {
    const cwd = await resolveDirectory(sessionId);
    if (!cwd) {
      return { ok: false, error: { code: 'session-unavailable', message: '无法获取当前会话的工作目录，请先打开一个工作区会话。' } };
    }
    try {
      const key = `${detail ? 'detail' : 'base'}:${sessionCode(cwd)}`;
      const ttl = detail ? DETAIL_TTL_MS : BASE_TTL_MS;
      const value = await load(key, ttl, Boolean(refresh), () => collect(cwd, { detail: Boolean(detail) }));
      return value;
    } catch (error) {
      if (error instanceof GitError) {
        return { ok: false, error: { code: error.code, message: error.message } };
      }
        console.error('[dsh-git-card] unexpected failure', error);
      return { ok: false, error: { code: 'internal-error', message: '读取 Git 状态时发生内部错误。' } };
    }
  }

  return {
    read,
    clear() {
      cache.clear();
      inflight.clear();
    },
  };
}

function sendJson(res, status, payload, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(JSON.stringify(payload));
}

export function apply(ctx) {
  const service = createStatusService(ctx);
  const dispose = ctx.webServer.register({
    kind: 'exact',
    path: API_PATH,
    async handler(req, res, peer) {
      // DSH's web server has already authenticated the request. Only the local
      // owner may read filesystem status; guests and anonymous callers cannot.
      if (!peer || peer.principal?.kind !== 'owner') {
        res.writeHead(403, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        res.end();
        return;
      }
      if (req.method !== 'GET') {
        sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: '只支持 GET 请求。' } }, { Allow: 'GET' });
        return;
      }

      let url;
      try {
        url = new URL(req.url, 'http://localhost');
      } catch {
        sendJson(res, 400, { ok: false, error: { code: 'bad-request', message: '请求地址无效。' } });
        return;
      }
      const sessionId = url.searchParams.get('session');
      if (!sessionId || !SESSION_ID_PATTERN.test(sessionId)) {
        sendJson(res, 400, { ok: false, error: { code: 'invalid-session-id', message: '缺少有效的会话标识。' } });
        return;
      }

      const detail = url.searchParams.get('detail') === '1';
      const refresh = url.searchParams.get('refresh') === '1';
      const result = await service.read(sessionId, { detail, refresh });
      sendJson(res, 200, result);
    },
  });

  ctx.effect(() => () => {
    service.clear();
    dispose();
  }, 'dsh-git-card route and cache');
}
