import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isMap, isSeq, parseDocument } from 'yaml';

const root = resolve(import.meta.dir, '..');
const packagePath = resolve(root, 'package.json');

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

// 从 package.json 读取配置，并生成 GitHub Actions 的 Cron。
// Read package.json and build the GitHub Actions cron expression.
export const getReleaseConfig = async () => {
  const pkg = (await Bun.file(packagePath).json()) as {
    gkdRelease?: ReleaseInput;
  };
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

  const fields = [
    ['minute', 0, 59],
    ['hour', 0, 23],
    ['dayOfMonth', 1, 31],
    ['month', 1, 12],
    ['dayOfWeek', 0, 6],
  ] as const;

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
    !/\.ya?ml$/i.test(workflowPath)
  ) {
    throw new Error(
      'gkdRelease.workflowPath must be inside .github/workflows/.',
    );
  }

  const timezone = input.timezone === undefined ? null : input.timezone;
  validateTimezone(timezone);

  return {
    workflowPath,
    workflowFile: resolve(root, workflowPath),
    cron,
    minute: schedule.minute,
    hour: schedule.hour,
    timezone,
  };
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
const readWorkflowSchedule = async (workflowFile: string) => {
  const source = await readFile(workflowFile, 'utf8');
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

const readPackage = async () => {
  const source = await readFile(packagePath, 'utf8');
  return { source, value: JSON.parse(source) as Record<string, unknown> };
};

// 只在文件未被并发修改时写入，避免覆盖其他人的编辑。
// Refuse to write if the source changed after it was read.
const assertUnchanged = async (path: string, source: string) => {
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

const checkSchedule = async (conflict = false) => {
  const config = await getReleaseConfig();
  const { item } = await readWorkflowSchedule(config.workflowFile);
  const { cron: actualCron, timezone: actualTimezone } =
    getActualSchedule(item);

  if (actualCron !== config.cron || actualTimezone !== config.timezone) {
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
        '  cron: ' + String(actualCron ?? '(not set)'),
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
const syncWorkflowFromPackage = async () => {
  const { source: packageSource } = await readPackage();
  const config = await getReleaseConfig();
  const { source, document, item } = await readWorkflowSchedule(
    config.workflowFile,
  );
  const { cron: actualCron, timezone: actualTimezone } =
    getActualSchedule(item);

  if (actualCron === config.cron && actualTimezone === config.timezone) {
    console.log('Release schedule is already up to date.');
    return;
  }

  item.set('cron', config.cron);
  if (config.timezone === null) item.delete('timezone');
  else item.set('timezone', config.timezone);

  const updated = document.toString();
  await assertUnchanged(packagePath, packageSource);
  await assertUnchanged(config.workflowFile, source);
  await writeFile(config.workflowFile, updated, 'utf8');
  console.log('Workflow schedule updated from package.json: ' + config.cron);
};

// YAML -> package.json：只接受当前配置模型支持的数字字段和 *。
// YAML -> package.json: accept only numeric fields and * supported by the config.
const syncPackageFromWorkflow = async () => {
  const config = await getReleaseConfig();
  const { source: workflowSource, item } = await readWorkflowSchedule(
    config.workflowFile,
  );
  const { cron, timezone } = getActualSchedule(item);

  if (typeof cron !== 'string') {
    throw new Error('Workflow schedule cron must be a string.');
  }

  const values = cron.trim().split(/\s+/);
  const fields = [
    ['minute', 0, 59],
    ['hour', 0, 23],
    ['dayOfMonth', 1, 31],
    ['month', 1, 12],
    ['dayOfWeek', 0, 6],
  ] as const;

  if (values.length !== fields.length) {
    throw new Error('Unsupported workflow cron expression: ' + cron);
  }

  const schedule: Record<string, number | null> = {};
  for (const [index, [name, min, max]] of fields.entries()) {
    const value = values[index];
    if (value === '*') {
      schedule[name] = null;
      continue;
    }
    if (!/^[0-9]+$/.test(value)) {
      throw new Error('Unsupported workflow cron field ' + name + ': ' + value);
    }
    const number = Number(value);
    if (!Number.isInteger(number) || number < min || number > max) {
      throw new Error('Invalid workflow cron field ' + name + ': ' + value);
    }
    schedule[name] = number;
  }

  validateTimezone(timezone);

  const { source: packageSource, value: pkg } = await readPackage();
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
  if (updated === packageSource) {
    console.log('package.json release schedule is already up to date.');
    return;
  }

  // 两个源文件都可能在读取期间被编辑，写入前再次核对。
  // Recheck both inputs before writing to avoid losing concurrent edits.
  await assertUnchanged(config.workflowFile, workflowSource);
  await assertUnchanged(packagePath, packageSource);
  await writeFile(packagePath, updated, 'utf8');
  console.log('package.json schedule updated from workflow: ' + cron);
};

// 根据本次 Git 变更方向同步；两边都改且不一致时拒绝猜测。
// Infer the source from this change; never guess when both sides conflict.
const syncFromChanges = async () => {
  const config = await getReleaseConfig();
  const base = Bun.env.RELEASE_DIFF_BASE;
  const head = Bun.env.RELEASE_DIFF_HEAD;
  if (!base || !head) {
    throw new Error('RELEASE_DIFF_BASE and RELEASE_DIFF_HEAD are required.');
  }

  const pathspec = ['--', 'package.json', config.workflowPath];
  const initialPush = /^0+$/.test(base);
  let baseAvailable = false;
  if (!initialPush) {
    try {
      execFileSync('git', ['cat-file', '-e', base + '^{commit}'], {
        cwd: root,
        stdio: 'ignore',
      });
      baseAvailable = true;
    } catch {
      // Force-pushed branches may no longer contain the previous commit.
    }
  }

  // 基准提交不可用时退回检查当前提交本身，兼容 force-push。
  // If the previous commit is unavailable, inspect the current commit's diff.
  const args = initialPush
    ? [
        'diff-tree',
        '--root',
        '--no-commit-id',
        '--name-only',
        '-r',
        head,
        ...pathspec,
      ]
    : baseAvailable
      ? ['diff', '--name-only', base, head, ...pathspec]
      : ['diff-tree', '--no-commit-id', '--name-only', '-r', head, ...pathspec];

  const changed = execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
  })
    .split(/\r?\n/)
    .filter(Boolean);

  const packageChanged = changed.includes('package.json');
  const workflowChanged = changed.includes(config.workflowPath);

  if (packageChanged && workflowChanged) {
    await checkSchedule(true);
  } else if (workflowChanged) {
    await syncPackageFromWorkflow();
  } else if (packageChanged) {
    await syncWorkflowFromPackage();
  } else {
    await checkSchedule();
  }
};

// --check 只读校验；默认命令保持 JSON -> YAML，兼容原有 release:sync。
// --check is read-only; default mode stays JSON -> YAML for release:sync.
if (import.meta.main) {
  const args = Bun.argv.slice(2);
  if (args.includes('--sync-from-changes')) {
    await syncFromChanges();
  } else if (args.includes('--from-yaml')) {
    await syncPackageFromWorkflow();
  } else if (args.includes('--check')) {
    await checkSchedule();
  } else {
    await syncWorkflowFromPackage();
  }
}
