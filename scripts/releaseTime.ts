import { execFileSync } from 'node:child_process';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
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

// 从同一份 package.json 快照读取配置，供写入前校验使用。
// Read config and its original source from one package.json snapshot.
const defaultWorkflowPath = '.github/workflows/build_release.yml';

// 独立读取和校验 Workflow 路径，不依赖历史 Schedule / timezone 是否有效。
// Resolve the workflow path without parsing the schedule or timezone.
const resolveWorkflowPath = (projectRoot: string, configuredPath: unknown) => {
  const workflowPath = configuredPath ?? defaultWorkflowPath;
  if (
    typeof workflowPath !== 'string' ||
    !workflowPath.startsWith('.github/workflows/') ||
    workflowPath.includes('..') ||
    !/\.ya?ml$/i.test(workflowPath)
  ) {
    throw new Error(
      'gkdRelease.workflowPath must be inside .github/workflows/.',
    );
  }
  return { workflowPath, workflowFile: resolve(projectRoot, workflowPath) };
};

const getWorkflowPathFromSource = (
  projectRoot: string,
  packageSource: string,
) => {
  const pkg = JSON.parse(packageSource) as {
    gkdRelease?: { workflowPath?: unknown };
  };
  return resolveWorkflowPath(projectRoot, pkg.gkdRelease?.workflowPath)
    .workflowPath;
};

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

  const { workflowPath, workflowFile } = resolveWorkflowPath(
    projectRoot,
    input.workflowPath,
  );

  const timezone = input.timezone === undefined ? null : input.timezone;
  validateTimezone(timezone);

  return {
    packagePath,
    packageSource,
    workflowPath,
    workflowFile,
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
  if (
    typeof timezone !== 'string' ||
    timezone.length === 0 ||
    /^[+-]\d{2}(?::?\d{2})?$/.test(timezone)
  ) {
    throw new Error(
      'Invalid release timezone (expected a named IANA identifier): ' +
        String(timezone),
    );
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
    throw new Error(document.errors.map((error) => error.message).join('\n'));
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

const assertWorktreeMatchesIndex = (
  projectRoot: string,
  path: string,
  indexSource: string | null,
) => {
  if (indexSource === null) {
    throw new Error('Cannot synchronize a missing staged target file: ' + path);
  }
  try {
    execFileSync('git', ['diff', '--quiet', '--', path], {
      cwd: projectRoot,
      stdio: 'ignore',
    });
  } catch (error) {
    if ((error as { status?: number }).status === 1) {
      throw new Error(
        'Target file has unstaged edits; stage or resolve them before ' +
          'schedule synchronization: ' +
          path,
        { cause: error },
      );
    }
    throw error;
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
  return JSON.stringify(pkg, null, 2) + '\n';
};

type PreparedFileUpdate = {
  path: string;
  indexSource: string;
  worktreeSource: string;
  updatedSource: string;
};

type RecoveryJournalEntry = {
  path: string;
  indexBlob: string;
  generatedBlob: string;
};

type RecoveryJournal = {
  version: 1;
  head: string;
  entries: RecoveryJournalEntry[];
};

type StagedSyncPlan = {
  changed: boolean;
  config: ReturnType<typeof getReleaseConfigFromSource> | null;
  updates: PreparedFileUpdate[];
};

// 将恢复日志放在 Git 元数据目录中，不进入维护者的提交内容。
// Keep recovery state in Git metadata, never in the maintainer's commit.
const getRecoveryJournalPath = (projectRoot: string) =>
  resolve(
    projectRoot,
    runGit(projectRoot, [
      'rev-parse',
      '--git-path',
      'release-schedule-hook-recovery.json',
    ]),
  );

const getBlobHash = (projectRoot: string, path: string, content: string) =>
  execFileSync('git', ['hash-object', '--path=' + path, '--stdin'], {
    cwd: projectRoot,
    encoding: 'utf8',
    input: content,
  }).trim();

const getIndexBlobHash = (projectRoot: string, path: string) =>
  runGit(projectRoot, ['rev-parse', '--verify', ':' + path]);

const readRecoveryJournal = async (
  projectRoot: string,
): Promise<RecoveryJournal | null> => {
  try {
    const source = await readFile(getRecoveryJournalPath(projectRoot), 'utf8');
    const journal = JSON.parse(source) as RecoveryJournal;
    if (
      journal.version !== 1 ||
      typeof journal.head !== 'string' ||
      !Array.isArray(journal.entries) ||
      journal.entries.some(
        (entry) =>
          typeof entry.path !== 'string' ||
          typeof entry.indexBlob !== 'string' ||
          typeof entry.generatedBlob !== 'string',
      )
    ) {
      throw new Error(
        'Invalid Git Hook recovery journal; refusing to continue.',
      );
    }
    return journal;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
};

// 只接受与日志中 Index 前态 / 生成 Blob 完全吻合的遗留内容。
// Accept leftover output only when both its expected pre-index and generated blob match the journal.
const isRecoverableGeneratedFile = async (
  projectRoot: string,
  path: string,
  indexSource: string,
  worktreeSource: string,
  updatedSource: string,
) => {
  const journal = await readRecoveryJournal(projectRoot);
  const entry = journal?.entries.find((candidate) => candidate.path === path);
  if (
    !journal ||
    journal.head !== runGit(projectRoot, ['rev-parse', 'HEAD']) ||
    !entry
  ) {
    return false;
  }

  const indexBlob = getIndexBlobHash(projectRoot, path);
  return (
    entry.indexBlob === getBlobHash(projectRoot, path, indexSource) &&
    entry.generatedBlob === getBlobHash(projectRoot, path, updatedSource) &&
    (indexBlob === entry.indexBlob || indexBlob === entry.generatedBlob) &&
    getBlobHash(projectRoot, path, worktreeSource) === entry.generatedBlob
  );
};

// 在首次写入前记录所有输出；若 Hook 中断，下一次只能恢复这些精确 Blob。
// Persist expected blobs before writes so an interrupted Hook can recover only those outputs.
const persistRecoveryJournal = async (
  projectRoot: string,
  updates: PreparedFileUpdate[],
) => {
  if (updates.length === 0) return;
  const head = runGit(projectRoot, ['rev-parse', 'HEAD']);
  const existing = await readRecoveryJournal(projectRoot);
  const entries = new Map(
    (existing?.head === head ? existing.entries : []).map((entry) => [
      entry.path,
      entry,
    ]),
  );
  for (const update of updates) {
    entries.set(update.path, {
      path: update.path,
      indexBlob: getBlobHash(projectRoot, update.path, update.indexSource),
      generatedBlob: getBlobHash(
        projectRoot,
        update.path,
        update.updatedSource,
      ),
    });
  }

  const journalPath = getRecoveryJournalPath(projectRoot);
  const tempPath = journalPath + '.' + process.pid + '.tmp';
  await writeFile(
    tempPath,
    JSON.stringify(
      { version: 1, head, entries: [...entries.values()] },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  await rename(tempPath, journalPath);
};

const clearRecoveryJournal = async (projectRoot: string) => {
  await rm(getRecoveryJournalPath(projectRoot), { force: true });
};

// 先准备目标文件快照；仅恢复有 Git 元数据日志证明的 Hook 生成内容。
// Prepare target snapshots; recover generated content only when the Git metadata journal proves its origin.
const prepareFileUpdate = async (
  projectRoot: string,
  path: string,
  indexSource: string,
  updatedSource: string,
): Promise<PreparedFileUpdate> => {
  const worktreeSource = await readFile(resolve(projectRoot, path), 'utf8');
  if (worktreeSource !== indexSource) {
    const recoverable =
      worktreeSource === updatedSource &&
      (await isRecoverableGeneratedFile(
        projectRoot,
        path,
        indexSource,
        worktreeSource,
        updatedSource,
      ));
    if (!recoverable) {
      await assertWorktreeMatchesIndex(projectRoot, path, indexSource);
    }
  }
  return { path, indexSource, worktreeSource, updatedSource };
};

// 将精确生成的 blob 写入 Git Index，不通过 git add 重新读取工作区文件。
// Stage the exact generated blob instead of letting git add reread the worktree.
const stageExactFileContent = (
  projectRoot: string,
  path: string,
  content: string,
) => {
  const indexEntry = runGit(projectRoot, ['ls-files', '--stage', '--', path]);
  const mode = indexEntry.match(/^(\d+)/)?.[1];
  if (!mode) {
    throw new Error('Cannot determine the Git index mode for: ' + path);
  }

  const blob = execFileSync(
    'git',
    ['hash-object', '-w', '--path=' + path, '--stdin'],
    {
      cwd: projectRoot,
      encoding: 'utf8',
      input: content,
    },
  ).trim();
  runGit(projectRoot, [
    'update-index',
    '--add',
    '--cacheinfo',
    mode + ',' + blob + ',' + path,
  ]);
};

// 应用已完成预检的文件；若前一步已留下完全相同的生成内容，只补齐 Index。
// Apply a preflighted file update; stage an exact leftover generated file without rewriting it.
const applyPreparedFileUpdate = async (
  projectRoot: string,
  update: PreparedFileUpdate,
) => {
  const path = resolve(projectRoot, update.path);
  const currentSource = await readFile(path, 'utf8');
  if (
    currentSource !== update.worktreeSource &&
    currentSource !== update.updatedSource
  ) {
    throw new Error(
      'File changed after synchronization preflight; refusing to overwrite: ' +
        update.path,
    );
  }

  if (currentSource !== update.updatedSource) {
    const tempPath = path + '.gkd-release-sync-' + process.pid + '.tmp';
    try {
      await writeFile(tempPath, update.updatedSource, 'utf8');
      await assertUnchanged(path, update.worktreeSource);
      await rename(tempPath, path);
    } catch (error) {
      await rm(tempPath, { force: true });
      throw error;
    }
  }

  // 只暂存预先计算的内容，工作区后续出现的编辑不会被纳入 Index。
  // Stage only the precomputed content; later worktree edits cannot enter the index.
  stageExactFileContent(projectRoot, update.path, update.updatedSource);
  if (update.path === 'README.md') {
    console.log('Staged README Schedule badges updated.');
  } else if (update.path === 'package.json') {
    console.log('Staged package.json schedule updated from workflow.');
  } else {
    console.log('Staged workflow schedule updated from package.json.');
  }
};

// 只比较 HEAD 与暂存区中的目标配置；不读取未暂存改动作为同步来源。
// Compare only staged config values with HEAD; never use unstaged edits as input.
// 本阶段只构建计划，不写文件、不修改 Index。
// This phase only builds a plan; it does not write files or modify the index.
const prepareStagedSyncPlan = async (
  projectRoot = root,
): Promise<StagedSyncPlan> => {
  const headPackageSource = readGitFile(projectRoot, 'HEAD:package.json');
  const indexPackageSource = readGitFile(projectRoot, ':package.json');
  if (indexPackageSource === null) {
    throw new Error('package.json is missing from the Git index.');
  }

  // 先从暂存区读取目标路径；无关文件提交时不执行完整配置校验。
  // Resolve the staged target path before validating schedule values.
  const stagedPackage = JSON.parse(indexPackageSource) as {
    gkdRelease?: ReleaseInput;
  };
  const configuredPath = stagedPackage.gkdRelease?.workflowPath;
  const workflowPath =
    typeof configuredPath === 'string' ? configuredPath : defaultWorkflowPath;
  const stagedConfigPaths = runGit(projectRoot, [
    'diff',
    '--cached',
    '--name-only',
    '--',
    'package.json',
    workflowPath,
  ])
    .split(/\\r?\\n/)
    .filter(Boolean);
  if (stagedConfigPaths.length === 0) {
    console.log('No staged release config files; skipping synchronization.');
    return { changed: false, config: null, updates: [] };
  }

  const currentConfig = getReleaseConfigFromSource(
    projectRoot,
    indexPackageSource,
  );
  // 先比较历史路径，再解析历史 Schedule；不能让无效历史值跳过路径保护。
  // Compare the historical path before parsing its possibly-invalid schedule.
  const previousWorkflowPath =
    headPackageSource === null
      ? currentConfig.workflowPath
      : getWorkflowPathFromSource(projectRoot, headPackageSource);
  if (previousWorkflowPath !== currentConfig.workflowPath) {
    throw new Error(
      'Changing gkdRelease.workflowPath requires a separate manual migration.',
    );
  }

  // 历史 HEAD 可能来自绕过 Hook 的无效提交；只把历史解析失败视为“基线已变化”。
  // A historical HEAD may contain invalid values from a bypassed hook; treat parse failures as a changed baseline.
  // workflowPath 已在前一步独立检查；这里只尝试解析可恢复的 Schedule / timezone。
  // workflowPath was checked independently above; only recoverable schedule/timezone parsing happens here.
  let previousConfig: ReturnType<typeof getReleaseConfigFromSource> | null =
    null;
  if (headPackageSource !== null) {
    try {
      previousConfig = getReleaseConfigFromSource(
        projectRoot,
        headPackageSource,
      );
    } catch {
      previousConfig = null;
    }
  }

  const headWorkflowSource = readGitFile(projectRoot, 'HEAD:' + workflowPath);
  const indexWorkflowSource = readGitFile(projectRoot, ':' + workflowPath);
  if (indexWorkflowSource === null) {
    throw new Error(
      'Release workflow is missing from the Git index: ' + workflowPath,
    );
  }

  const packageChanged =
    previousConfig === null
      ? headPackageSource !== indexPackageSource
      : previousConfig.cron !== currentConfig.cron ||
        previousConfig.timezone !== currentConfig.timezone;

  const currentWorkflowValues = getWorkflowValues(indexWorkflowSource);
  // 历史 Workflow 结构不合法时比较原始快照；当前 Index 仍必须通过完整解析。
  // For an invalid historical workflow, compare raw snapshots; the current index must still parse strictly.
  let previousWorkflowValues: ReturnType<typeof getWorkflowValues> | null =
    null;
  if (headWorkflowSource !== null) {
    try {
      previousWorkflowValues = getWorkflowValues(headWorkflowSource);
    } catch {
      previousWorkflowValues = null;
    }
  }
  const workflowKey = (values: { cron: string; timezone: unknown }) => {
    let cron = values.cron;
    try {
      cron = parseCronExpression(cron).normalized;
    } catch {
      // Keep unsupported expressions distinguishable so changed invalid values fail closed.
    }
    return JSON.stringify({ cron, timezone: values.timezone });
  };
  const workflowChanged =
    previousWorkflowValues === null
      ? headWorkflowSource !== indexWorkflowSource
      : workflowKey(previousWorkflowValues) !==
        workflowKey(currentWorkflowValues);

  if (!packageChanged && !workflowChanged) {
    console.log('No staged schedule changes; skipping synchronization.');
    return { changed: false, config: null, updates: [] };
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
        'Both staged release schedules changed and conflict; resolve ' +
          'package.json#gkdRelease and workflow on.schedule before committing.',
      );
    }
    console.log('Both staged Release Schedule values match.');
    return { changed: true, config: currentConfig, updates: [] };
  }

  if (packageChanged) {
    const updated = updateWorkflowSource(
      indexWorkflowSource,
      currentConfig.cron,
      currentConfig.timezone,
    );
    const updates =
      updated === indexWorkflowSource
        ? []
        : [
            await prepareFileUpdate(
              projectRoot,
              workflowPath,
              indexWorkflowSource,
              updated,
            ),
          ];
    return { changed: true, config: currentConfig, updates };
  }

  const parsedWorkflow = parseCronExpression(currentWorkflowValues.cron);
  validateTimezone(currentWorkflowValues.timezone);
  const schedule: Required<ReleaseSchedule> = {
    minute: parsedWorkflow.schedule.minute ?? null,
    hour: parsedWorkflow.schedule.hour ?? null,
    dayOfMonth: parsedWorkflow.schedule.dayOfMonth ?? null,
    month: parsedWorkflow.schedule.month ?? null,
    dayOfWeek: parsedWorkflow.schedule.dayOfWeek ?? null,
  };
  const updatedPackage = updatePackageSource(
    indexPackageSource,
    schedule,
    currentWorkflowValues.timezone,
  );
  const updates =
    updatedPackage === indexPackageSource
      ? []
      : [
          await prepareFileUpdate(
            projectRoot,
            'package.json',
            indexPackageSource,
            updatedPackage,
          ),
        ];
  const effectiveConfig = {
    ...currentConfig,
    schedule,
    cron: parsedWorkflow.normalized,
    minute: schedule.minute,
    hour: schedule.hour,
    timezone: currentWorkflowValues.timezone,
  };
  return { changed: true, config: effectiveConfig, updates };
};

// 非 Hook 使用者仍可单独执行暂存区同步；所有文件内容均通过精确 blob 暂存。
// Keep the staged-sync API for callers that do not need README refresh.
export const syncStagedChanges = async (projectRoot = root) => {
  const plan = await prepareStagedSyncPlan(projectRoot);
  if (!plan.changed) return false;
  await persistRecoveryJournal(projectRoot, plan.updates);
  try {
    for (const update of plan.updates) {
      await applyPreparedFileUpdate(projectRoot, update);
    }
    await clearRecoveryJournal(projectRoot);
    return true;
  } catch (error) {
    // Keep the journal so the next Hook run can verify and recover exact generated output.
    // 保留日志供下一次 Hook 核验并恢复完全一致的生成内容。
    throw error;
  }
};

// 同步后只刷新两个 Schedule 徽章；配置始终来自暂存区，避免读取未暂存的 JSON 编辑。
// Refresh only Schedule badges after sync, using the index as the source of truth.
// 先完成所有目标文件与 README 的检查，再开始任何写入或 Index 更新。
// Preflight every output before the first worktree write or index update.
export const syncStagedChangesAndRefresh = async (projectRoot = root) => {
  const plan = await prepareStagedSyncPlan(projectRoot);
  if (!plan.changed) return false;
  if (plan.config === null) {
    throw new Error(
      'Missing effective release configuration for synchronization.',
    );
  }

  const readmePath = resolve(projectRoot, 'README.md');
  const indexReadme = readGitFile(projectRoot, ':README.md');
  if (indexReadme === null) {
    throw new Error('README.md is missing from the Git index.');
  }

  const { renderReleaseBadges } = await import('./updateReadMeMd');
  const updatedIndexReadme = renderReleaseBadges(indexReadme, plan.config);
  let readmeUpdate: PreparedFileUpdate | null = null;

  // Index 中的徽章已正确时不检查工作区，允许保留与徽章无关的未暂存编辑。
  // If indexed badges already match, leave unrelated unstaged worktree edits untouched.
  if (updatedIndexReadme !== indexReadme) {
    // 同一个 README 快照既用于 Index 比较，也用于渲染，避免检查后重新读取不同内容。
    // Compare and render from the same single README snapshot.
    const readmeSource = await readFile(readmePath, 'utf8');
    // Index 中徽章仍旧时，只接受 Index 快照或恢复日志证明的 Hook 输出；不暂存人工改动。
    // When indexed badges are stale, accept only the index snapshot or journal-proven Hook output.
    if (readmeSource !== indexReadme) {
      const recoverable =
        readmeSource === updatedIndexReadme &&
        (await isRecoverableGeneratedFile(
          projectRoot,
          'README.md',
          indexReadme,
          readmeSource,
          updatedIndexReadme,
        ));
      if (!recoverable) {
        throw new Error(
          'README.md has unstaged edits; stage or resolve them before schedule synchronization.',
        );
      }
    }
    readmeUpdate = {
      path: 'README.md',
      indexSource: indexReadme,
      worktreeSource: readmeSource,
      updatedSource: updatedIndexReadme,
    };
  }

  // README 与 counterpart 均已完成预检；现在记录可恢复输出，再写入和精确暂存。
  // All outputs are preflighted; journal recovery data before the first write or index update.
  const recoveryUpdates =
    readmeUpdate === null ? plan.updates : [...plan.updates, readmeUpdate];
  await persistRecoveryJournal(projectRoot, recoveryUpdates);
  try {
    for (const update of plan.updates) {
      await applyPreparedFileUpdate(projectRoot, update);
    }
    if (readmeUpdate !== null) {
      await applyPreparedFileUpdate(projectRoot, readmeUpdate);
    }
    await clearRecoveryJournal(projectRoot);
    return true;
  } catch (error) {
    // Keep the journal so the next Hook run can verify and recover exact generated output.
    // 保留日志供下一次 Hook 核验并恢复完全一致的生成内容。
    throw error;
  }
};

// --check 只读校验；默认命令保持 JSON -> YAML，兼容原有 release:sync。
// --check is read-only; default mode stays JSON -> YAML for release:sync.
if (import.meta.main) {
  const args = Bun.argv.slice(2);
  if (args.includes('--sync-staged')) {
    await syncStagedChangesAndRefresh();
  } else if (args.includes('--from-yaml')) {
    await syncPackageFromWorkflow();
  } else if (args.includes('--check')) {
    await checkSchedule();
  } else {
    await syncWorkflowFromPackage();
  }
}
