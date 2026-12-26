import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isMap, isSeq, parseDocument } from 'yaml';

const root = resolve(import.meta.dir, '..');

type ReleaseSchedule = Partial<{
  minute: number | null;
  hour: number | null;
  dayOfMonth: number | null;
  month: number | null;
  dayOfWeek: number | null;
}>;

type ReleaseInput = {
  workflowPath?: string;
  timezone?: string | null;
  schedule?: ReleaseSchedule;
};

const fields = [
  ['minute', 0, 59],
  ['hour', 0, 23],
  ['dayOfMonth', 1, 31],
  ['month', 1, 12],
  ['dayOfWeek', 0, 6],
] as const;

const readPackage = async (packagePath: string) => {
  const source = await readFile(packagePath, 'utf8');
  return { source, value: JSON.parse(source) as Record<string, unknown> };
};

// 从同一份 package.json 快照读取配置，供写入前校验使用。
// Read config and its original source from one package.json snapshot.
const getReleaseConfigFromSource = (
  projectRoot: string,
  packageSource: string,
) => {
  const packagePath = resolve(projectRoot, 'package.json');
  const pkg = JSON.parse(packageSource) as { gkdRelease?: ReleaseInput };
  const input: ReleaseInput = pkg.gkdRelease ?? {};

  // JSON 中的 null 表示 Cron 通配符 *，不能用 ?? 覆盖。
  // JSON null means the cron wildcard *, so do not use nullish defaults.
  const schedule = {
    minute: 0,
    hour: 4,
    dayOfMonth: null,
    month: null,
    dayOfWeek: null,
    ...input.schedule,
  };

  const cron = fields
    .map(([name, min, max]) => {
      const value = schedule[name];
      if (value === null) return '*';
      if (!Number.isInteger(value) || value < min || value > max) {
        throw new Error('Invalid gkdRelease.schedule.' + name + ': ' + value);
      }
      return String(value);
    })
    .join(' ');

  const workflowPath =
    input.workflowPath ?? '.github/workflows/build_release.yml';
  if (
    typeof workflowPath !== 'string' ||
    !workflowPath.startsWith('.github/workflows/') ||
    workflowPath.includes('..') ||
    !/\\.ya?ml$/i.test(workflowPath)
  ) {
    throw new Error(
      'gkdRelease.workflowPath must be inside .github/workflows/.',
    );
  }

  const timezone = input.timezone === undefined ? null : input.timezone;
  validateTimezone(timezone);

  return {
    packagePath,
    packageSource,
    workflowPath,
    workflowFile: resolve(projectRoot, workflowPath),
    schedule,
    cron,
    minute: schedule.minute,
    hour: schedule.hour,
    timezone,
  };
};

export const getReleaseConfig = async (projectRoot = root) => {
  const packagePath = resolve(projectRoot, 'package.json');
  const packageSource = await readFile(packagePath, 'utf8');
  return getReleaseConfigFromSource(projectRoot, packageSource);
};

// 校验时区，避免把无效值写入 Workflow。
// Reject invalid timezones before writing either configuration file.
function validateTimezone(
  timezone: unknown,
): asserts timezone is string | null {
  if (timezone === null) return;
  if (typeof timezone !== 'string' || timezone.length === 0) {
    throw new Error('Invalid release timezone: ' + String(timezone));
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(0);
  } catch {
    throw new Error('Invalid release timezone: ' + timezone);
  }
}

// 解析并规范化当前 JSON 配置模型支持的 Cron。
// Parse and normalize the numeric-and-wildcard Cron subset.
export const parseCronExpression = (cron: string) => {
  const values = cron.trim().split(/\s+/);
  if (values.length !== fields.length) {
    throw new Error('Unsupported workflow cron expression: ' + cron);
  }

  const schedule: Record<string, number | null> = {};
  const normalized = fields.map(([name, min, max], index) => {
    const value = values[index];
    if (value === '*') {
      schedule[name] = null;
      return '*';
    }
    if (!/^[0-9]+$/.test(value)) {
      throw new Error('Unsupported workflow cron field ' + name + ': ' + value);
    }
    const number = Number(value);
    if (!Number.isInteger(number) || number < min || number > max) {
      throw new Error('Invalid workflow cron field ' + name + ': ' + value);
    }
    schedule[name] = number;
    return String(number);
  });

  return { schedule, normalized: normalized.join(' ') };
};

// README 徽章显示固定时间；复杂 Cron 则直接显示表达式。
// Show a clock time for fixed schedules, otherwise show the cron expression.
export const formatReleaseTime = (
  config: Awaited<ReturnType<typeof getReleaseConfig>>,
) =>
  typeof config.hour === 'number' && typeof config.minute === 'number'
    ? String(config.hour).padStart(2, '0') +
      ':' +
      String(config.minute).padStart(2, '0')
    : config.cron;

// 解析唯一的 schedule 项，避免同步和检查逻辑各自解析 YAML。
// Parse the single schedule entry for all sync and check modes.
const parseWorkflowSchedule = (source: string) => {
  const document = parseDocument(source, { version: '1.2' });

  if (document.errors.length) {
    throw new Error(document.errors.map((error) => error.message).join('\\n'));
  }

  const schedule = document.getIn(['on', 'schedule'], true);
  if (
    !isSeq(schedule) ||
    schedule.items.length !== 1 ||
    !isMap(schedule.items[0])
  ) {
    throw new Error('Expected exactly one item in workflow on.schedule.');
  }

  return { source, document, item: schedule.items[0] };
};

const readWorkflowSchedule = async (workflowFile: string) =>
  parseWorkflowSchedule(await readFile(workflowFile, 'utf8'));

// 只在文件未被并发修改时写入，避免覆盖其他人的编辑。
// Refuse to write if the source changed after it was read.
export const assertUnchanged = async (path: string, source: string) => {
  const latest = await readFile(path, 'utf8');
  if (latest !== source) {
    throw new Error(
      'File changed during synchronization; refusing to overwrite: ' + path,
    );
  }
};

type WorkflowScheduleMap = Awaited<
  ReturnType<typeof readWorkflowSchedule>
>['item'];

const getActualSchedule = (item: WorkflowScheduleMap) => ({
  cron: item.get('cron'),
  timezone: item.get('timezone') ?? null,
});

export const checkSchedule = async (projectRoot = root, conflict = false) => {
  const config = await getReleaseConfig(projectRoot);
  const { item } = await readWorkflowSchedule(config.workflowFile);
  const { cron: actualCron, timezone: actualTimezone } =
    getActualSchedule(item);

  if (typeof actualCron !== 'string') {
    throw new Error('Workflow schedule cron must be a string.');
  }
  const normalizedCron = parseCronExpression(actualCron).normalized;

  if (normalizedCron !== config.cron || actualTimezone !== config.timezone) {
    throw new Error(
      [
        conflict
          ? 'Both package.json and the workflow changed, but their schedules conflict.'
          : 'Release schedule configuration mismatch!',
        '',
        'Expected from package.json:',
        '  cron: ' + config.cron,
        '  timezone: ' + (config.timezone ?? '(not set)'),
        '',
        'Actual workflow:',
        '  cron: ' + actualCron,
        '  normalized cron: ' + normalizedCron,
        '  timezone: ' + String(actualTimezone ?? '(not set)'),
        '',
        'Resolve the conflict by making both values identical, or change only one side.',
      ].join('\n'),
    );
  }

  console.log('Release schedule is in sync.');
};

// package.json -> Workflow：只修改受配置管理的两个 YAML 字段。
// package.json -> Workflow: update only the two managed YAML fields.
export const syncWorkflowFromPackage = async (projectRoot = root) => {
  const config = await getReleaseConfig(projectRoot);
  const { source, document, item } = await readWorkflowSchedule(
    config.workflowFile,
  );
  const { cron: actualCron, timezone: actualTimezone } =
    getActualSchedule(item);

  if (
    typeof actualCron === 'string' &&
    (() => {
      try {
        return parseCronExpression(actualCron).normalized === config.cron;
      } catch {
        // JSON 是本次唯一变更源时，允许它覆盖旧 YAML 中不受支持的表达式。
        // A JSON-only edit may replace an unsupported stale YAML expression.
        return false;
      }
    })() &&
    actualTimezone === config.timezone
  ) {
    console.log('Release schedule is already up to date.');
    return;
  }

  item.set('cron', config.cron);
  if (config.timezone === null) item.delete('timezone');
  else item.set('timezone', config.timezone);

  const updated = document.toString();
  await assertUnchanged(config.packagePath, config.packageSource);
  await assertUnchanged(config.workflowFile, source);
  await writeFile(config.workflowFile, updated, 'utf8');
  console.log('Workflow schedule updated from package.json: ' + config.cron);
};

// YAML -> package.json：只接受当前配置模型支持的数字字段和 *。
// YAML -> package.json: accept only numeric fields and * supported by the config.
export const syncPackageFromWorkflow = async (projectRoot = root) => {
  const config = await getReleaseConfig(projectRoot);
  const { source: workflowSource, item } = await readWorkflowSchedule(
    config.workflowFile,
  );
  const { cron, timezone } = getActualSchedule(item);

  if (typeof cron !== 'string') {
    throw new Error('Workflow schedule cron must be a string.');
  }

  const { schedule } = parseCronExpression(cron);
  validateTimezone(timezone);

  // 直接修改最初读取的快照，不在写入前重新读取并重置保护基线。
  // Update the original snapshot; do not replace its concurrency baseline.
  const pkg = JSON.parse(config.packageSource) as Record<string, unknown>;
  const release =
    typeof pkg.gkdRelease === 'object' &&
    pkg.gkdRelease !== null &&
    !Array.isArray(pkg.gkdRelease)
      ? (pkg.gkdRelease as Record<string, unknown>)
      : {};
  release.schedule = schedule;
  release.timezone = timezone;
  pkg.gkdRelease = release;

  const updated = JSON.stringify(pkg, null, 2) + '\n';
  if (updated === config.packageSource) {
    console.log('package.json release schedule is already up to date.');
    return;
  }

  // 两个源文件都可能在读取期间被编辑，写入前再次核对。
  // Recheck both inputs before writing to avoid losing concurrent edits.
  await assertUnchanged(config.workflowFile, workflowSource);
  await assertUnchanged(config.packagePath, config.packageSource);
  await writeFile(config.packagePath, updated, 'utf8');
  console.log('package.json schedule updated from workflow: ' + cron);
};

type SyncEnvironment = {
  RELEASE_DIFF_BASE?: string;
  RELEASE_DIFF_HEAD?: string;
  RELEASE_DIFF_MODE?: string;
  GITHUB_EVENT_PATH?: string;
};

type ChangeSet = {
  changedFiles: Set<string>;
  lastChangedCommit: Map<string, string>;
  initialPush: boolean;
};

const runGit = (projectRoot: string, args: string[]) =>
  execFileSync('git', args, {
    cwd: projectRoot,
    encoding: 'utf8',
  }).trim();

const readGitFile = (projectRoot: string, revisionPath: string) => {
  try {
    return execFileSync('git', ['show', revisionPath], {
      cwd: projectRoot,
      encoding: 'utf8',
    });
  } catch {
    return null;
  }
};

const assertWorktreeMatchesIndex = async (
  projectRoot: string,
  path: string,
  indexSource: string | null,
) => {
  if (indexSource === null) {
    throw new Error('Cannot synchronize a missing staged target file: ' + path);
  }
  const worktreeSource = await readFile(resolve(projectRoot, path), 'utf8');
  if (worktreeSource !== indexSource) {
    throw new Error(
      'Target file has unstaged edits; stage or resolve them before schedule synchronization: ' +
        path,
    );
  }
};

const getWorkflowValues = (source: string) => {
  const { item } = parseWorkflowSchedule(source);
  const { cron, timezone } = getActualSchedule(item);
  if (typeof cron !== 'string') {
    throw new Error('Workflow schedule cron must be a string.');
  }
  return { cron, timezone };
};

const updateWorkflowSource = (
  source: string,
  cron: string,
  timezone: string | null,
) => {
  const { document, item } = parseWorkflowSchedule(source);
  item.set('cron', cron);
  if (timezone === null) item.delete('timezone');
  else item.set('timezone', timezone);
  return document.toString();
};

const updatePackageSource = (
  source: string,
  schedule: ReleaseSchedule,
  timezone: string | null,
) => {
  const pkg = JSON.parse(source) as Record<string, unknown>;
  const release =
    typeof pkg.gkdRelease === 'object' &&
    pkg.gkdRelease !== null &&
    !Array.isArray(pkg.gkdRelease)
      ? (pkg.gkdRelease as Record<string, unknown>)
      : {};
  release.schedule = schedule;
  release.timezone = timezone;
  pkg.gkdRelease = release;
  return JSON.stringify(pkg, null, 2) + '\\n';
};

// 只比较 HEAD 与暂存区中的目标配置；不读取未暂存改动作为同步来源。
// Compare only staged config values with HEAD; never use unstaged edits as input.
export const syncStagedChanges = async (projectRoot = root) => {
  const headPackageSource = readGitFile(projectRoot, 'HEAD:package.json');
  const indexPackageSource = readGitFile(projectRoot, ':package.json');
  if (indexPackageSource === null) {
    throw new Error('package.json is missing from the Git index.');
  }

  const currentConfig = getReleaseConfigFromSource(
    projectRoot,
    indexPackageSource,
  );
  const previousConfig = headPackageSource
    ? getReleaseConfigFromSource(projectRoot, headPackageSource)
    : null;

  if (
    previousConfig &&
    previousConfig.workflowPath !== currentConfig.workflowPath
  ) {
    throw new Error(
      'Changing gkdRelease.workflowPath requires a separate manual migration.',
    );
  }

  const workflowPath = currentConfig.workflowPath;
  const headWorkflowSource = readGitFile(
    projectRoot,
    'HEAD:' + workflowPath,
  );
  const indexWorkflowSource = readGitFile(
    projectRoot,
    ':' + workflowPath,
  );
  if (indexWorkflowSource === null) {
    throw new Error('Release workflow is missing from the Git index: ' + workflowPath);
  }

  const packageChanged =
    previousConfig === null ||
    previousConfig.cron !== currentConfig.cron ||
    previousConfig.timezone !== currentConfig.timezone;

  const currentWorkflowValues = getWorkflowValues(indexWorkflowSource);
  const previousWorkflowValues = headWorkflowSource
    ? getWorkflowValues(headWorkflowSource)
    : null;
  const workflowChanged =
    previousWorkflowValues === null ||
    previousWorkflowValues.cron !== currentWorkflowValues.cron ||
    previousWorkflowValues.timezone !== currentWorkflowValues.timezone;

  if (!packageChanged && !workflowChanged) {
    console.log('No staged Release Schedule changes; skipping synchronization.');
    return;
  }

  if (packageChanged && workflowChanged) {
    const normalizedWorkflowCron = parseCronExpression(
      currentWorkflowValues.cron,
    ).normalized;
    validateTimezone(currentWorkflowValues.timezone);
    if (
      normalizedWorkflowCron !== currentConfig.cron ||
      currentWorkflowValues.timezone !== currentConfig.timezone
    ) {
      throw new Error(
        'Both staged release schedules changed and conflict; resolve package.json#gkdRelease and workflow on.schedule before committing.',
      );
    }
    console.log('Both staged Release Schedule values match.');
    return;
  }

  if (packageChanged) {
    await assertWorktreeMatchesIndex(
      projectRoot,
      workflowPath,
      indexWorkflowSource,
    );
    const updated = updateWorkflowSource(
      indexWorkflowSource,
      currentConfig.cron,
      currentConfig.timezone,
    );
    if (updated !== indexWorkflowSource) {
      await writeFile(currentConfig.workflowFile, updated, 'utf8');
      runGit(projectRoot, ['add', '--', workflowPath]);
      console.log('Staged workflow schedule updated from package.json.');
    }
    return;
  }

  const { schedule } = parseCronExpression(currentWorkflowValues.cron);
  validateTimezone(currentWorkflowValues.timezone);
  await assertWorktreeMatchesIndex(
    projectRoot,
    'package.json',
    indexPackageSource,
  );
  const updated = updatePackageSource(
    indexPackageSource,
    schedule,
    currentWorkflowValues.timezone,
  );
  if (updated !== indexPackageSource) {
    await writeFile(currentConfig.packagePath, updated, 'utf8');
    runGit(projectRoot, ['add', '--', 'package.json']);
    console.log('Staged package.json schedule updated from workflow.');
  }
};

const isCommitAncestor = (
  projectRoot: string,
  ancestor: string,
  descendant: string,
) => {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', ancestor, descendant], {
      cwd: projectRoot,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
};

const assertCommitExists = (projectRoot: string, sha: string) => {
  try {
    execFileSync('git', ['cat-file', '-e', sha + '^{commit}'], {
      cwd: projectRoot,
      stdio: 'ignore',
    });
  } catch {
    throw new Error('Required Git commit is unavailable: ' + sha);
  }
};

// 按事件类型计算变更范围；不可靠的基准一律失败关闭。
// Calculate the correct event range and fail closed when its base is unsafe.
export const getChangedFiles = async (
  projectRoot: string,
  workflowPath: string,
  env: SyncEnvironment,
): Promise<ChangeSet> => {
  const base = env.RELEASE_DIFF_BASE;
  const head = env.RELEASE_DIFF_HEAD;
  const mode = env.RELEASE_DIFF_MODE ?? 'push';
  if (!base || !head) {
    throw new Error('RELEASE_DIFF_BASE and RELEASE_DIFF_HEAD are required.');
  }
  assertCommitExists(projectRoot, head);

  const pathspec = ['--', 'package.json', workflowPath];
  const changedFiles = new Set<string>();
  const lastChangedCommit = new Map<string, string>();
  const touchedCommits = new Map<string, Set<string>>();
  const record = (output: string, commitSha: string) => {
    for (const path of output.split(/\r?\n/).filter(Boolean)) {
      changedFiles.add(path);
      const commits = touchedCommits.get(path) ?? new Set<string>();
      commits.add(commitSha);
      touchedCommits.set(path, commits);
    }
  };

  if (mode === 'pull_request') {
    assertCommitExists(projectRoot, base);
    let mergeBase: string;
    try {
      mergeBase = runGit(projectRoot, ['merge-base', base, head]);
    } catch {
      throw new Error('Cannot determine PR merge-base; refusing to guess.');
    }
    const output = runGit(projectRoot, [
      'diff',
      '--name-only',
      mergeBase,
      head,
      ...pathspec,
    ]);
    record(output, head);
    return { changedFiles, lastChangedCommit, initialPush: false };
  }

  if (mode !== 'push') {
    throw new Error('Unsupported release diff mode: ' + mode);
  }

  if (/^0+$/.test(base)) {
    const eventPath = env.GITHUB_EVENT_PATH;
    if (!eventPath) {
      throw new Error('Initial push requires GITHUB_EVENT_PATH commit data.');
    }
    const event = JSON.parse(await readFile(eventPath, 'utf8')) as {
      after?: string;
      size?: number;
      commits?: Array<{ id?: string }>;
    };
    const commits = event.commits;
    if (!Array.isArray(commits)) {
      throw new Error('Initial push event is missing its commits array.');
    }
    if (typeof event.size === 'number' && event.size !== commits.length) {
      throw new Error(
        'Initial push commit list is incomplete; refusing to guess.',
      );
    }
    const eventAfter = event.after;
    if (!eventAfter) {
      throw new Error('Initial push event is missing its after SHA.');
    }
    assertCommitExists(projectRoot, eventAfter);
    if (!isCommitAncestor(projectRoot, eventAfter, head)) {
      throw new Error(
        'Initial push after SHA is not an ancestor of the latest branch head.',
      );
    }
    if (commits.length && !commits.some((commit) => commit.id === eventAfter)) {
      throw new Error(
        'Initial push commit list does not contain its after SHA.',
      );
    }

    // Webhook 不保证 commits 数组顺序，后续用 Git 祖先关系确定先后。
    // The webhook does not guarantee array order; use Git ancestry to order commits.
    const commitIds = new Set<string>();
    for (const commit of commits) {
      if (!commit.id) {
        throw new Error('Initial push event contains a commit without an id.');
      }
      assertCommitExists(projectRoot, commit.id);
      if (!isCommitAncestor(projectRoot, commit.id, head)) {
        throw new Error(
          'Initial push contains a commit outside the pushed head history.',
        );
      }
      commitIds.add(commit.id);
    }

    // 排队期间分支可能继续前进；把 event.after 之后的新提交也纳入本轮。
    // The branch may advance while this run is queued; include commits after event.after.
    if (eventAfter !== head) {
      const laterCommits = runGit(projectRoot, [
        'rev-list',
        '--reverse',
        eventAfter + '..' + head,
      ]);
      for (const sha of laterCommits.split(/\r?\n/).filter(Boolean)) {
        commitIds.add(sha);
      }
    }

    for (const commitId of commitIds) {
      const output = runGit(projectRoot, [
        'diff-tree',
        '--root',
        '--no-commit-id',
        '--name-only',
        '-r',
        '-m',
        commitId,
        ...pathspec,
      ]);
      record(output, commitId);
    }

    // 每个配置文件必须有唯一的最新变更提交；无法排序时失败关闭。
    // Each config file must have one latest changed commit; otherwise fail closed.
    for (const [path, commitsForPath] of touchedCommits) {
      const candidates = [...commitsForPath].filter((candidate) =>
        [...commitsForPath].every(
          (other) =>
            other === candidate ||
            isCommitAncestor(projectRoot, other, candidate),
        ),
      );
      if (candidates.length !== 1) {
        throw new Error(
          'Cannot determine the latest change for ' +
            path +
            '; refusing to guess.',
        );
      }
      lastChangedCommit.set(path, candidates[0]);
    }

    return { changedFiles, lastChangedCommit, initialPush: true };
  }

  assertCommitExists(projectRoot, base);
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', base, head], {
      cwd: projectRoot,
      stdio: 'ignore',
    });
  } catch {
    throw new Error(
      'Push base is not an ancestor of head; force-push or missing history detected. Refusing to guess.',
    );
  }

  const output = runGit(projectRoot, [
    'diff',
    '--name-only',
    base,
    head,
    ...pathspec,
  ]);
  record(output, head);
  return { changedFiles, lastChangedCommit, initialPush: false };
};

// 根据本次 Git 变更方向同步；两边都改且不一致时拒绝猜测。
// Infer the source from this change; never guess when both sides conflict.
export const syncFromChanges = async (
  projectRoot = root,
  env: SyncEnvironment = {
    RELEASE_DIFF_BASE: Bun.env.RELEASE_DIFF_BASE,
    RELEASE_DIFF_HEAD: Bun.env.RELEASE_DIFF_HEAD,
    RELEASE_DIFF_MODE: Bun.env.RELEASE_DIFF_MODE,
    GITHUB_EVENT_PATH: Bun.env.GITHUB_EVENT_PATH,
  },
) => {
  const config = await getReleaseConfig(projectRoot);
  const changes = await getChangedFiles(projectRoot, config.workflowPath, env);

  let packageChanged = changes.changedFiles.has('package.json');
  let workflowChanged = changes.changedFiles.has(config.workflowPath);

  // 新分支首次推送没有 before；以最后修改配置文件的提交判断编辑方向。
  // Initial branch pushes infer direction from each file's latest changed commit.
  if (changes.initialPush && packageChanged && workflowChanged) {
    const packageCommit = changes.lastChangedCommit.get('package.json');
    const workflowCommit = changes.lastChangedCommit.get(config.workflowPath);
    if (packageCommit && workflowCommit && packageCommit !== workflowCommit) {
      if (isCommitAncestor(projectRoot, workflowCommit, packageCommit)) {
        workflowChanged = false;
      } else if (isCommitAncestor(projectRoot, packageCommit, workflowCommit)) {
        packageChanged = false;
      }
    }
  }

  if (packageChanged && workflowChanged) {
    await checkSchedule(projectRoot, true);
  } else if (workflowChanged) {
    await syncPackageFromWorkflow(projectRoot);
  } else if (packageChanged) {
    await syncWorkflowFromPackage(projectRoot);
  } else {
    await checkSchedule(projectRoot);
  }
};

// --check 只读校验；默认命令保持 JSON -> YAML，兼容原有 release:sync。
// --check is read-only; default mode stays JSON -> YAML for release:sync.
if (import.meta.main) {
  const args = Bun.argv.slice(2);
  if (args.includes('--sync-staged')) {
    await syncStagedChanges();
  } else if (args.includes('--sync-from-changes')) {
    await syncFromChanges();
  } else if (args.includes('--from-yaml')) {
    await syncPackageFromWorkflow();
  } else if (args.includes('--check')) {
    await checkSchedule();
  } else {
    await syncWorkflowFromPackage();
  }
}
