import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isMap, isSeq, parseDocument } from 'yaml';

const root = resolve(import.meta.dir, '..');

// 从 package.json 读取配置，并生成 GitHub Actions 的 Cron。
// Read package.json and build the GitHub Actions cron expression.
export const getReleaseConfig = async () => {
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

  const pkg = await Bun.file(resolve(root, 'package.json')).json();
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
    ['dayOfWeek', 0, 6], // 星期日-六
  ] as const;

  // null 表示不限制该字段，即 Cron 的 *。
  // null means no restriction, represented by * in cron.
  const cron = fields
    .map(([name, min, max]) => {
      const value = schedule[name];
      if (value === null) return '*';
      if (!Number.isInteger(value) || value < min || value > max) {
        throw new Error(`Invalid gkdRelease.schedule.${name}: ${value}`);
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
  if (timezone !== null) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(0);
    } catch {
      throw new Error(`Invalid gkdRelease.timezone: ${timezone}`);
    }
  }

  return {
    workflowPath,
    workflowFile: resolve(root, workflowPath),
    cron,
    minute: schedule.minute,
    hour: schedule.hour,
    timezone,
  };
};

// README 徽章显示固定时间；复杂 Cron 则直接显示表达式。
// Show a clock time for fixed schedules, otherwise show the cron expression.
export const formatReleaseTime = (
  config: Awaited<ReturnType<typeof getReleaseConfig>>,
) =>
  typeof config.hour === 'number' && typeof config.minute === 'number'
    ? `${String(config.hour).padStart(2, '0')}:${String(config.minute).padStart(2, '0')}`
    : config.cron;

// 解析唯一的 schedule 项，避免同步和检查逻辑各自解析 YAML。
// Parse the single schedule entry for both sync and check modes.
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

// --check 只读校验；默认模式才会把 package.json 同步到 YAML。
// --check validates without writing; default mode syncs YAML from package.json.
if (import.meta.main) {
  const config = await getReleaseConfig();
  const { source, document, item } = await readWorkflowSchedule(
    config.workflowFile,
  );
  const actualCron = item.get('cron') ?? null;
  const actualTimezone = item.get('timezone') ?? null;

  if (Bun.argv.includes('--check')) {
    if (
      actualCron !== config.cron ||
      actualTimezone !== config.timezone
    ) {
      throw new Error(
        [
          'Release schedule configuration mismatch!',
          '',
          'Expected:',
          `  cron: ${config.cron}`,
          `  timezone: ${config.timezone ?? '(not set)'}`,
          '',
          'Actual:',
          `  cron: ${actualCron ?? '(not set)'}`,
          `  timezone: ${actualTimezone ?? '(not set)'}`,
          '',
          'Source of truth: package.json#gkdRelease',
          'Run: bun run release:sync',
        ].join('\n'),
      );
    }

    console.log('Release schedule is in sync.');
  } else {
    // 仅修改受配置管理的两个字段，不重写其他 Workflow 配置。
    // Change only the two managed fields, leaving the rest of the workflow intact.
    item.set('cron', config.cron);
    if (config.timezone === null) item.delete('timezone');
    else item.set('timezone', config.timezone);

    const updated = document.toString();
    if (updated !== source) {
      await writeFile(config.workflowFile, updated, 'utf8');
      console.log(
        `Release schedule updated: ${config.cron} (${config.timezone ?? 'UTC'})`,
      );
    } else {
      console.log('Release schedule is already up to date.');
    }
  }
}
