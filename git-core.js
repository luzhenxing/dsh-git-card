import { execFile } from 'node:child_process';
import { access, stat } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';

export const LIMITS = {
  timeoutMs: 8000,
  maxBuffer: 8 * 1024 * 1024,
  maxFilesPerBucket: 80,
  maxCommits: 8,
  maxStashes: 5,
};

export class GitError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'GitError';
    this.code = code;
    this.details = details;
  }
}

function gitEnv() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^GIT_(?:DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|CONFIG_PARAMETERS|CEILING_DIRECTORIES|DISCOVERY_ACROSS_FILESYSTEM|NAMESPACE)$/i.test(key)) delete env[key];
  }
  env.GIT_TERMINAL_PROMPT = '0';
  env.GIT_OPTIONAL_LOCKS = '0';
  env.LC_ALL = 'C';
  env.LANG = 'C';
  return env;
}

function firstLine(text) {
  return String(text || '').split(/\r?\n/).map(line => line.trim()).find(Boolean) || '';
}

function runGit(cwd, args, { timeoutMs = LIMITS.timeoutMs } = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    execFile('git', ['-C', cwd, '-c', 'core.quotepath=false', '-c', 'color.ui=false', ...args], {
      cwd,
      env: gitEnv(),
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: LIMITS.maxBuffer,
      timeout: timeoutMs,
      killSignal: 'SIGTERM',
    }, (error, stdout, stderr) => {
      if (!error) {
        resolvePromise({ stdout: String(stdout || ''), stderr: String(stderr || '') });
        return;
      }
      if (error.code === 'ENOENT') {
        rejectPromise(new GitError('git-unavailable', '未找到 git 可执行文件。'));
        return;
      }
      if (error.killed || error.signal) {
        rejectPromise(new GitError('timeout', `git ${args[0]} 执行超时。`));
        return;
      }
      if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
        rejectPromise(new GitError('output-too-large', `git ${args[0]} 输出过大。`));
        return;
      }
      const message = (firstLine(stderr) || firstLine(error.message) || `git ${args[0]} 执行失败。`).slice(0, 400);
      rejectPromise(new GitError('git-failed', message, { exitCode: error.code, stderr: String(stderr || '').slice(0, 4000) }));
    });
  });
}

function samePath(a, b) {
  const left = resolve(a);
  const right = resolve(b);
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

async function pathExists(target) {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

async function readOperation(gitDir) {
  if (await pathExists(join(gitDir, 'rebase-merge'))) return 'rebase';
  if (await pathExists(join(gitDir, 'rebase-apply'))) {
    if (await pathExists(join(gitDir, 'rebase-apply', 'applying'))) return 'am';
    return 'rebase';
  }
  if (await pathExists(join(gitDir, 'MERGE_HEAD'))) return 'merge';
  if (await pathExists(join(gitDir, 'CHERRY_PICK_HEAD'))) return 'cherry-pick';
  if (await pathExists(join(gitDir, 'REVERT_HEAD'))) return 'revert';
  if (await pathExists(join(gitDir, 'BISECT_LOG'))) return 'bisect';
  return null;
}

function displayEntry(entry) {
  return entry.kind === 'rename' ? `${entry.origPath} → ${entry.path}` : entry.path;
}

/**
 * Parse `git status --porcelain=v2 --branch --show-stash -z`.
 * NUL separators keep spaces, quotes and newlines in file names intact.
 */
export function parseStatusV2Z(output) {
  const tokens = String(output || '').split('\0');
  const branch = { name: null, detached: false, oid: null, upstream: null, ahead: null, behind: null, unborn: false, upstreamGone: false };
  let stashHint = 0;
  let sawAheadBehind = false;
  const entries = [];

  for (let index = 0; index < tokens.length; index += 1) {
    const record = tokens[index];
    if (!record) continue;
    if (record.startsWith('# branch.oid ')) {
      const value = record.slice('# branch.oid '.length);
      branch.oid = value === '(initial)' ? null : value;
      branch.unborn = value === '(initial)';
      continue;
    }
    if (record.startsWith('# branch.head ')) {
      const value = record.slice('# branch.head '.length);
      branch.detached = value === '(detached)';
      branch.name = branch.detached ? null : value;
      continue;
    }
    if (record.startsWith('# branch.upstream ')) {
      branch.upstream = record.slice('# branch.upstream '.length);
      continue;
    }
    if (record.startsWith('# branch.ab ')) {
      const match = /^\+(\d+) -(\d+)$/.exec(record.slice('# branch.ab '.length));
      if (match) {
        branch.ahead = Number(match[1]);
        branch.behind = Number(match[2]);
        sawAheadBehind = true;
      }
      continue;
    }
    if (record.startsWith('# stash ')) {
      const count = Number(record.slice('# stash '.length));
      if (Number.isFinite(count)) stashHint = count;
      continue;
    }
    if (record.startsWith('? ')) {
      entries.push({ kind: 'untracked', xy: '??', path: record.slice(2) });
      continue;
    }
    if (record.startsWith('! ')) continue;
    if (record.startsWith('1 ')) {
      const fields = record.split(' ');
      const path = fields.slice(8).join(' ');
      entries.push({ kind: 'tracked', xy: fields[1] || '..', path });
      continue;
    }
    if (record.startsWith('2 ')) {
      const fields = record.split(' ');
      const path = fields.slice(9).join(' ');
      const origPath = tokens[index + 1] || '';
      index += 1;
      entries.push({ kind: 'rename', xy: fields[1] || '..', path, origPath });
      continue;
    }
    if (record.startsWith('u ')) {
      const fields = record.split(' ');
      const path = fields.slice(10).join(' ');
      entries.push({ kind: 'conflict', xy: fields[1] || 'UU', path });
      continue;
    }
  }

  if (branch.upstream && !sawAheadBehind) branch.upstreamGone = true;
  return { branch, stashHint, entries };
}

function bucketEntries(entries) {
  const staged = [];
  const unstaged = [];
  const untracked = [];
  const conflicts = [];
  for (const entry of entries) {
    if (entry.kind === 'untracked') {
      untracked.push(entry);
    } else if (entry.kind === 'conflict') {
      conflicts.push(entry);
    } else {
      const [x, y] = entry.xy;
      if (x && x !== '.') staged.push(entry);
      if (y && y !== '.') unstaged.push(entry);
    }
  }
  return { staged, unstaged, untracked, conflicts };
}

async function inspectRepository(cwd) {
  if (typeof cwd !== 'string' || !cwd.trim()) return { ok: true, repo: false, reason: 'directory-unavailable' };
  try {
    const info = await stat(cwd);
    if (!info.isDirectory()) return { ok: true, repo: false, reason: 'directory-unavailable' };
  } catch {
    return { ok: true, repo: false, reason: 'directory-unavailable' };
  }

  let rootOutput;
  try {
    rootOutput = await runGit(cwd, ['rev-parse', '--show-toplevel']);
  } catch (error) {
    if (error instanceof GitError && error.code === 'git-failed' && /not a git repository/i.test(error.message)) {
      return { ok: true, repo: false, reason: 'not-a-repository' };
    }
    throw error;
  }
  const root = rootOutput.stdout.trim();
  if (!root) return { ok: true, repo: false, reason: 'not-a-repository' };

  let statusOutput;
  let dirsOutput;
  try {
    const results = await Promise.all([
      runGit(root, ['status', '--porcelain=v2', '-z', '--branch', '--show-stash', '--untracked-files=normal', '--ignored=no']),
      runGit(root, ['rev-parse', '--git-dir', '--git-common-dir']),
    ]);
    statusOutput = results[0].stdout;
    dirsOutput = results[1].stdout;
  } catch (error) {
    if (error instanceof GitError) throw error;
    throw new GitError('git-failed', '读取 Git 状态失败。');
  }

  const parsed = parseStatusV2Z(statusOutput);
  const buckets = bucketEntries(parsed.entries);
  const dirLines = dirsOutput.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const gitDir = dirLines[0] ? resolve(root, dirLines[0]) : join(root, '.git');
  const commonDir = dirLines[1] ? resolve(root, dirLines[1]) : gitDir;
  const linkedWorktree = !samePath(gitDir, commonDir);
  const operation = await readOperation(gitDir);
  const repoName = basename(root) || root;
  const counts = {
    staged: buckets.staged.length,
    unstaged: buckets.unstaged.length,
    untracked: buckets.untracked.length,
    conflict: buckets.conflicts.length,
    total: parsed.entries.length,
  };

  const publicStatus = {
    ok: true,
    repo: true,
    root,
    repoName,
    branch: parsed.branch,
    operation,
    linkedWorktree,
    counts,
    clean: counts.total === 0,
    stashHint: parsed.stashHint,
  };

  return { repo: true, public: publicStatus, root, gitDir, buckets };
}

function parseCommits(output) {
  return String(output || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const [hash = '', date = '', subject = ''] = line.split('\x1f');
    return { hash, date, subject };
  }).filter(item => item.hash);
}

function parseStashes(output) {
  return String(output || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const [ref = '', summary = ''] = line.split('\x1f');
    return { ref, summary };
  }).filter(item => item.ref);
}

/**
 * Collect status for a session working directory. Never throws for a missing
 * directory or a non-repository; a missing git binary still throws GitError.
 */
export async function collectGitStatus(cwd, { detail = false } = {}) {
  const inspected = await inspectRepository(cwd);
  if (!inspected.repo) return inspected;
  if (!detail) return inspected.public;

  const { root, buckets, public: base } = inspected;
  const [logResult, stashResult] = await Promise.allSettled([
    base.branch.oid
      ? runGit(root, ['log', '-n', String(LIMITS.maxCommits), '--date=short', '--pretty=format:%h%x1f%as%x1f%s'])
      : Promise.resolve({ stdout: '' }),
    runGit(root, ['stash', 'list', '-n', String(LIMITS.maxStashes), '--pretty=format:%gd%x1f%gs']),
  ]);

  const commits = logResult.status === 'fulfilled' ? parseCommits(logResult.value.stdout) : [];
  const stashes = stashResult.status === 'fulfilled' ? parseStashes(stashResult.value.stdout) : [];
  const take = list => list.slice(0, LIMITS.maxFilesPerBucket).map(displayEntry);
  const truncated = {
    staged: buckets.staged.length > LIMITS.maxFilesPerBucket,
    unstaged: buckets.unstaged.length > LIMITS.maxFilesPerBucket,
    untracked: buckets.untracked.length > LIMITS.maxFilesPerBucket,
    conflicts: buckets.conflicts.length > LIMITS.maxFilesPerBucket,
  };

  return {
    ...base,
    files: {
      staged: take(buckets.staged),
      unstaged: take(buckets.unstaged),
      untracked: take(buckets.untracked),
      conflicts: take(buckets.conflicts),
      truncated,
    },
    commits,
    stashes,
    detailPartial: logResult.status === 'rejected' || stashResult.status === 'rejected',
  };
}
