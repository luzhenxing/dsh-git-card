import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { collectGitStatus, parseStatusV2Z } from '../git-core.js';
import { apply, createStatusService, resolveSessionDirectory } from '../index.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const BASE = resolve(HERE, '..', '.tmp', 'tests', 'work');
const PLUGIN = resolve(HERE, '..');
const samePath = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

function cleanEnv() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^GIT_(?:DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|CONFIG_PARAMETERS|CEILING_DIRECTORIES|DISCOVERY_ACROSS_FILESYSTEM|NAMESPACE)$/i.test(key)) delete env[key];
  }
  env.GIT_TERMINAL_PROMPT = '0';
  env.LC_ALL = 'C';
  env.LANG = 'C';
  return env;
}

function gitRaw(cwd, args) {
  return new Promise((resolvePromise, rejectPromise) => {
    execFile('git', ['-C', cwd, '-c', 'user.name=Test User', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', '-c', 'init.defaultBranch=master', ...args], {
      cwd, env: cleanEnv(), encoding: 'utf8', windowsHide: true,
    }, (error, stdout, stderr) => {
      if (error) rejectPromise(Object.assign(new Error(`git ${args.join(' ')} failed: ${stderr || error.message}`), { code: error.code, stdout, stderr }));
      else resolvePromise({ stdout, stderr });
    });
  });
}

async function git(cwd, args) {
  return (await gitRaw(cwd, args)).stdout.trim();
}

async function gitFails(cwd, args) {
  try {
    await gitRaw(cwd, args);
    assert.fail(`git ${args.join(' ')} unexpectedly succeeded`);
  } catch (error) {
    if (error.code === 0) throw error;
    return error;
  }
}

async function commit(cwd, message) {
  await git(cwd, ['add', '-A']);
  await git(cwd, ['commit', '-m', message]);
}

async function write(cwd, name, text) {
  const target = join(cwd, name);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, text, 'utf8');
}

function assertRepo(status, cwd) {
  assert.equal(status.ok, true);
  assert.equal(status.repo, true);
  assert.equal(samePath(status.root, cwd), true, `root ${status.root} should equal ${cwd}`);
}

test('dsh-git-card core reads real Git repositories safely', async (t) => {
  await rm(BASE, { recursive: true, force: true });
  await mkdir(BASE, { recursive: true });
  const work = join(BASE, 'work');
  await mkdir(work, { recursive: true });

  try {
    await t.test('non-repository and missing directory are structured, not errors', async () => {
      const plain = join(BASE, 'plain-dir');
      await mkdir(plain, { recursive: true });
      // The plugin itself is a Git repository after publishing, so stop Git's
      // parent discovery with an intentionally broken worktree pointer.
      await write(plain, '.git', 'gitdir: ./missing-git-dir\n');
      assert.deepEqual(await collectGitStatus(plain), { ok: true, repo: false, reason: 'not-a-repository' });
      assert.deepEqual(await collectGitStatus(join(BASE, 'does-not-exist')), { ok: true, repo: false, reason: 'directory-unavailable' });
      const missing = await collectGitStatus('');
      assert.equal(missing.repo, false);
    });

    await git(work, ['init']);

    await t.test('fresh repository: unborn master, untracked files, no commits', async () => {
      let status = await collectGitStatus(work, { detail: true });
      assertRepo(status, work);
      assert.equal(status.branch.name, 'master');
      assert.equal(status.branch.oid, null);
      assert.equal(status.branch.unborn, true);
      assert.equal(status.branch.detached, false);
      assert.equal(status.operation, null);
      assert.equal(status.clean, true);
      assert.deepEqual(status.counts, { staged: 0, unstaged: 0, untracked: 0, conflict: 0, total: 0 });
      assert.deepEqual(status.commits, []);
      await write(work, 'notes.txt', 'hello\n');
      await mkdir(join(work, 'new-dir'), { recursive: true });
      await write(work, 'new-dir/inside.txt', 'inside\n');
      status = await collectGitStatus(work, { detail: true });
      assert.equal(status.branch.unborn, true);
      assert.equal(status.clean, false);
      assert.equal(status.counts.untracked, 2);
      assert.equal(status.counts.total, 2);
      assert.deepEqual(status.files.untracked.sort(), ['new-dir/', 'notes.txt']);
      assert.equal(status.files.staged.length, 0);
    });

    await write(work, 'shared.txt', 'base\n');
    await write(work, 'old name.txt', 'rename me\n');
    await git(work, ['add', '-A']);
    await git(work, ['commit', '-m', '初始提交']);
    await write(work, 'sub/nested.txt', 'nested\n');
    await commit(work, '添加嵌套文件');

    await t.test('committed repository, subdirectory discovery and recent commits', async () => {
      const status = await collectGitStatus(work, { detail: true });
      assertRepo(status, work);
      assert.equal(status.branch.name, 'master');
      assert.match(status.branch.oid, /^[0-9a-f]{40}$/);
      assert.equal(status.branch.unborn, false);
      assert.equal(status.clean, true);
      assert.equal(status.commits.length, 2);
      assert.equal(status.commits[0].subject, '添加嵌套文件');
      assert.match(status.commits[0].hash, /^[0-9a-f]{7,}$/);
      assert.match(status.commits[0].date, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(status.repoName, 'work');
      const fromSub = await collectGitStatus(join(work, 'sub'));
      assertRepo(fromSub, work);
      assert.equal(fromSub.clean, true);
    });

    await t.test('staged, unstaged, rename with spaces and CJK are distinct', async () => {
      await write(work, 'staged.txt', 'staged\n');
      await git(work, ['add', 'staged.txt']);
      let status = await collectGitStatus(work, { detail: true });
      assert.equal(status.counts.staged, 1);
      assert.equal(status.counts.unstaged, 0);
      assert.deepEqual(status.files.staged, ['staged.txt']);
      assert.equal(status.counts.total, 1);
      await write(work, 'staged.txt', 'staged plus unstaged\n');
      status = await collectGitStatus(work, { detail: true });
      assert.equal(status.counts.staged, 1);
      assert.equal(status.counts.unstaged, 1);
      assert.equal(status.counts.total, 1);
      assert.ok(status.files.staged.includes('staged.txt'));
      assert.ok(status.files.unstaged.includes('staged.txt'));
      await git(work, ['reset', '--hard', 'HEAD']);
      await git(work, ['clean', '-fd']);

      await git(work, ['mv', 'old name.txt', '新 名字.txt']);
      status = await collectGitStatus(work, { detail: true });
      assert.equal(status.counts.staged, 1);
      assert.deepEqual(status.files.staged, ['old name.txt → 新 名字.txt']);
      await git(work, ['reset', '--hard', 'HEAD']);
      await git(work, ['clean', '-fd']);
    });

    await t.test('merge conflict is reported with operation and conflict files, then clears on abort', async () => {
      await git(work, ['checkout', '-b', 'feature']);
      await write(work, 'shared.txt', 'feature\n');
      await commit(work, 'feature change');
      await git(work, ['checkout', 'master']);
      await write(work, 'shared.txt', 'master\n');
      await commit(work, 'master change');
      const failure = await gitFails(work, ['merge', 'feature']);
      assert.notEqual(failure.code, 0);
      const status = await collectGitStatus(work, { detail: true });
      assert.equal(status.operation, 'merge');
      assert.equal(status.clean, false);
      assert.ok(status.counts.conflict >= 1);
      assert.ok(status.counts.total >= 1);
      assert.ok(status.files.conflicts.includes('shared.txt'));
      await git(work, ['merge', '--abort']);
      const after = await collectGitStatus(work, { detail: true });
      assert.equal(after.operation, null);
      assert.equal(after.clean, true);
      assert.equal(after.branch.name, 'master');
    });

    await t.test('stash count and summaries, detached HEAD, and untracked cleanup', async () => {
      await write(work, 'shared.txt', 'change to stash\n');
      await write(work, 'stash-note.txt', 'temporary\n');
      await git(work, ['stash', 'push', '-u', '-m', 'wip test']);
      let status = await collectGitStatus(work, { detail: true });
      assert.equal(status.clean, true);
      assert.equal(status.stashHint, 1);
      assert.equal(status.stashes.length, 1);
      assert.equal(status.stashes[0].ref, 'stash@{0}');
      assert.match(status.stashes[0].summary, /wip test/);
      const oid = status.branch.oid;
      await git(work, ['checkout', '--detach', 'HEAD']);
      status = await collectGitStatus(work, { detail: true });
      assert.equal(status.branch.detached, true);
      assert.equal(status.branch.name, null);
      assert.equal(status.branch.oid, oid);
      await git(work, ['checkout', 'master']);
      await git(work, ['stash', 'drop']);
      status = await collectGitStatus(work, { detail: true });
      assert.equal(status.stashes.length, 0);
      assert.equal(status.stashHint, 0);
    });

    await t.test('upstream ahead/behind and linked worktree detection', async () => {
      const sync = join(BASE, 'sync');
      const remote = join(BASE, 'sync-remote.git');
      const clone = join(BASE, 'sync-clone');
      const linked = join(BASE, 'sync-linked');
      await mkdir(sync, { recursive: true });
      await git(sync, ['init']);
      await write(sync, 'readme.txt', 'one\n');
      await commit(sync, 'first');
      await git(BASE, ['init', '--bare', remote]);
      await git(sync, ['remote', 'add', 'origin', remote]);
      await git(sync, ['push', '-u', 'origin', 'master']);

      let status = await collectGitStatus(sync, { detail: true });
      assert.equal(status.branch.upstream, 'origin/master');
      assert.equal(status.branch.ahead, 0);
      assert.equal(status.branch.behind, 0);
      assert.equal(status.branch.upstreamGone, false);

      await write(sync, 'local.txt', 'local\n');
      await commit(sync, 'local ahead');
      status = await collectGitStatus(sync);
      assert.equal(status.branch.ahead, 1);
      assert.equal(status.branch.behind, 0);

      await git(BASE, ['clone', remote, clone]);
      await write(clone, 'remote.txt', 'remote\n');
      await commit(clone, 'remote ahead');
      await git(clone, ['push', 'origin', 'master']);
      await git(sync, ['fetch', 'origin']);
      status = await collectGitStatus(sync);
      assert.equal(status.branch.ahead, 1);
      assert.equal(status.branch.behind, 1);

      await git(sync, ['worktree', 'add', '-b', 'wt-branch', linked]);
      const mainStatus = await collectGitStatus(sync);
      assert.equal(mainStatus.linkedWorktree, false);
      const linkedStatus = await collectGitStatus(linked, { detail: true });
      assert.equal(linkedStatus.linkedWorktree, true);
      assert.equal(linkedStatus.branch.name, 'wt-branch');
      assert.equal(samePath(linkedStatus.root, linked), true);
      await git(sync, ['worktree', 'remove', '--force', linked]);
    });

    await t.test('parser handles status v2 -z records including paths with spaces', () => {
      const sample = [
        '# branch.oid abcdef0123456789abcdef0123456789abcdef01',
        '# branch.head master',
        '# branch.upstream origin/master',
        '# branch.ab +2 -3',
        '# stash 4',
        '1 .M N... 100644 100644 100644 aaa bbb file with space.txt',
        '2 R. N... 100644 100644 100644 aaa bbb R100 new name.txt',
        'old name.txt',
        'u UU N... 100644 100644 100644 100644 aaa bbb ccc conflict file.txt',
        '? untracked dir/',
        '',
      ].join('\0');
      const parsed = parseStatusV2Z(sample);
      assert.equal(parsed.branch.ahead, 2);
      assert.equal(parsed.branch.behind, 3);
      assert.equal(parsed.stashHint, 4);
      assert.equal(parsed.entries.length, 4);
      assert.deepEqual(parsed.entries[1], { kind: 'rename', xy: 'R.', path: 'new name.txt', origPath: 'old name.txt' });
      assert.equal(parsed.entries[2].path, 'conflict file.txt');
      assert.equal(parsed.entries[3].path, 'untracked dir/');

      const gone = parseStatusV2Z('# branch.oid abc\0# branch.head main\0# branch.upstream origin/main\0');
      assert.equal(gone.branch.upstreamGone, true);
      assert.equal(gone.branch.ahead, null);
    });
  } finally {
    await rm(BASE, { recursive: true, force: true });
  }
});

test('service caches, deduplicates, falls back for sessions and never mutates paths', async () => {
  await rm(BASE, { recursive: true, force: true });
  await mkdir(BASE, { recursive: true });
  try {
    let clock = 1000;
    let calls = 0;
    const service = createStatusService({}, {
      now: () => clock,
      resolveDirectory: async () => 'C:/repo',
      collect: async (cwd, options) => { calls += 1; return { ok: true, repo: true, detail: Boolean(options.detail), cwd }; },
    });
    const first = await service.read('s1');
    const second = await service.read('s1');
    assert.equal(first, second);
    assert.equal(calls, 1);
    const detail = await service.read('s1', { detail: true });
    assert.equal(detail.detail, true);
    assert.equal(calls, 2);
    await service.read('s1', { refresh: true });
    assert.equal(calls, 3);
    clock += 1500;
    await service.read('s1');
    assert.equal(calls, 4);
    await service.read('unknown', { detail: false });
    clock += 3000;

    const missing = await createStatusService({}, { resolveDirectory: async () => null, collect: async () => { throw new Error('should not run'); } }).read('s2');
    assert.equal(missing.ok, false);
    assert.equal(missing.error.code, 'session-unavailable');

    let inflightCalls = 0;
    let release;
    const pending = createStatusService({}, {
      now: () => 5000,
      resolveDirectory: async () => 'C:/repo',
      collect: async () => { inflightCalls += 1; return new Promise(resolvePromise => { release = resolvePromise; }); },
    });
    const p1 = pending.read('same');
    const p2 = pending.read('same');
    await new Promise(resolvePromise => setImmediate(resolvePromise));
    assert.equal(inflightCalls, 1);
    release({ ok: true, repo: true });
    assert.deepEqual(await Promise.all([p1, p2]), [{ ok: true, repo: true }, { ok: true, repo: true }]);

    const failed = await createStatusService({}, {
      resolveDirectory: async () => 'C:/repo',
      collect: async () => { const error = new Error('git missing'); error.code = 'missing'; throw error; },
    }).read('s3');
    assert.equal(failed.ok, false);
    assert.equal(failed.error.code, 'internal-error');

    const projections = { sessionController: { projections: async () => ({ kind: 'sequenced', values: { workingDirectory: 'D:/first' } }), list: async () => ({ items: [] }) } };
    assert.equal(await resolveSessionDirectory(projections, 's'), 'D:/first');
    const fallback = { sessionController: { projections: async () => { throw new Error('cold'); }, list: async () => ({ items: [{ sessionId: 'target', cwd: 'D:/fallback' }, { sessionId: 'other', cwd: 'D:/other' }] }) } };
    assert.equal(await resolveSessionDirectory(fallback, 'target'), 'D:/fallback');
    const empty = { sessionController: { projections: async () => ({ values: {} }), list: async () => ({ items: [] }) } };
    assert.equal(await resolveSessionDirectory(empty, 'none'), null);
  } finally {
    await rm(BASE, { recursive: true, force: true });
  }
});

test('HTTP route requires owner admission and validates requests', async () => {
  const work = join(BASE, 'api-repo');
  await rm(BASE, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  await git(work, ['init']);
  await write(work, 'a.txt', 'a\n');
  await commit(work, 'api commit');
  await write(work, 'a.txt', 'changed\n');

  const routes = [];
  const cleanups = [];
  const ctx = {
    webServer: { register(route) { routes.push(route); return () => { route.disposed = true; }; } },
    sessionController: {
      projections: async ({ sessionId }) => {
        if (sessionId === 'cold') throw new Error('projection unavailable');
        if (sessionId === 'none') return { kind: 'sequenced', values: {} };
        return { kind: 'sequenced', values: { workingDirectory: work } };
      },
      list: async () => ({ items: [{ sessionId: 'cold', cwd: work }] }),
    },
    effect(fn) { const dispose = fn(); if (typeof dispose === 'function') cleanups.push(dispose); },
  };
  apply(ctx);
  assert.equal(routes.length, 1);
  assert.equal(routes[0].kind, 'exact');
  assert.equal(routes[0].path, '/git-status/api');
  const handler = routes[0].handler;

  const invoke = (request, peer = { principal: { kind: 'owner' } }) => new Promise((resolvePromise, rejectPromise) => {
    const state = { status: null, headers: null, body: '' };
    const res = {
      writeHead(status, headers) { state.status = status; state.headers = headers || {}; },
      end(chunk) { if (chunk) state.body += chunk; resolvePromise(state); },
    };
    Promise.resolve(handler({ headers: {}, method: 'GET', url: '/git-status/api', ...request }, res, peer)).catch(rejectPromise);
  });

  try {
    let result = await invoke({ url: '/git-status/api?session=s1&detail=1', headers: { host: '127.0.0.1:65205' } });
    assert.equal(result.status, 200);
    assert.match(result.headers['Content-Type'], /application\/json/);
    assert.equal(result.headers['Cache-Control'], 'no-store');
    let payload = JSON.parse(result.body);
    assert.equal(payload.ok, true);
    assert.equal(payload.repo, true);
    assert.equal(payload.branch.name, 'master');
    assert.ok(payload.files.unstaged.includes('a.txt'));
    assert.equal(payload.commits[0].subject, 'api commit');

    result = await invoke({ url: '/git-status/api?session=cold' });
    payload = JSON.parse(result.body);
    assert.equal(payload.repo, true);
    assert.equal(payload.files, undefined);

    result = await invoke({ url: '/git-status/api?session=none' });
    payload = JSON.parse(result.body);
    assert.equal(payload.ok, false);
    assert.equal(payload.error.code, 'session-unavailable');

    for (const badUrl of ['/git-status/api', '/git-status/api?session=', '/git-status/api?session=a%00b']) {
      result = await invoke({ url: badUrl });
      assert.equal(result.status, 400);
      assert.equal(JSON.parse(result.body).error.code, 'invalid-session-id');
    }
    result = await invoke({ method: 'POST', url: '/git-status/api?session=s1' });
    assert.equal(result.status, 405);
    assert.equal(result.headers.Allow, 'GET');
    assert.equal(JSON.parse(result.body).error.code, 'method-not-allowed');

    result = await invoke({ url: '/git-status/api?session=s1' }, { principal: { kind: 'guest' } });
    assert.equal(result.status, 403);
    assert.equal(result.body, '');
    result = await invoke({ url: '/git-status/api?session=s1' }, null);
    assert.equal(result.status, 403);
    assert.equal(result.body, '');
  } finally {
    for (const dispose of cleanups.reverse()) dispose();
    assert.equal(routes[0].disposed, true);
    await rm(BASE, { recursive: true, force: true });
  }
});

test('client loader registers all four slots and disposes resources cleanly', async () => {
  const source = await readFile(join(PLUGIN, 'client.js'), 'utf8');
  let definition = null;
  let styleRemoved = false;
  const fakeDocument = {
    createElement() { return { textContent: '', remove() { styleRemoved = true; } }; },
    head: { appendChild() {} },
  };
  const sandbox = { window: { __ModuleLoader__: { load(value) { definition = value; } } }, document: fakeDocument, URLSearchParams, setTimeout, clearTimeout, AbortController };
  vm.runInNewContext(source, sandbox, { filename: 'client.js' });
  assert.ok(definition);
  assert.equal(definition.id, 'dsh-git-card');
  const fakeReact = {
    createElement: (...args) => args,
    useState: () => [null, () => {}],
    useEffect: () => {},
    useLayoutEffect: () => {},
    useRef: () => ({ current: null }),
    useCallback: fn => fn,
    useSyncExternalStore: () => null,
  };
  const plugin = definition.factory((name) => { assert.equal(name, 'react'); return fakeReact; });
  assert.deepEqual([...plugin.inject], ['slots', 'locale']);
  const slots = [];
  const registrations = [];
  const disposers = [];
  const ctx = {
    document: fakeDocument,
    locale: {
      register(namespace, locale, dict) { registrations.push(namespace + ':' + locale); assert.ok(Object.keys(dict).length > 20); return () => {}; },
      subscribe: () => () => {},
      getSnapshot: () => 'zh-CN',
    },
    slots: {
      inject(name, callback) { return callback(); },
      register(config) { slots.push(config.name); return () => {}; },
    },
    effect(fn) { const dispose = fn(); if (typeof dispose === 'function') disposers.push(dispose); },
  };
  plugin.apply(ctx);
  assert.deepEqual(slots, ['conversation.input.left', 'sidebar.session.row.trailing', 'sidebar.session.row.hover', 'shell.overlay']);
  assert.deepEqual(registrations.sort(), ['dshGitStatus:en', 'dshGitStatus:zh']);
  for (const dispose of disposers.reverse()) dispose();
  assert.equal(styleRemoved, true);
});

async function loadClientHarness(timerApi = { setTimeout, clearTimeout }) {
  const source = await readFile(join(PLUGIN, 'client.js'), 'utf8');
  const marker = "    return {\n      inject: ['slots', 'locale'],";
  assert.ok(source.includes(marker), 'client factory marker must exist');
  const instrumented = source.replace(marker,
    '    globalThis.__gitStatusInternals = { createController, triggerRect, popoverPosition, GitPopover };\n' + marker);
  let definition = null;
  let hookState = null;
  const h = (type, props, ...children) => ({
    type,
    props: { ...(props || {}), children },
  });
  const fakeReact = {
    Fragment: 'Fragment',
    createElement: h,
    useState(initial) { return hookState.useState(initial); },
    useRef(initial) { return hookState.useRef(initial); },
    useEffect(effect) { return hookState.useEffect(effect); },
    useLayoutEffect(effect) { return hookState.useLayoutEffect(effect); },
    useCallback(fn) { return hookState.useCallback(fn); },
    useSyncExternalStore(subscribe, getSnapshot) { return hookState.useSyncExternalStore(subscribe, getSnapshot); },
  };
  const windowObject = {
    __ModuleLoader__: { load(value) { definition = value; } },
    innerWidth: 2560,
    innerHeight: 1392,
    addEventListener() {},
    removeEventListener() {},
  };
  const documentObject = {
    hidden: false,
    documentElement: { lang: 'zh-CN' },
    createElement() { return { textContent: '', remove() {} }; },
    head: { appendChild() {} },
    addEventListener() {},
    removeEventListener() {},
  };
  const sandbox = {
    window: windowObject,
    document: documentObject,
    URLSearchParams,
    AbortController,
    setTimeout: timerApi.setTimeout,
    clearTimeout: timerApi.clearTimeout,
    console,
  };
  vm.runInNewContext(instrumented, sandbox, { filename: 'client.js' });
  assert.ok(definition);
  definition.factory((name) => {
    assert.equal(name, 'react');
    return fakeReact;
  });
  assert.ok(sandbox.__gitStatusInternals);

  // First-render hook harness. It intentionally skips effects, so rendering
  // GitPopover produces the exact DOM props the browser receives before any
  // asynchronous fetch or measurement can update React state.
  function renderFirst(Component, props) {
    const hooks = [];
    let cursor = 0;
    const take = () => cursor++;
    hookState = {
      useState(initial) {
        const index = take();
        if (!(index in hooks)) hooks[index] = typeof initial === 'function' ? initial() : initial;
        return [hooks[index], () => {}];
      },
      useRef(initial) {
        const index = take();
        if (!(index in hooks)) hooks[index] = { current: initial };
        return hooks[index];
      },
      useEffect() { take(); },
      useLayoutEffect() { take(); },
      useCallback(fn) { take(); return fn; },
      useSyncExternalStore(subscribe, getSnapshot) { take(); return getSnapshot(); },
    };
    try {
      return Component(props);
    } finally {
      hookState = null;
    }
  }
  return { ...sandbox.__gitStatusInternals, renderFirst };
}

test('hover re-entry cancels the pending close for the same trigger', async () => {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  const timerApi = {
    setTimeout(fn, delay = 0) {
      const id = nextId++;
      timers.set(id, { fn, due: now + delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
  };
  const advance = (ms) => {
    now += ms;
    while (true) {
      const due = [...timers.entries()].filter(([, timer]) => timer.due <= now).sort((a, b) => a[1].due - b[1].due)[0];
      if (!due) break;
      timers.delete(due[0]);
      due[1].fn();
    }
  };
  const { createController } = await loadClientHarness(timerApi);
  const controller = createController({});
  const trigger = { id: 'composer-badge' };
  const other = { id: 'sidebar-token' };

  try {
    controller.hoverOpen('session-1', trigger);
    assert.equal(controller.getActive()?.element, trigger);
    controller.scheduleHoverClose();
    advance(200);
    controller.hoverOpen('session-1', trigger); // leave, then re-enter within 240ms
    assert.equal(controller.getActive()?.element, trigger);
    advance(100); // the first leave's deadline passes
    assert.equal(controller.getActive()?.element, trigger, 'a stale close timer must not dismiss the popover');
    advance(500);
    assert.equal(controller.getActive()?.element, trigger);
    assert.equal(timers.size, 0);

    controller.scheduleHoverClose();
    advance(239);
    assert.equal(controller.getActive()?.element, trigger);
    advance(1);
    assert.equal(controller.getActive(), null);

    // Switching targets replaces the open state and still cancels old timers.
    controller.hoverOpen('session-1', trigger);
    controller.scheduleHoverClose();
    advance(100);
    controller.hoverOpen('session-1', other);
    advance(500);
    assert.equal(controller.getActive()?.element, other);

    // Clicking pins the card, so leaving does not auto-dismiss it.
    controller.toggle('session-1', other);
    controller.scheduleHoverClose();
    advance(500);
    assert.equal(controller.getActive()?.element, other);
    assert.equal(controller.getActive()?.pinned, true);
    controller.close();
    assert.equal(controller.getActive(), null);
  } finally {
    controller.dispose();
    assert.equal(timers.size, 0);
  }
});

test('GitPopover first render is anchored above the composer badge without covering it', async () => {
  const { triggerRect, popoverPosition, GitPopover, renderFirst } = await loadClientHarness();
  const box = { top: 1324, left: 893, right: 998, bottom: 1352, width: 105, height: 28 };
  const trigger = { isConnected: true, getBoundingClientRect: () => box };
  const viewport = { width: 2560, height: 1392 };
  const rect = triggerRect(trigger);
  assert.deepEqual({ ...rect }, { top: 1324, left: 893, right: 998, bottom: 1352, width: 105, height: 28 });
  assert.deepEqual(triggerRect({ getBoundingClientRect() { throw new Error('detached'); } }), null);
  assert.deepEqual(triggerRect(null), null);

  const anchored = popoverPosition(viewport, rect);
  assert.equal(anchored.left, 893);
  assert.equal(anchored.bottom, 76);
  assert.equal(Object.hasOwn(anchored, 'right'), false);
  assert.equal(Object.hasOwn(anchored, 'visibility'), false);
  assert.equal(viewport.height - anchored.bottom, box.top - 8, 'card bottom must leave the 8px gap above the trigger');
  assert.ok(viewport.height - anchored.bottom < box.top, 'card must not overlap the hovered trigger');
  assert.equal(anchored.maxHeight, 460);

  const noGeometry = popoverPosition(viewport, null);
  assert.equal(noGeometry.visibility, 'hidden');
  assert.equal(noGeometry.pointerEvents, 'none');
  assert.equal(popoverPosition({ width: 390, height: 844 }, rect).pointerEvents, undefined);
  assert.equal(popoverPosition({ width: 390, height: 844 }, rect).left, 8);
  assert.equal(popoverPosition(viewport, { ...rect, left: 2500 }).left, 2160);
  const low = popoverPosition(viewport, { top: 850, left: 120, right: 220, bottom: 878, width: 100, height: 28 });
  assert.equal(low.top, 886);
  assert.equal(low.bottom, undefined);

  const controller = { close() {}, keepAlive() {}, scheduleHoverClose() {} };
  const tree = renderFirst(GitPopover, {
    active: { sessionId: 'session-1', element: trigger, pinned: false },
    controller,
    lang: 'zh',
    t: key => key,
  });
  assert.equal(tree.type, 'div');
  assert.equal(tree.props['data-gs-popover'], 'true');
  assert.deepEqual(tree.props.style, anchored, 'first render must already use the measured trigger position');
  assert.equal(tree.props.style.visibility, undefined);
  assert.equal(tree.props.style.pointerEvents, undefined);

  const unmeasured = renderFirst(GitPopover, {
    active: {
      sessionId: 'session-1',
      element: { isConnected: true, getBoundingClientRect() { throw new Error('not measurable'); } },
      pinned: false,
    },
    controller,
    lang: 'zh',
    t: key => key,
  });
  assert.equal(unmeasured.props.style.visibility, 'hidden');
  assert.equal(unmeasured.props.style.pointerEvents, 'none');
});
