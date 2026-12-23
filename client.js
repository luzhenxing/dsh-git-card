window.__ModuleLoader__.load({
  id: 'dsh-git-card',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useLayoutEffect, useRef, useState, useCallback, useSyncExternalStore } = React;

    const ZH = {
      appTitle: 'Git 状态',
      loading: '正在读取 Git 状态…',
      refresh: '刷新',
      refreshing: '正在刷新…',
      close: '关闭',
      retry: '重试',
      clean: '工作区干净，没有未提交的更改',
      detached: '游离 HEAD',
      unborn: '尚无提交',
      staged: '已暂存',
      unstaged: '未暂存',
      untracked: '未跟踪',
      conflicts: '冲突',
      commits: '最近提交',
      stashes: 'Stash',
      noCommits: '还没有提交',
      more: '还有 {n} 项未显示',
      statusDirty: '{n} 项更改',
      statusClean: '干净',
      statusError: 'Git 状态不可用',
      dialogLabel: 'Git 状态详情',
      branchAria: '打开 Git 状态详情：{summary}',
      rowAria: '查看 Git 状态：{summary}',
      statsLabel: '更改统计',
      opMerge: '合并中',
      opRebase: '变基中',
      opAm: '应用补丁中',
      opCherryPick: '拣选中',
      opRevert: '回滚中',
      opBisect: '二分查找中',
      linkedWorktree: '链接工作树',
      ahead: '领先 {n}',
      behind: '落后 {n}',
      synced: '已同步',
      upstreamGone: '上游分支已丢失',
      updated: '更新于 {time}',
      staleNote: '刷新失败，显示的是上次结果',
      errSession: '无法获取当前会话的工作目录。',
      errGitMissing: '未找到 Git，请确认已安装并加入 PATH。',
      errTimeout: 'Git 响应超时，请稍后重试。',
      errTooLarge: 'Git 输出过大，无法显示。',
      errInternal: '读取 Git 状态时发生内部错误。',
      errNetwork: '无法连接 DSH，读取不到 Git 状态。',
      errGit: 'Git 返回错误：{message}',
      errGeneric: '读取 Git 状态失败。',
      notRepo: '当前目录不是 Git 仓库。',
      hintPin: '点击徽章固定卡片，Esc 关闭',
      hintHover: '移至卡片可查看详情',
    };

    const EN = {
      appTitle: 'Git status',
      loading: 'Reading Git status…',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      close: 'Close',
      retry: 'Retry',
      clean: 'Working tree clean — nothing uncommitted',
      detached: 'Detached HEAD',
      unborn: 'No commits yet',
      staged: 'Staged',
      unstaged: 'Unstaged',
      untracked: 'Untracked',
      conflicts: 'Conflicts',
      commits: 'Recent commits',
      stashes: 'Stashes',
      noCommits: 'No commits yet',
      more: '{n} more not shown',
      statusDirty: '{n} changed',
      statusClean: 'Clean',
      statusError: 'Git status unavailable',
      dialogLabel: 'Git status details',
      branchAria: 'Open Git status details: {summary}',
      rowAria: 'View Git status: {summary}',
      statsLabel: 'Change counts',
      opMerge: 'Merging',
      opRebase: 'Rebasing',
      opAm: 'Applying patch',
      opCherryPick: 'Cherry-picking',
      opRevert: 'Reverting',
      opBisect: 'Bisecting',
      linkedWorktree: 'Linked worktree',
      ahead: '{n} ahead',
      behind: '{n} behind',
      synced: 'Up to date',
      upstreamGone: 'Upstream is gone',
      updated: 'Updated {time}',
      staleNote: 'Refresh failed — showing the previous result',
      errSession: 'Cannot determine this session’s working directory.',
      errGitMissing: 'Git was not found. Make sure it is installed and on PATH.',
      errTimeout: 'Git timed out. Please try again.',
      errTooLarge: 'Git produced too much output to display.',
      errInternal: 'An internal error occurred while reading Git status.',
      errNetwork: 'Cannot reach DSH to read Git status.',
      errGit: 'Git returned an error: {message}',
      errGeneric: 'Could not read Git status.',
      notRepo: 'This working directory is not a Git repository.',
      hintPin: 'Click the badge to pin; Esc closes',
      hintHover: 'Hover into the card for details',
    };

    function translate(lang, key, vars) {
      const dictionary = lang === 'en' ? EN : ZH;
      let text = dictionary[key] ?? ZH[key] ?? key;
      if (vars) text = text.replace(/\{(\w+)\}/g, (match, name) => (vars[name] !== undefined ? String(vars[name]) : match));
      return text;
    }

    function extractLocale(value, depth = 0) {
      if (depth > 2 || value == null) return '';
      if (typeof value === 'string') return value;
      if (typeof value === 'object') {
        for (const key of ['locale', 'language', 'lang', 'current', 'active', 'value', 'id', 'code', 'resolved']) {
          const found = extractLocale(value[key], depth + 1);
          if (found) return found;
        }
      }
      return '';
    }

    function createController(ctx) {
      const listeners = new Set();
      let active = null;
      let hoverTimer = null;

      function publish(next) {
        active = next;
        for (const listener of [...listeners]) {
          try { listener(); } catch {}
        }
      }
      function clearHoverTimer() {
        if (hoverTimer) {
          clearTimeout(hoverTimer);
          hoverTimer = null;
        }
      }
      function close() {
        clearHoverTimer();
        if (active) publish(null);
      }
      function keepAlive() {
        clearHoverTimer();
      }
      function scheduleHoverClose() {
        clearHoverTimer();
        hoverTimer = setTimeout(() => {
          hoverTimer = null;
          if (active && !active.pinned) publish(null);
        }, 240);
      }
      function hoverOpen(sessionId, element) {
        if (!sessionId || !element) return;
        // Entering a trigger (including moving back from the card's first
        // layout) cancels any pending close. Do this before the same-target
        // early return so a quick leave/re-enter cannot inherit a stale timer.
        clearHoverTimer();
        if (active && active.pinned) return;
        if (active && active.sessionId === sessionId && active.element === element) return;
        publish({ sessionId, element, pinned: false });
      }
      function toggle(sessionId, element) {
        if (!sessionId || !element) return;
        if (active && active.sessionId === sessionId && active.element === element && active.pinned) {
          close();
          return;
        }
        clearHoverTimer();
        publish({ sessionId, element, pinned: true });
      }
      function subscribeActive(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }
      function getActive() {
        return active;
      }
      function getLang() {
        let raw = null;
        try { raw = ctx.locale.getSnapshot(); } catch {}
        let code = extractLocale(raw);
        if (!code) {
          try { code = document.documentElement.lang || navigator.language || 'zh'; } catch {}
        }
        return String(code || 'zh').toLowerCase().startsWith('zh') ? 'zh' : 'en';
      }
      function subscribeLocale(listener) {
        try {
          const unsubscribe = ctx.locale.subscribe(listener);
          return typeof unsubscribe === 'function' ? unsubscribe : () => {};
        } catch {
          return () => {};
        }
      }
      function dispose() {
        clearHoverTimer();
        active = null;
        listeners.clear();
      }

      return {
        close, keepAlive, scheduleHoverClose, hoverOpen, toggle,
        subscribeActive, getActive, getLang, subscribeLocale, dispose,
      };
    }

    // Client-side response cache shared by the composer badge, sidebar rows and
    // popover. It keeps each mounted surface lightweight while the host service
    // deduplicates real Git calls per working directory.
    const statusCache = new Map();
    const STATUS_CACHE_LIMIT = 240;

    function rememberStatus(key, entry) {
      if (!statusCache.has(key) && statusCache.size >= STATUS_CACHE_LIMIT) {
        const first = statusCache.keys().next().value;
        if (first !== undefined) statusCache.delete(first);
      }
      statusCache.set(key, entry);
    }

    function snapshotFor(key) {
      const cached = statusCache.get(key);
      if (!cached) return { key, data: null, error: null, loading: true, refreshing: false, updatedAt: 0 };
      return { key, data: cached.data ?? null, error: cached.error ?? null, loading: false, refreshing: false, updatedAt: cached.at || 0 };
    }

    function statusUrl(sessionId, detail, force) {
      const params = new URLSearchParams({ session: sessionId });
      if (detail) params.set('detail', '1');
      if (force) params.set('refresh', '1');
      return '/git-status/api?' + params.toString();
    }

    function useGitStatus(sessionId, detail, intervalMs) {
      const key = `${detail ? 'detail' : 'base'}:${sessionId || ''}`;
      const [version, setVersion] = useState(0);
      const [state, setState] = useState(() => snapshotFor(key));
      const refresh = useCallback(() => setVersion(value => value + 1), []);

      useEffect(() => {
        if (!sessionId) return undefined;
        let disposed = false;
        let controller = null;
        let pollTimer = null;
        const ttl = detail ? 2000 : 1500;

        const load = async (force) => {
          const cached = statusCache.get(key);
          if (!force && cached && Date.now() - cached.at < ttl) {
            if (!disposed) setState(snapshotFor(key));
            return;
          }
          if (controller) controller.abort();
          controller = new AbortController();
          setState(previous => previous.key === key
            ? { ...previous, loading: !previous.data && !previous.error, refreshing: true }
            : { ...snapshotFor(key), refreshing: true });
          try {
            const response = await fetch(statusUrl(sessionId, detail, force), {
              signal: controller.signal,
              credentials: 'same-origin',
              cache: 'no-store',
              headers: { Accept: 'application/json' },
            });
            let payload = null;
            try { payload = await response.json(); } catch {}
            if (!response.ok) {
              const failure = new Error(payload?.error?.message || `HTTP ${response.status}`);
              failure.code = payload?.error?.code || `http-${response.status}`;
              throw failure;
            }
            if (!payload || typeof payload !== 'object') {
              const failure = new Error('Invalid JSON response');
              failure.code = 'invalid-response';
              throw failure;
            }
            if (disposed) return;
            if (payload.ok === false) {
              const failure = payload.error || { code: 'internal-error', message: '' };
              const at = Date.now();
              rememberStatus(key, { data: null, error: failure, at });
              setState({ ...snapshotFor(key), updatedAt: at });
              return;
            }
            const at = Date.now();
            rememberStatus(key, { data: payload, error: null, at });
            setState({ key, data: payload, error: null, loading: false, refreshing: false, updatedAt: at });
          } catch (failure) {
            if (failure?.name === 'AbortError' || disposed) return;
            const error = { code: failure?.code || 'network', message: failure?.message || '' };
            setState(previous => previous.key === key
              ? { ...previous, error, loading: false, refreshing: false }
              : { ...snapshotFor(key), error, loading: false, refreshing: false });
          }
        };

        const initialForce = version > 0;
        load(initialForce);
        pollTimer = setInterval(() => {
          if (typeof document === 'undefined' || !document.hidden) load(false);
        }, intervalMs);
        const onFocus = () => { if (typeof document === 'undefined' || !document.hidden) load(false); };
        const onVisibility = () => { if (!document.hidden) load(false); };
        window.addEventListener('focus', onFocus);
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
          disposed = true;
          if (controller) controller.abort();
          clearInterval(pollTimer);
          window.removeEventListener('focus', onFocus);
          document.removeEventListener('visibilitychange', onVisibility);
        };
      }, [key, sessionId, detail, intervalMs, version]);

      return { ...(state.key === key ? state : snapshotFor(key)), refresh };
    }

    function useLang(controller) {
      return useSyncExternalStore(controller.subscribeLocale, controller.getLang, () => 'zh');
    }

    function useTriggerLifecycle(controller, ref, sessionId) {
      useEffect(() => {
        const element = ref.current;
        return () => {
          const current = controller.getActive();
          if (current && (current.element === element || current.element === ref.current)) controller.close();
        };
      }, []);
      useEffect(() => {
        const current = controller.getActive();
        if (current && current.sessionId !== sessionId && current.element === ref.current) controller.close();
      }, [sessionId]);
    }

    function shortOid(branch) {
      return branch?.oid ? branch.oid.slice(0, 7) : '';
    }
    function compactBranch(branch) {
      if (!branch) return 'HEAD';
      if (branch.detached) return '@' + (shortOid(branch) || 'HEAD');
      return branch.name || 'HEAD';
    }
    function fullBranch(branch, t) {
      if (!branch) return 'HEAD';
      if (branch.detached) return t('detached') + (branch.oid ? ' @ ' + shortOid(branch) : '');
      return branch.name || 'HEAD';
    }
    function operationLabel(operation, t) {
      switch (operation) {
        case 'merge': return t('opMerge');
        case 'rebase': return t('opRebase');
        case 'am': return t('opAm');
        case 'cherry-pick': return t('opCherryPick');
        case 'revert': return t('opRevert');
        case 'bisect': return t('opBisect');
        default: return operation || '';
      }
    }
    function statusSummary(data, t) {
      if (!data || !data.repo) return '';
      return data.clean ? t('statusClean') : t('statusDirty', { n: data.counts.total });
    }
    function summaryTitle(data, t) {
      if (!data?.repo) return t('appTitle');
      const parts = [data.repoName, fullBranch(data.branch, t), statusSummary(data, t)];
      if (data.operation) parts.push(operationLabel(data.operation, t));
      return parts.join(' · ');
    }
    function toneOf(data) {
      if (!data || !data.repo) return 'error';
      if (data.counts.conflict > 0 || data.counts.unstaged > 0 || data.counts.staged > 0) {
        if (data.counts.conflict > 0) return 'error';
        if (data.operation) return 'op';
        return 'dirty';
      }
      if (data.operation) return 'op';
      if (data.counts.total > 0) return 'dirty';
      return 'clean';
    }
    function errorText(error, t) {
      if (!error) return t('errGeneric');
      switch (error.code) {
        case 'session-unavailable': return t('errSession');
        case 'git-unavailable': return t('errGitMissing');
        case 'timeout': return t('errTimeout');
        case 'output-too-large': return t('errTooLarge');
        case 'internal-error': return t('errInternal');
        case 'network':
        case 'invalid-response':
        case 'http-403':
        case 'http-404':
        case 'http-500':
        case 'http-503': return t('errNetwork');
        case 'git-failed': return t('errGit', { message: error.message || t('errGeneric') });
        default: return error.message ? t('errGit', { message: error.message }) : t('errGeneric');
      }
    }
    function formatClock(timestamp) {
      if (!timestamp) return '—';
      try {
        return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
      } catch {
        return '—';
      }
    }

    function BranchIcon({ size = 14 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      },
        h('circle', { cx: 6, cy: 5, r: 2.3 }),
        h('circle', { cx: 6, cy: 19, r: 2.3 }),
        h('circle', { cx: 18, cy: 7.5, r: 2.3 }),
        h('path', { d: 'M6 7.3v9.4' }),
        h('path', { d: 'M18 9.8c0 4.9-8.2 1.6-11.7 6.4' }),
      );
    }
    function RefreshIcon({ size = 14 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      },
        h('path', { d: 'M20 11a8 8 0 0 0-14.3-4.6L4 8' }),
        h('path', { d: 'M4 4v4h4' }),
        h('path', { d: 'M4 13a8 8 0 0 0 14.3 4.6L20 16' }),
        h('path', { d: 'M20 20v-4h-4' }),
      );
    }
    function CloseIcon({ size = 14 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 2, strokeLinecap: 'round', 'aria-hidden': true,
      },
        h('path', { d: 'M6 6l12 12M18 6 6 18' }),
      );
    }
    function CheckIcon({ size = 14 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 2.1, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      },
        h('path', { d: 'm5 12.5 4.5 4.5L19 7.5' }),
      );
    }
    function WarnIcon({ size = 14 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      },
        h('path', { d: 'M12 4.5 21 19H3L12 4.5Z' }),
        h('path', { d: 'M12 10v4.5M12 17.2v.1' }),
      );
    }

    function TriggerEffects({ data, t }) {
      const branch = data.branch;
      const tone = toneOf(data);
      const arrows = [];
      if (branch?.upstream && !branch.upstreamGone) {
        if (Number.isFinite(branch.ahead) && branch.ahead > 0) {
          arrows.push(h('span', { className: 'gs-arrow gs-arrow-ahead', key: 'ahead', title: t('ahead', { n: branch.ahead }) }, '↑' + branch.ahead));
        }
        if (Number.isFinite(branch.behind) && branch.behind > 0) {
          arrows.push(h('span', { className: 'gs-arrow gs-arrow-behind', key: 'behind', title: t('behind', { n: branch.behind }) }, '↓' + branch.behind));
        }
      }
      return h(React.Fragment, null,
        h('span', { className: 'gs-chip-branch' }, compactBranch(branch)),
        arrows,
        data.operation && h('span', { className: 'gs-chip-op' }, operationLabel(data.operation, t)),
        h('span', { className: 'gs-chip-state' },
          h('span', { className: 'gs-dot gs-tone-' + tone, 'aria-hidden': true }),
          data.counts.total > 0 && h('span', { className: 'gs-chip-count' }, String(data.counts.total)),
        ),
      );
    }

    function ComposerChip(props) {
      const sessionId = props.sessionId;
      const controller = props.__controller;
      const t = props.__t;
      const lang = props.__lang;
      const ref = useRef(null);
      const state = useGitStatus(sessionId, false, 12000);
      useTriggerLifecycle(controller, ref, sessionId);
      const active = useSyncExternalStore(controller.subscribeActive, controller.getActive, () => null);
      const data = state.data;
      const error = state.error;
      const isOpen = !!(active && active.sessionId === sessionId && active.element === ref.current);

      if (data && data.repo) {
        const summary = summaryTitle(data, t);
        return h('button', {
          type: 'button',
          ref,
          className: 'gs-chip',
          'aria-label': t('branchAria', { summary }),
          'aria-haspopup': 'dialog',
          'aria-expanded': isOpen,
          'data-gs-chip': 'true',
          title: summary,
          onClick: () => controller.toggle(sessionId, ref.current),
          onMouseEnter: () => controller.hoverOpen(sessionId, ref.current),
          onMouseLeave: controller.scheduleHoverClose,
          onFocus: () => controller.hoverOpen(sessionId, ref.current),
          onBlur: controller.scheduleHoverClose,
        },
          h(BranchIcon, { size: 13 }),
          h(TriggerEffects, { data, t }),
        );
      }

      if (!data && error && error.code !== 'session-unavailable') {
        const message = errorText(error, t);
        return h('button', {
          type: 'button',
          ref,
          className: 'gs-chip gs-chip-warning',
          'aria-label': t('statusError') + ': ' + message,
          'aria-haspopup': 'dialog',
          'aria-expanded': isOpen,
          title: message,
          onClick: () => controller.toggle(sessionId, ref.current),
          onMouseEnter: () => controller.hoverOpen(sessionId, ref.current),
          onMouseLeave: controller.scheduleHoverClose,
          onFocus: () => controller.hoverOpen(sessionId, ref.current),
          onBlur: controller.scheduleHoverClose,
        },
          h(WarnIcon, { size: 13 }),
          h('span', null, t('statusError')),
        );
      }
      return null;
    }

    function SidebarToken(props) {
      const sessionId = props.sessionId;
      const controller = props.__controller;
      const t = props.__t;
      const ref = useRef(null);
      const state = useGitStatus(sessionId, false, 45000);
      useTriggerLifecycle(controller, ref, sessionId);
      const active = useSyncExternalStore(controller.subscribeActive, controller.getActive, () => null);
      const data = state.data;
      if (!data || !data.repo) return null;
      const summary = summaryTitle(data, t);
      const isOpen = !!(active && active.sessionId === sessionId && active.element === ref.current);
      const tone = toneOf(data);
      return h('button', {
        type: 'button',
        ref,
        className: 'gs-row-token',
        'aria-label': t('rowAria', { summary }),
        'aria-haspopup': 'dialog',
        'aria-expanded': isOpen,
        title: summary,
        onClick: (event) => {
          event.stopPropagation();
          controller.toggle(sessionId, ref.current);
        },
        onMouseEnter: () => controller.hoverOpen(sessionId, ref.current),
        onMouseLeave: controller.scheduleHoverClose,
        onFocus: () => controller.hoverOpen(sessionId, ref.current),
        onBlur: controller.scheduleHoverClose,
        onDoubleClick: (event) => event.stopPropagation(),
      },
        h(BranchIcon, { size: 13 }),
        h('span', { className: 'gs-dot gs-tone-' + tone, 'aria-hidden': true }),
      );
    }

    function SidebarHover(props) {
      const sessionId = props.sessionId;
      const t = props.__t;
      const state = useGitStatus(sessionId, false, 45000);
      const data = state.data;
      if (!data || !data.repo) return null;
      const summary = summaryTitle(data, t);
      const tone = toneOf(data);
      return h('div', { className: 'gs-row-hover', title: summary },
        h(BranchIcon, { size: 11 }),
        h('span', { className: 'gs-row-hover-branch' }, compactBranch(data.branch)),
        h('span', { className: 'gs-dot gs-tone-' + tone, 'aria-hidden': true }),
        h('span', { className: 'gs-row-hover-text', title: summary }, statusSummary(data, t)),
      );
    }

    function FileSection({ title, tone, items, total, truncated, t }) {
      if (!items || items.length === 0) return null;
      const hidden = truncated && total > items.length ? total - items.length : 0;
      return h('section', { className: 'gs-section' },
        h('h4', { className: 'gs-section-title' },
          h('span', { className: 'gs-dot gs-tone-' + tone, 'aria-hidden': true }),
          title,
          h('span', { className: 'gs-count-pill' }, String(total)),
        ),
        h('ul', { className: 'gs-files' }, items.map((item, index) =>
          h('li', { key: index, title: item }, item))),
        hidden > 0 && h('div', { className: 'gs-more' }, t('more', { n: hidden })),
      );
    }

    function DetailView({ data, state, t, lang, refresh, controller }) {
      const branch = data.branch || {};
      const counts = data.counts || {};
      const files = data.files || {};
      const truncated = files.truncated || {};
      const status = statusSummary(data, t);
      const syncBits = [];
      if (branch.upstreamGone) syncBits.push(h('span', { key: 'gone', className: 'gs-sync-item gs-tone-warn' }, h(WarnIcon, { size: 12 }), t('upstreamGone')));
      else if (branch.upstream) {
        if (Number.isFinite(branch.ahead) && branch.ahead > 0) syncBits.push(h('span', { key: 'ahead', className: 'gs-sync-item gs-tone-success' }, '↑ ' + t('ahead', { n: branch.ahead })));
        if (Number.isFinite(branch.behind) && branch.behind > 0) syncBits.push(h('span', { key: 'behind', className: 'gs-sync-item gs-tone-warn' }, '↓ ' + t('behind', { n: branch.behind })));
        if ((branch.ahead === 0 && branch.behind === 0) || (syncBits.length === 0 && !Number.isFinite(branch.ahead) && !Number.isFinite(branch.behind))) {
          if (!branch.upstreamGone && branch.ahead === 0 && branch.behind === 0) {
            syncBits.push(h('span', { key: 'synced', className: 'gs-sync-item gs-tone-success' }, h(CheckIcon, { size: 12 }), t('synced')));
          }
        }
      }
      const statCells = [
        ['staged', 'success'],
        ['unstaged', 'warn'],
        ['untracked', 'neutral'],
        ['conflicts', 'error'],
      ];
      const commits = Array.isArray(data.commits) ? data.commits : [];
      const stashes = Array.isArray(data.stashes) ? data.stashes : [];

      return h(React.Fragment, null,
        h('header', { className: 'gs-head' },
          h('div', { className: 'gs-head-main' },
            h('div', { className: 'gs-head-icon' }, h(BranchIcon, { size: 16 })),
            h('div', { className: 'gs-head-text' },
              h('div', { className: 'gs-title-row' },
                h('span', { className: 'gs-branch', title: fullBranch(branch, t) }, fullBranch(branch, t)),
                branch.unborn && h('span', { className: 'gs-pill' }, t('unborn')),
                data.operation && h('span', { className: 'gs-pill gs-pill-op' }, operationLabel(data.operation, t)),
                data.linkedWorktree && h('span', { className: 'gs-pill' }, t('linkedWorktree')),
              ),
              h('div', { className: 'gs-repo-line', title: data.root },
                h('span', { className: 'gs-repo-name' }, data.repoName),
                h('span', { className: 'gs-sep' }, '·'),
                h('span', { className: 'gs-status-text' }, status),
              ),
            ),
          ),
          h('div', { className: 'gs-head-actions' },
            h('button', {
              type: 'button', className: 'gs-icon-btn', onClick: refresh, disabled: state.refreshing,
              'aria-label': t('refresh'), title: t('refresh'),
            }, h(RefreshIcon, { size: 14 })),
            h('button', {
              type: 'button', className: 'gs-icon-btn', onClick: controller.close,
              'aria-label': t('close'), title: t('close'),
            }, h(CloseIcon, { size: 14 })),
          ),
        ),
        h('div', { className: 'gs-body' },
          state.error && h('div', { className: 'gs-banner-warning', role: 'status' },
            h(WarnIcon, { size: 13 }), h('span', null, t('staleNote'))),
          branch.upstream && h('div', { className: 'gs-upstream' },
            h('span', { className: 'gs-upstream-name', title: branch.upstream },
              h(BranchIcon, { size: 12 }), h('span', null, branch.upstream)),
            h('span', { className: 'gs-upstream-sync' }, syncBits),
          ),
          data.clean
            ? h('div', { className: 'gs-clean' },
                h('span', { className: 'gs-clean-icon' }, h(CheckIcon, { size: 15 })),
                h('span', null, t('clean')),
              )
            : h('div', { className: 'gs-stats', role: 'group', 'aria-label': t('statsLabel') },
                statCells.map(([key, tone]) => h('div', { className: 'gs-stat', key },
                  h('span', { className: 'gs-stat-label' },
                    h('span', { className: 'gs-dot gs-tone-' + tone, 'aria-hidden': true }),
                    h('span', { className: 'gs-stat-text' }, t(key)),
                  ),
                  h('strong', { className: 'gs-stat-value' }, String(counts[key] ?? 0)),
                )),
              ),
          counts.conflict > 0 && h(FileSection, { title: t('conflicts'), tone: 'error', items: files.conflicts, total: counts.conflict, truncated: truncated.conflicts, t }),
          counts.staged > 0 && h(FileSection, { title: t('staged'), tone: 'success', items: files.staged, total: counts.staged, truncated: truncated.staged, t }),
          counts.unstaged > 0 && h(FileSection, { title: t('unstaged'), tone: 'warn', items: files.unstaged, total: counts.unstaged, truncated: truncated.unstaged, t }),
          counts.untracked > 0 && h(FileSection, { title: t('untracked'), tone: 'neutral', items: files.untracked, total: counts.untracked, truncated: truncated.untracked, t }),
          h('section', { className: 'gs-section' },
            h('h4', { className: 'gs-section-title' }, t('commits'), commits.length > 0 && h('span', { className: 'gs-count-pill' }, String(commits.length))),
            commits.length === 0
              ? h('div', { className: 'gs-empty-line' }, t('noCommits'))
              : h('ul', { className: 'gs-commits' }, commits.map((commit) => h('li', { className: 'gs-commit', key: commit.hash },
                  h('div', { className: 'gs-commit-subject', title: commit.subject }, commit.subject),
                  h('div', { className: 'gs-commit-meta' },
                    h('code', { className: 'gs-hash' }, commit.hash),
                    h('span', { className: 'gs-commit-date' }, commit.date),
                  ),
                ))),
          ),
          stashes.length > 0 && h('section', { className: 'gs-section' },
            h('h4', { className: 'gs-section-title' }, t('stashes'), h('span', { className: 'gs-count-pill' }, String(stashes.length))),
            h('ul', { className: 'gs-stashes' }, stashes.map((stash, index) => h('li', { className: 'gs-stash', key: stash.ref + ':' + index, title: stash.summary },
              h('code', { className: 'gs-stash-ref' }, stash.ref),
              h('span', { className: 'gs-stash-summary' }, stash.summary),
            ))),
          ),
        ),
        h('footer', { className: 'gs-foot' },
          h('span', null, t('updated', { time: formatClock(state.updatedAt) })),
          state.refreshing && h('span', { className: 'gs-foot-refreshing' }, t('refreshing')),
        ),
      );
    }

    function triggerRect(element) {
      try {
        if (!element || typeof element.getBoundingClientRect !== 'function') return null;
        const box = element.getBoundingClientRect();
        if (!box || ![box.top, box.left, box.right, box.bottom].every(Number.isFinite)) return null;
        return { top: box.top, left: box.left, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
      } catch {
        return null;
      }
    }

    function popoverPosition(viewport, rect) {
      const compact = viewport.width <= 520 || viewport.height < 380;
      if (!rect) {
        // Keep the unmeasured card out of hit-testing. In particular, do not
        // show a full-width bottom sheet over the composer trigger for a frame.
        return {
          left: 8, right: 8, bottom: 8, top: 'auto', width: 'auto',
          maxHeight: viewport.height < 380 ? 'calc(100vh - 16px)' : 'min(72vh, 560px)',
          visibility: 'hidden', pointerEvents: 'none',
        };
      }
      if (compact) {
        return {
          left: 8, right: 8, bottom: 8, top: 'auto', width: 'auto',
          maxHeight: viewport.height < 380 ? 'calc(100vh - 16px)' : 'min(72vh, 560px)',
        };
      }
      const gap = 8;
      const width = 392;
      const margin = 8;
      const left = Math.min(Math.max(rect.left, margin), Math.max(margin, viewport.width - width - margin));
      const below = viewport.height - rect.bottom - gap - margin;
      const above = rect.top - gap - margin;
      const placeBelow = below >= 260 || below >= above;
      const available = Math.max(140, Math.min(460, placeBelow ? below : above));
      const style = { left, maxHeight: available };
      if (placeBelow) style.top = rect.bottom + gap;
      else style.bottom = Math.max(margin, viewport.height - rect.top + gap);
      return style;
    }

    function GitPopover({ active, controller, lang, t }) {
      const state = useGitStatus(active.sessionId, true, 6000);
      const data = state.data;
      const cardRef = useRef(null);
      const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
      const [rect, setRect] = useState(() => triggerRect(active.element));

      useLayoutEffect(() => {
        const element = active.element;
        const measure = () => {
          if (!element || !element.isConnected) {
            controller.close();
            return;
          }
          const box = triggerRect(element);
          if (box) setRect(box);
          setViewport({ width: window.innerWidth, height: window.innerHeight });
        };
        measure();
        const onViewport = () => measure();
        const onScroll = (event) => {
          if (cardRef.current && event.target instanceof Node && cardRef.current.contains(event.target)) return;
          measure();
        };
        window.addEventListener('resize', onViewport);
        window.addEventListener('scroll', onScroll, true);
        return () => {
          window.removeEventListener('resize', onViewport);
          window.removeEventListener('scroll', onScroll, true);
        };
      }, [active.element, active.sessionId]);

      useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape') controller.close(); };
        const onPointer = (event) => {
          const target = event.target;
          if (cardRef.current && target instanceof Node && cardRef.current.contains(target)) return;
          if (active.element && target instanceof Node && active.element.contains(target)) return;
          controller.close();
        };
        window.addEventListener('keydown', onKey);
        document.addEventListener('pointerdown', onPointer, true);
        return () => {
          window.removeEventListener('keydown', onKey);
          document.removeEventListener('pointerdown', onPointer, true);
        };
      }, [active.element, active.sessionId]);

      const style = popoverPosition(viewport, rect);

      let content;
      if (!data && !state.error) {
        content = h('div', { className: 'gs-state', role: 'status' },
          h('span', { className: 'gs-spin' }, h(RefreshIcon, { size: 16 })),
          h('span', null, t('loading')),
        );
      } else if (!data && state.error) {
        content = h('div', { className: 'gs-state gs-state-error', role: 'alert' },
          h('span', { className: 'gs-error-icon' }, h(WarnIcon, { size: 16 })),
          h('span', null, errorText(state.error, t)),
          h('button', { type: 'button', className: 'gs-retry-btn', onClick: state.refresh, disabled: state.refreshing }, state.refreshing ? t('refreshing') : t('retry')),
        );
      } else if (data && data.repo === false) {
        content = h('div', { className: 'gs-state', role: 'status' },
          h('span', { className: 'gs-error-icon' }, h(WarnIcon, { size: 16 })),
          h('span', null, t('notRepo')),
          h('button', { type: 'button', className: 'gs-retry-btn', onClick: state.refresh, disabled: state.refreshing }, state.refreshing ? t('refreshing') : t('retry')),
        );
      } else if (!data.repo) {
        content = null;
      } else if (data.repo) {
        content = h(DetailView, { data, state, t, lang, refresh: state.refresh, controller });
      } else {
        content = null;
      }

      return h('div', {
        ref: cardRef,
        className: 'gs-card',
        style,
        role: 'dialog',
        'aria-modal': 'false',
        'aria-label': data?.repo ? t('dialogLabel') + ': ' + data.repoName : t('dialogLabel'),
        'data-gs-popover': 'true',
        onMouseEnter: controller.keepAlive,
        onMouseLeave: controller.scheduleHoverClose,
      },
        data && data.repo
          ? content
          : h(React.Fragment, null,
              h('header', { className: 'gs-head' },
                h('div', { className: 'gs-head-main' },
                  h('div', { className: 'gs-head-icon' }, h(BranchIcon, { size: 16 })),
                  h('div', { className: 'gs-head-text' },
                    h('div', { className: 'gs-title-row' }, h('span', { className: 'gs-branch' }, t('appTitle'))),
                  ),
                ),
                h('div', { className: 'gs-head-actions' },
                  data?.repo !== false && h('button', { type: 'button', className: 'gs-icon-btn', onClick: state.refresh, disabled: state.refreshing, 'aria-label': t('refresh'), title: t('refresh') }, h(RefreshIcon, { size: 14 })),
                  h('button', { type: 'button', className: 'gs-icon-btn', onClick: controller.close, 'aria-label': t('close'), title: t('close') }, h(CloseIcon, { size: 14 })),
                ),
              ),
              h('div', { className: 'gs-body' }, content),
            ),
      );
    }

    function Overlay({ controller, lang, t }) {
      const active = useSyncExternalStore(controller.subscribeActive, controller.getActive, () => null);
      if (!active) return null;
      return h('div', { className: 'gs-overlay-root' },
        h(GitPopover, { key: active.sessionId + ':' + active.element, active, controller, lang, t }),
      );
    }

    const css = `
.gs-overlay-root{position:fixed;inset:0;z-index:1150;pointer-events:none;font-family:inherit;font-size:12px;line-height:1.45;color:var(--dsw-alias-label-primary);text-align:left}
.gs-card{position:absolute;box-sizing:border-box;width:392px;display:flex;flex-direction:column;pointer-events:auto;overflow:hidden;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 16px 40px color-mix(in srgb,var(--dsw-alias-label-primary) 14%,transparent),0 2px 8px color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);animation:gs-card-in .12s ease-out}
@keyframes gs-card-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:translateY(0)}}
.gs-card *,.gs-chip *,.gs-row-token *{box-sizing:border-box}
.gs-tone-clean{color:var(--dsw-alias-state-success-primary)}.gs-tone-dirty{color:var(--dsw-alias-state-warn-primary)}.gs-tone-error{color:var(--dsw-alias-state-error-primary)}.gs-tone-op{color:var(--dsw-alias-brand-primary)}.gs-tone-warn{color:var(--dsw-alias-state-warn-primary)}.gs-tone-neutral{color:var(--dsw-alias-label-secondary)}.gs-tone-success{color:var(--dsw-alias-state-success-primary)}
.gs-dot{display:inline-block;flex:none;width:6px;height:6px;border-radius:50%;background:currentColor}
.gs-chip{display:inline-flex;align-items:center;gap:6px;max-width:280px;height:28px;padding:0 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1;white-space:nowrap;cursor:pointer;transition:background .12s,border-color .12s,color .12s}
.gs-chip:hover,.gs-chip[aria-expanded="true"]{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2)}
.gs-chip:focus-visible,.gs-row-token:focus-visible,.gs-icon-btn:focus-visible,.gs-retry-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.gs-chip-warning{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 36%,var(--dsw-alias-border-l1))}
.gs-chip-branch{overflow:hidden;text-overflow:ellipsis;max-width:150px;color:var(--dsw-alias-label-primary);font-weight:560}
.gs-chip-op{font-size:10.5px;padding:2px 5px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-brand-primary);flex:none}
.gs-chip-state{display:inline-flex;align-items:center;gap:4px;font-variant-numeric:tabular-nums;flex:none}
.gs-chip-count{font-size:11px;color:var(--dsw-alias-label-secondary)}
.gs-arrow{font-size:11px;font-variant-numeric:tabular-nums;font-weight:550;flex:none}
.gs-arrow-ahead{color:var(--dsw-alias-state-success-primary)}.gs-arrow-behind{color:var(--dsw-alias-state-warn-primary)}
.gs-row-token{display:inline-flex;align-items:center;justify-content:center;gap:3px;height:22px;padding:0 5px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none;transition:background .12s,color .12s}
.gs-row-token:hover,.gs-row-token[aria-expanded="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.gs-row-token .gs-dot{width:5px;height:5px}
.gs-row-hover{display:flex;align-items:center;gap:5px;min-width:0;padding:1px 0;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.gs-row-hover svg{flex:none}.gs-row-hover .gs-dot{flex:none;width:5px;height:5px}
.gs-row-hover-branch{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:120px;color:var(--dsw-alias-label-primary);font-weight:550}
.gs-row-hover-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.gs-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:14px 14px 12px 16px;flex:none}
.gs-head-main{display:flex;align-items:flex-start;gap:10px;min-width:0;flex:1}
.gs-head-icon{display:flex;align-items:center;justify-content:center;flex:none;width:30px;height:30px;margin-top:1px;border-radius:9px;color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2)}
.gs-head-text{min-width:0;flex:1}
.gs-title-row{display:flex;align-items:center;gap:5px;min-width:0;flex-wrap:wrap}
.gs-branch{font-size:14px;font-weight:650;letter-spacing:-.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
.gs-pill{flex:none;padding:2px 6px;border-radius:5px;font-size:10px;line-height:1.35;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1)}
.gs-pill-op{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,var(--dsw-alias-border-l1))}
.gs-repo-line{display:flex;align-items:center;gap:5px;min-width:0;margin-top:3px;font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.gs-repo-name{overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}.gs-sep{flex:none;opacity:.6}.gs-status-text{flex:none}
.gs-head-actions{display:flex;align-items:center;gap:2px;flex:none}
.gs-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background .12s,color .12s}
.gs-icon-btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.gs-icon-btn:disabled{opacity:.5;cursor:default}
.gs-spin{display:inline-flex;animation:gs-rotate .9s linear infinite}
@keyframes gs-rotate{to{transform:rotate(360deg)}}
.gs-body{min-height:0;overflow-y:auto;padding:0 16px 14px;border-top:1px solid var(--dsw-alias-border-l1);scrollbar-width:thin}
.gs-banner-warning{display:flex;align-items:center;gap:6px;margin-top:10px;padding:7px 9px;border-radius:8px;font-size:11px;color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 10%,var(--dsw-alias-bg-layer-2))}
.gs-upstream{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;padding:7px 9px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);font-size:11px}
.gs-upstream-name{display:flex;align-items:center;gap:5px;min-width:0;color:var(--dsw-alias-label-secondary)}
.gs-upstream-name>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gs-upstream-name svg{flex:none}
.gs-upstream-sync{display:flex;align-items:center;gap:8px;flex:none;font-variant-numeric:tabular-nums}
.gs-sync-item{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:550}
.gs-clean{display:flex;align-items:center;gap:8px;margin-top:12px;padding:11px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2);font-size:12px}
.gs-clean-icon{display:inline-flex;align-items:center;justify-content:center;flex:none;width:22px;height:22px;border-radius:50%;color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent)}
.gs-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:12px}
.gs-stat{display:flex;flex-direction:column;gap:2px;min-width:0;padding:8px 9px 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2)}
.gs-stat-label{display:flex;align-items:center;gap:4px;min-width:0;font-size:10.5px;line-height:1.3;color:var(--dsw-alias-label-secondary)}
.gs-stat-label .gs-dot{width:5px;height:5px}
.gs-stat-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gs-stat-value{font-size:16px;line-height:1.25;font-weight:650;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}
.gs-section{margin-top:14px}
.gs-section-title{display:flex;align-items:center;gap:6px;margin:0;font-size:11px;line-height:1.4;font-weight:600;letter-spacing:.02em;color:var(--dsw-alias-label-secondary)}
.gs-section-title .gs-dot{width:5px;height:5px}
.gs-count-pill{margin-left:2px;padding:0 5px;border-radius:5px;font-size:10px;line-height:1.6;font-weight:550;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);font-variant-numeric:tabular-nums}
.gs-files,.gs-commits,.gs-stashes{margin:6px 0 0;padding:4px;list-style:none;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base)}
.gs-files li{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:4px 6px;border-radius:6px;font-family:ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-primary)}
.gs-files li:hover{background:var(--dsw-alias-bg-layer-2)}
.gs-more{padding:5px 6px 0;font-size:10.5px;color:var(--dsw-alias-label-secondary)}
.gs-commits,.gs-stashes{padding:3px 9px}
.gs-commit{padding:8px 0}
.gs-commit+.gs-commit{border-top:1px solid var(--dsw-alias-border-l1)}
.gs-commit-subject{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;line-height:1.45;color:var(--dsw-alias-label-primary)}
.gs-commit-meta{display:flex;align-items:center;gap:7px;margin-top:3px;font-size:10.5px;color:var(--dsw-alias-label-secondary)}
.gs-hash,.gs-stash-ref{font-family:ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;font-size:10.5px;line-height:1.5;padding:0 4px;border-radius:4px;color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2)}
.gs-commit-date{font-variant-numeric:tabular-nums}
.gs-stash{display:flex;align-items:center;gap:7px;padding:6px 0;min-width:0}
.gs-stash+.gs-stash{border-top:1px solid var(--dsw-alias-border-l1)}
.gs-stash-ref{flex:none}
.gs-stash-summary{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;color:var(--dsw-alias-label-primary)}
.gs-empty-line{padding:9px 10px;margin-top:6px;border:1px dashed var(--dsw-alias-border-l1);border-radius:9px;font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.gs-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:none;padding:8px 16px 10px;border-top:1px solid var(--dsw-alias-border-l1);font-size:10.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.gs-foot-refreshing{color:var(--dsw-alias-brand-primary)}
.gs-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;min-height:120px;padding:16px 8px;text-align:center;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.gs-state-error{color:var(--dsw-alias-label-secondary)}
.gs-error-icon{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent)}
.gs-retry-btn{padding:5px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:11.5px;cursor:pointer}
.gs-retry-btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.gs-retry-btn:disabled{opacity:.55;cursor:default}
@media(prefers-reduced-motion:reduce){.gs-card{animation:none}.gs-spin{animation:none}}
`;

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const controller = createController(ctx);
        const style = document.createElement('style');
        style.textContent = css;
        document.head.appendChild(style);
        const namespace = 'dshGitStatus';
        const disposers = [
          () => { controller.dispose(); style.remove(); },
        ];
        try { const disposeEn = ctx.locale.register(namespace, 'en', EN); if (typeof disposeEn === 'function') disposers.push(disposeEn); } catch {}
        try { const disposeZh = ctx.locale.register(namespace, 'zh', ZH); if (typeof disposeZh === 'function') disposers.push(disposeZh); } catch {}

        const bindSurface = (Component, extra = {}) => (props) => {
          const lang = useLang(controller);
          const t = (key, vars) => translate(lang, key, vars);
          return h(Component, { ...props, ...extra, __controller: controller, __lang: lang, __t: t });
        };
        const ComposerSurface = bindSurface(ComposerChip);
        const TokenSurface = bindSurface(SidebarToken);
        const HoverSurface = bindSurface(SidebarHover);
        const OverlaySurface = () => {
          const lang = useLang(controller);
          const t = (key, vars) => translate(lang, key, vars);
          return h(Overlay, { controller, lang, t });
        };

        disposers.push(ctx.slots.inject('conversation.input.left', () => ctx.slots.register(
          { name: 'conversation.input.left', id: 'dsh-git-card-composer', order: 20, label: 'Git 状态' },
          ComposerSurface,
        )));
        disposers.push(ctx.slots.inject('sidebar.session.row.trailing', () => ctx.slots.register(
          { name: 'sidebar.session.row.trailing', id: 'dsh-git-card-row-token', order: 20, label: 'Git 状态' },
          TokenSurface,
        )));
        disposers.push(ctx.slots.inject('sidebar.session.row.hover', () => ctx.slots.register(
          { name: 'sidebar.session.row.hover', id: 'dsh-git-card-row-hover', order: 20, label: 'Git 状态' },
          HoverSurface,
        )));
        disposers.push(ctx.slots.inject('shell.overlay', () => ctx.slots.register(
          { name: 'shell.overlay', id: 'dsh-git-card-overlay' },
          OverlaySurface,
        )));

        ctx.effect(() => () => {
          for (const dispose of disposers.reverse()) {
            try { if (typeof dispose === 'function') dispose(); } catch {}
          }
        }, 'dsh-git-card resources');
      },
    };
  },
});
