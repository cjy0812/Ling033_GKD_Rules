import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { parseDocument } from 'yaml';
import {
  encodeBadgeValue,
  renderReleaseBadges,
} from '../scripts/updateReadMeMd';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import {
  assertUnchanged,
  checkSchedule,
  parseCronExpression,
  syncStagedChanges,
  syncStagedChangesAndRefresh,
} from '../scripts/releaseTime';

const roots: string[] = [];

// Git Hook 会向子进程导出当前仓库变量；临时仓库测试必须清除这些变量。
// Git hooks export repository-local variables; fixture repositories must not inherit them.
const gitRepositoryEnvironmentKeys = [
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_COMMON_DIR',
  'GIT_PREFIX',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_SHALLOW_FILE',
  'GIT_QUARANTINE_PATH',
  'GIT_NAMESPACE',
  'GIT_CEILING_DIRECTORIES',
] as const;

let restoreTestGitEnvironment: (() => void) | undefined;

const stripGitRepositoryEnvironment = () => {
  const previous = new Map(
    gitRepositoryEnvironmentKeys.map((key) => [key, process.env[key]]),
  );
  for (const key of gitRepositoryEnvironmentKeys) delete process.env[key];

  return () => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
};

// 在单个异步操作中临时隔离 Git 环境，结束后恢复调用者环境。
// Temporarily isolate repository variables for an async operation, then restore them.
const withCleanGitRepositoryEnvironment = async <T>(
  operation: () => Promise<T>,
): Promise<T> => {
  const restore = stripGitRepositoryEnvironment();
  try {
    return await operation();
  } finally {
    restore();
  }
};

const git = (cwd: string, args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

// 模拟 Hook 在完整写入文件后、更新 Index 前被中断时留下的 Git 元数据日志。
// Create the Git metadata journal left when a Hook is interrupted after writing its complete output.
const writeRecoveryJournal = async (
  root: string,
  path: string,
  generatedSource: string,
) => {
  const indexBlob = git(root, ['rev-parse', '--verify', ':' + path]);
  const generatedBlob = execFileSync(
    'git',
    ['hash-object', '--path=' + path, '--stdin'],
    { cwd: root, encoding: 'utf8', input: generatedSource },
  ).trim();
  const gitPath = git(root, [
    'rev-parse',
    '--git-path',
    'release-schedule-hook-recovery.json',
  ]);
  const journalPath = isAbsolute(gitPath) ? gitPath : resolve(root, gitPath);
  await writeFile(
    journalPath,
    JSON.stringify(
      {
        version: 1,
        head: git(root, ['rev-parse', 'HEAD']),
        entries: [{ path, indexBlob, generatedBlob }],
      },
      null,
      2,
    ) + '\n',
  );
};

const createProject = async (options?: {
  packageHour?: number;
  workflowHour?: number;
  timezone?: string;
}) => {
  const root = await mkdtemp(join(tmpdir(), 'release-schedule-test-'));
  roots.push(root);
  await mkdir(join(root, '.github/workflows'), { recursive: true });

  const packageHour = options?.packageHour ?? 4;
  const workflowHour = options?.workflowHour ?? 4;
  const timezone = options?.timezone ?? 'Asia/Shanghai';
  const pkg = {
    gkdRelease: {
      workflowPath: '.github/workflows/build_release.yml',
      schedule: {
        minute: 0,
        hour: packageHour,
        dayOfMonth: null,
        month: null,
        dayOfWeek: null,
      },
      timezone,
    },
  };

  await writeFile(
    join(root, 'package.json'),
    JSON.stringify(pkg, null, 2) + '\n',
  );
  await writeFile(
    join(root, '.github/workflows/build_release.yml'),
    [
      'name: release',
      'on:',
      '  schedule:',
      "    - cron: '0 " + workflowHour + " * * *'",
      "      timezone: '" + timezone + "'",
      '  workflow_dispatch:',
      '',
    ].join('\n'),
  );
  await writeFile(
    join(root, 'README.md'),
    [
      '# test',
      '[![发布时间](https://img.shields.io/badge/发布时间-04%3A00-red)](package.json#gkdRelease/schedule)',
      '[![时区](https://img.shields.io/badge/时区-Asia%2FShanghai-yellow)](package.json#gkdRelease/timezone)',
      '',
    ].join('\n'),
  );

  git(root, ['init', '-b', 'main']);
  git(root, ['config', 'user.name', 'Release Schedule Tests']);
  git(root, ['config', 'user.email', 'tests@example.invalid']);
  git(root, ['add', '.']);
  git(root, ['commit', '-m', 'test: initial fixture']);
  const initial = git(root, ['rev-parse', 'HEAD']);
  return { root, initial };
};

const setPackageSchedule = async (
  root: string,
  schedule: Record<string, number | null>,
) => {
  const path = join(root, 'package.json');
  const pkg = JSON.parse(await readFile(path, 'utf8'));
  pkg.gkdRelease.schedule = schedule;
  await writeFile(path, JSON.stringify(pkg, null, 2) + '\n');
};

const setPackageTimezone = async (root: string, timezone: string) => {
  const path = join(root, 'package.json');
  const pkg = JSON.parse(await readFile(path, 'utf8'));
  pkg.gkdRelease.timezone = timezone;
  await writeFile(path, JSON.stringify(pkg, null, 2) + '\n');
};

const setPackageHour = async (root: string, hour: number) => {
  const path = join(root, 'package.json');
  const pkg = JSON.parse(await readFile(path, 'utf8'));
  pkg.gkdRelease.schedule.hour = hour;
  await writeFile(path, JSON.stringify(pkg, null, 2) + '\n');
};

const setWorkflow = async (
  root: string,
  cron: string,
  timezone = 'Asia/Shanghai',
) => {
  const path = join(root, '.github/workflows/build_release.yml');
  const source = await readFile(path, 'utf8');
  const updated = source
    .replace(/cron: '[^']*'/, "cron: '" + cron + "'")
    .replace(/timezone: '[^']*'/, "timezone: '" + timezone + "'");
  await writeFile(path, updated);
};

beforeEach(() => {
  // pre-push 环境可能设置 GIT_DIR 等变量；测试始终从临时仓库自身解析 Git。
  // pre-push may export GIT_DIR and related variables; tests must resolve Git from each fixture.
  restoreTestGitEnvironment = stripGitRepositoryEnvironment();
});

afterEach(async () => {
  try {
    await Promise.all(
      roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
    );
  } finally {
    restoreTestGitEnvironment?.();
    restoreTestGitEnvironment = undefined;
  }
});

describe('staged Git Hook synchronization', () => {
  it('syncs staged JSON schedule changes into the workflow', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);

    await syncStagedChanges(root);

    const stagedWorkflow = git(root, [
      'show',
      ':.github/workflows/build_release.yml',
    ]);
    expect(stagedWorkflow).toContain("cron: '0 5 * * *'");
    expect(
      git(root, ['diff', '--cached', '--name-only']).split(/\r?\n/),
    ).toContain('.github/workflows/build_release.yml');
  });

  it('isolates fixture Git operations from caller repository variables', async () => {
    const caller = await createProject();
    const callerHeadBefore = git(caller.root, ['rev-parse', 'HEAD']);
    const callerTreeBefore = git(caller.root, ['write-tree']);
    const callerConfigBefore = git(caller.root, [
      'config',
      '--local',
      '--list',
    ]);

    // 模拟 linked worktree / Hook 向子进程传入的仓库定位环境。
    // Simulate repository variables exported by a linked worktree hook.
    process.env.GIT_DIR = join(caller.root, '.git');
    process.env.GIT_WORK_TREE = caller.root;
    process.env.GIT_INDEX_FILE = join(caller.root, '.git/index');
    process.env.GIT_COMMON_DIR = join(caller.root, '.git');
    process.env.GIT_PREFIX = 'poisoned/';

    const fixtureWorkflow = await withCleanGitRepositoryEnvironment(
      async () => {
        const fixture = await createProject();
        await setPackageHour(fixture.root, 5);
        git(fixture.root, ['add', '--', 'package.json']);
        await syncStagedChanges(fixture.root);
        return git(fixture.root, [
          'show',
          ':.github/workflows/build_release.yml',
        ]);
      },
    );

    expect(fixtureWorkflow).toContain("cron: '0 5 * * *'");
    const callerAfter = await withCleanGitRepositoryEnvironment(async () => ({
      head: git(caller.root, ['rev-parse', 'HEAD']),
      tree: git(caller.root, ['write-tree']),
      config: git(caller.root, ['config', '--local', '--list']),
    }));
    expect(callerAfter.head).toBe(callerHeadBefore);
    expect(callerAfter.tree).toBe(callerTreeBefore);
    expect(callerAfter.config).toBe(callerConfigBefore);
  });

  it('syncs a staged workflow schedule change into package.json', async () => {
    const { root } = await createProject();
    await setWorkflow(root, '0 6 * * *', 'UTC');
    git(root, ['add', '--', '.github/workflows/build_release.yml']);

    await syncStagedChanges(root);

    const stagedPackage = JSON.parse(git(root, ['show', ':package.json']));
    expect(stagedPackage.gkdRelease.schedule.hour).toBe(6);
    expect(stagedPackage.gkdRelease.timezone).toBe('UTC');
  });

  it('accepts matching staged changes on both sides', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    await setWorkflow(root, '0 5 * * *');
    git(root, [
      'add',
      '--',
      'package.json',
      '.github/workflows/build_release.yml',
    ]);

    await expect(syncStagedChanges(root)).resolves.toBe(true);
  });

  it('accepts equivalent Cron formatting on both sides', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    await setWorkflow(root, '00  05 * * *');
    git(root, [
      'add',
      '--',
      'package.json',
      '.github/workflows/build_release.yml',
    ]);

    await expect(syncStagedChanges(root)).resolves.toBe(true);
    await expect(checkSchedule(root)).resolves.toBeUndefined();
  });

  it('rejects conflicting staged changes without choosing a side', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    await setWorkflow(root, '0 6 * * *');
    git(root, [
      'add',
      '--',
      'package.json',
      '.github/workflows/build_release.yml',
    ]);

    const packageBefore = git(root, ['show', ':package.json']);
    const workflowBefore = git(root, [
      'show',
      ':.github/workflows/build_release.yml',
    ]);
    await expect(syncStagedChanges(root)).rejects.toThrow(
      'schedules changed and conflict',
    );
    expect(git(root, ['show', ':package.json'])).toBe(packageBefore);
    expect(git(root, ['show', ':.github/workflows/build_release.yml'])).toBe(
      workflowBefore,
    );
  });

  it('skips unrelated package metadata', async () => {
    const { root } = await createProject();
    const path = join(root, 'package.json');
    const pkg = JSON.parse(await readFile(path, 'utf8'));
    pkg.name = 'unrelated-package-edit';
    pkg.scripts = { build: 'bun run build' };
    await writeFile(path, JSON.stringify(pkg, null, 2) + '\n');
    git(root, ['add', '--', 'package.json']);

    await syncStagedChanges(root);

    expect(git(root, ['diff', '--cached', '--name-only'])).toBe('package.json');
    expect(
      git(root, ['show', ':.github/workflows/build_release.yml']),
    ).toContain("cron: '0 4 * * *'");
  });

  it('respects Git-normalized line endings on checkout', async () => {
    const { root } = await createProject();
    await writeFile(
      join(root, '.gitattributes'),
      '.github/workflows/*.yml text eol=crlf\n',
    );
    git(root, ['add', '--', '.gitattributes']);
    git(root, ['commit', '-m', 'test: configure workflow line endings']);
    git(root, [
      'checkout-index',
      '--force',
      '--',
      '.github/workflows/build_release.yml',
    ]);

    const workflowPath = join(root, '.github/workflows/build_release.yml');
    const workflow = await readFile(workflowPath, 'utf8');
    await writeFile(workflowPath, workflow.replace(/\r?\n/g, '\r\n'));
    expect(await readFile(workflowPath, 'utf8')).toContain('\r\n');

    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);
    await expect(syncStagedChanges(root)).resolves.toBe(true);

    // 同步后验证实际暂存结果，而不只验证函数没有抛错。
    // Assert the staged output, not merely that synchronization did not throw.
    const stagedWorkflow = git(root, [
      'show',
      ':.github/workflows/build_release.yml',
    ]);
    expect(stagedWorkflow).toContain("cron: '0 5 * * *'");
    expect(
      git(root, ['diff', '--cached', '--name-only']).split(/\r?\n/),
    ).toContain('.github/workflows/build_release.yml');
  });

  it('protects unstaged edits in the synchronization target', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);

    const workflowPath = join(root, '.github/workflows/build_release.yml');
    const workflow = await readFile(workflowPath, 'utf8');
    await writeFile(workflowPath, workflow + '# keep this unstaged edit\n');

    await expect(syncStagedChanges(root)).rejects.toThrow(
      'Target file has unstaged edits',
    );
    expect(await readFile(workflowPath, 'utf8')).toBe(
      workflow + '# keep this unstaged edit\n',
    );
  });

  it('protects unstaged package.json edits during workflow-to-JSON sync', async () => {
    const { root } = await createProject();
    await setWorkflow(root, '0 6 * * *', 'UTC');
    git(root, ['add', '--', '.github/workflows/build_release.yml']);

    const packagePath = join(root, 'package.json');
    const stagedPackageBefore = git(root, ['show', ':package.json']);
    const packageSource = await readFile(packagePath, 'utf8');
    const unstagedPackage = JSON.parse(packageSource);
    unstagedPackage.localNote = 'keep this unstaged edit';
    await writeFile(
      packagePath,
      JSON.stringify(unstagedPackage, null, 2) + '\n',
    );

    await expect(syncStagedChanges(root)).rejects.toThrow(
      'Target file has unstaged edits',
    );
    expect(await readFile(packagePath, 'utf8')).toContain(
      'keep this unstaged edit',
    );
    expect(git(root, ['show', ':package.json'])).toBe(stagedPackageBefore);
  });
});

describe('Cron normalization', () => {
  it('normalizes leading zeros and repeated whitespace', () => {
    expect(parseCronExpression('  00   04 *  *  *  ').normalized).toBe(
      '0 4 * * *',
    );
  });

  it('accepts each field boundary and rejects adjacent out-of-range values', () => {
    const fields = [
      { name: 'minute', min: 0, max: 59 },
      { name: 'hour', min: 0, max: 23 },
      { name: 'dayOfMonth', min: 1, max: 31 },
      { name: 'month', min: 1, max: 12 },
      { name: 'dayOfWeek', min: 0, max: 6 },
    ];

    for (const [index, field] of fields.entries()) {
      for (const value of [field.min, field.max]) {
        const cron = fields
          .map((_, fieldIndex) => (fieldIndex === index ? String(value) : '*'))
          .join(' ');
        expect(parseCronExpression(cron).schedule[field.name]).toBe(value);
      }

      for (const value of [field.min - 1, field.max + 1]) {
        const cron = fields
          .map((_, fieldIndex) => (fieldIndex === index ? String(value) : '*'))
          .join(' ');
        expect(() => parseCronExpression(cron)).toThrow();
      }
    }
  });
});

describe('read-only schedule validation', () => {
  it('detects committed JSON and workflow schedule drift', async () => {
    const { root } = await createProject({ packageHour: 4, workflowHour: 3 });
    await expect(checkSchedule(root)).rejects.toThrow('configuration mismatch');
  });

  const invalidWorkflowCases = [
    {
      name: 'invalid YAML syntax',
      source: ['name: release', 'on: ['].join('\n'),
      invalidYaml: true,
      expectedError: '',
    },
    {
      name: 'missing on.schedule',
      source: ['name: release', 'on:', '  workflow_dispatch:'].join('\n'),
      invalidYaml: false,
      expectedError: 'Expected exactly one item in workflow on.schedule.',
    },
    {
      name: 'empty schedule sequence',
      source: ['name: release', 'on:', '  schedule: []'].join('\n'),
      invalidYaml: false,
      expectedError: 'Expected exactly one item in workflow on.schedule.',
    },
    {
      name: 'multiple schedule entries',
      source: [
        'name: release',
        'on:',
        '  schedule:',
        '    - cron: "0 4 * * *"',
        '    - cron: "0 5 * * *"',
      ].join('\n'),
      invalidYaml: false,
      expectedError: 'Expected exactly one item in workflow on.schedule.',
    },
    {
      name: 'schedule entry that is not a mapping',
      source: ['name: release', 'on:', '  schedule:', '    - "not-a-map"'].join(
        '\n',
      ),
      invalidYaml: false,
      expectedError: 'Expected exactly one item in workflow on.schedule.',
    },
    {
      name: 'cron value that is not a string',
      source: ['name: release', 'on:', '  schedule:', '    - cron: 4'].join(
        '\n',
      ),
      invalidYaml: false,
      expectedError: 'Workflow schedule cron must be a string.',
    },
  ];

  for (const testCase of invalidWorkflowCases) {
    it('rejects workflow with ' + testCase.name, async () => {
      const { root } = await createProject();
      await writeFile(
        join(root, '.github/workflows/build_release.yml'),
        testCase.source + '\n',
      );

      if (testCase.invalidYaml) {
        // 确认输入本身确实是语法错误，而不是缺少 schedule 的合法 YAML。
        // Verify the fixture is syntactically invalid YAML, not merely missing schedule.
        expect(parseDocument(testCase.source).errors.length).toBeGreaterThan(0);
        await expect(checkSchedule(root)).rejects.toThrow();
        return;
      }

      await expect(checkSchedule(root)).rejects.toThrow(testCase.expectedError);
    });
  }

  it('rejects invalid staged Cron and timezone', async () => {
    const { root } = await createProject();
    await setWorkflow(root, '*/5 * * * *');
    git(root, ['add', '--', '.github/workflows/build_release.yml']);
    await expect(syncStagedChanges(root)).rejects.toThrow(
      'Unsupported workflow cron',
    );

    await setWorkflow(root, '0 4 * * *', 'Mars/Phobos');
    git(root, ['add', '--', '.github/workflows/build_release.yml']);
    await expect(syncStagedChanges(root)).rejects.toThrow(
      'Invalid release timezone',
    );
  });

  it('recovers from an invalid historical JSON schedule using a valid staged package', async () => {
    const { root } = await createProject();
    await setPackageSchedule(root, {
      minute: 0,
      hour: 99,
      dayOfMonth: null,
      month: null,
      dayOfWeek: null,
    });
    git(root, ['add', '--', 'package.json']);
    git(root, ['commit', '-m', 'test: record invalid historical schedule']);

    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);
    await expect(syncStagedChanges(root)).resolves.toBe(true);
    expect(
      git(root, ['show', ':.github/workflows/build_release.yml']),
    ).toContain("cron: '0 5 * * *'");
  });

  it('rejects workflowPath migration while recovering an invalid historical schedule', async () => {
    const { root } = await createProject();
    const originalWorkflow = await readFile(
      join(root, '.github/workflows/build_release.yml'),
      'utf8',
    );
    const alternatePath = join(root, '.github/workflows/alternate_release.yml');
    await writeFile(alternatePath, originalWorkflow);
    git(root, ['add', '--', '.github/workflows/alternate_release.yml']);
    git(root, ['commit', '-m', 'test: add alternate release workflow']);

    await setPackageSchedule(root, {
      minute: 0,
      hour: 99,
      dayOfMonth: null,
      month: null,
      dayOfWeek: null,
    });
    git(root, ['add', '--', 'package.json']);
    git(root, ['commit', '-m', 'test: record invalid historical schedule']);

    const packagePath = join(root, 'package.json');
    const pkg = JSON.parse(await readFile(packagePath, 'utf8'));
    pkg.gkdRelease.workflowPath = '.github/workflows/alternate_release.yml';
    pkg.gkdRelease.schedule.hour = 5;
    await writeFile(packagePath, JSON.stringify(pkg, null, 2) + '\n');
    git(root, ['add', '--', 'package.json']);

    const stagedAlternateBefore = git(root, [
      'show',
      ':.github/workflows/alternate_release.yml',
    ]);
    const worktreeAlternateBefore = await readFile(alternatePath, 'utf8');

    await expect(syncStagedChanges(root)).rejects.toThrow(
      'separate manual migration',
    );
    expect(
      git(root, ['show', ':.github/workflows/alternate_release.yml']),
    ).toBe(stagedAlternateBefore);
    expect(await readFile(alternatePath, 'utf8')).toBe(worktreeAlternateBefore);
  });

  it('recovers from an invalid historical JSON timezone using a valid staged package', async () => {
    const { root } = await createProject();
    await setPackageTimezone(root, 'Mars/Phobos');
    git(root, ['add', '--', 'package.json']);
    git(root, ['commit', '-m', 'test: record invalid historical timezone']);

    await setPackageTimezone(root, 'UTC');
    git(root, ['add', '--', 'package.json']);
    await expect(syncStagedChanges(root)).resolves.toBe(true);
    expect(
      git(root, ['show', ':.github/workflows/build_release.yml']),
    ).toContain("timezone: 'UTC'");
  });

  it('recovers from an unsupported historical workflow Cron', async () => {
    const { root } = await createProject();
    await setWorkflow(root, '*/5 * * * *');
    git(root, ['add', '--', '.github/workflows/build_release.yml']);
    git(root, ['commit', '-m', 'test: record unsupported historical Cron']);

    await setWorkflow(root, '0 6 * * *', 'UTC');
    git(root, ['add', '--', '.github/workflows/build_release.yml']);
    await expect(syncStagedChanges(root)).resolves.toBe(true);
    const stagedPackage = JSON.parse(git(root, ['show', ':package.json']));
    expect(stagedPackage.gkdRelease.schedule.hour).toBe(6);
    expect(stagedPackage.gkdRelease.timezone).toBe('UTC');
  });

  it('recovers from an invalid historical workflow structure', async () => {
    const { root } = await createProject();
    const workflowPath = join(root, '.github/workflows/build_release.yml');
    await writeFile(
      workflowPath,
      ['name: release', 'on:', '  schedule: []', ''].join('\n'),
    );
    git(root, ['add', '--', '.github/workflows/build_release.yml']);
    git(root, ['commit', '-m', 'test: record invalid historical workflow']);

    await writeFile(
      workflowPath,
      [
        'name: release',
        'on:',
        '  schedule:',
        "    - cron: '0 6 * * *'",
        "      timezone: 'UTC'",
        '  workflow_dispatch:',
        '',
      ].join('\n'),
    );
    git(root, ['add', '--', '.github/workflows/build_release.yml']);
    await expect(syncStagedChanges(root)).resolves.toBe(true);
    const stagedPackage = JSON.parse(git(root, ['show', ':package.json']));
    expect(stagedPackage.gkdRelease.schedule.hour).toBe(6);
    expect(stagedPackage.gkdRelease.timezone).toBe('UTC');
  });

  it('rejects offset-only timezones and accepts named IANA zones', async () => {
    for (const timezone of ['+01:00', '+01', '+0100', '-05']) {
      const { root: invalidPackageRoot } = await createProject({ timezone });
      await expect(checkSchedule(invalidPackageRoot)).rejects.toThrow(
        'Invalid release timezone',
      );

      const { root: invalidWorkflowRoot } = await createProject();
      await setWorkflow(invalidWorkflowRoot, '0 4 * * *', timezone);
      git(invalidWorkflowRoot, [
        'add',
        '--',
        '.github/workflows/build_release.yml',
      ]);
      await expect(syncStagedChanges(invalidWorkflowRoot)).rejects.toThrow(
        'Invalid release timezone',
      );
    }

    const { root: validPackageRoot } = await createProject({
      timezone: 'Etc/GMT-1',
    });
    await expect(checkSchedule(validPackageRoot)).resolves.toBeUndefined();
  });

  it('skips unrelated staged files without changing schedules', async () => {
    const { root } = await createProject();
    await writeFile(join(root, 'README.md'), '# unrelated staged edit\n');
    git(root, ['add', '--', 'README.md']);

    await expect(syncStagedChanges(root)).resolves.toBe(false);

    expect(git(root, ['diff', '--cached', '--name-only'])).toBe('README.md');
  });

  it('skips unrelated staged files before validation', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 99);
    git(root, ['add', '--', 'package.json']);
    git(root, ['commit', '-m', 'test: commit invalid schedule fixture']);

    await writeFile(join(root, 'README.md'), '# unrelated change\n');
    git(root, ['add', '--', 'README.md']);

    await expect(syncStagedChanges(root)).resolves.toBe(false);
  });

  it('rejects writes after the source snapshot changes', async () => {
    const { root } = await createProject();
    const path = join(root, 'package.json');
    const original = await readFile(path, 'utf8');
    await writeFile(path, original + ' ');
    await expect(assertUnchanged(path, original)).rejects.toThrow(
      'refusing to overwrite',
    );
  });
});

describe('README badge URL encoding', () => {
  it('encodes Cron whitespace and special path characters', () => {
    expect(encodeBadgeValue('0 * * * *')).toBe('0%20*%20*%20*%20*');
  });

  it('escapes timezone hyphens for Shields badge messages', () => {
    expect(encodeBadgeValue('America/Port-au-Prince')).toBe(
      'America%2FPort--au--Prince',
    );
  });
});

describe('README Schedule badge refresh', () => {
  it('refreshes badges after a staged JSON-only schedule change', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);

    await syncStagedChangesAndRefresh(root);

    const readme = await readFile(join(root, 'README.md'), 'utf8');
    expect(readme).toContain('发布时间-05%3A00-red');
    expect(readme).toContain('时区-Asia%2FShanghai-yellow');
    expect(
      git(root, ['diff', '--cached', '--name-only']).split(/\r?\n/),
    ).toContain('README.md');
    expect(git(root, ['show', ':README.md'])).toBe(readme.trimEnd());
  });

  it('refreshes badges after a staged Workflow-only schedule change', async () => {
    const { root } = await createProject();
    await setWorkflow(root, '0 6 * * *', 'UTC');
    git(root, ['add', '--', '.github/workflows/build_release.yml']);

    await syncStagedChangesAndRefresh(root);

    const readme = await readFile(join(root, 'README.md'), 'utf8');
    expect(readme).toContain('发布时间-06%3A00-red');
    expect(readme).toContain('时区-UTC-yellow');
    expect(
      JSON.parse(git(root, ['show', ':package.json'])).gkdRelease.schedule.hour,
    ).toBe(6);
    expect(
      git(root, ['diff', '--cached', '--name-only']).split(/\r?\n/),
    ).toContain('README.md');
  });

  it('does not touch README for unrelated staged package fields', async () => {
    const { root } = await createProject();
    const packagePath = join(root, 'package.json');
    const pkg = JSON.parse(await readFile(packagePath, 'utf8'));
    pkg.description = 'unrelated';
    await writeFile(packagePath, JSON.stringify(pkg, null, 2) + '\n');
    git(root, ['add', '--', 'package.json']);
    const readmeBefore = await readFile(join(root, 'README.md'), 'utf8');

    await expect(syncStagedChangesAndRefresh(root)).resolves.toBe(false);

    expect(await readFile(join(root, 'README.md'), 'utf8')).toBe(readmeBefore);
    expect(git(root, ['diff', '--cached', '--name-only'])).toBe('package.json');
  });

  it('rejects an unstaged README badge that only matches the staged schedule', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);

    const readmePath = join(root, 'README.md');
    const readme = await readFile(readmePath, 'utf8');
    const matchingUnstagedReadme = readme.replace(
      '发布时间-04%3A00-red',
      '发布时间-05%3A00-red',
    );
    await writeFile(readmePath, matchingUnstagedReadme);

    await expect(syncStagedChangesAndRefresh(root)).rejects.toThrow(
      'unstaged edits',
    );
    expect(await readFile(readmePath, 'utf8')).toBe(matchingUnstagedReadme);
    expect(git(root, ['show', ':README.md'])).toContain('发布时间-04%3A00-red');
  });

  it('allows unrelated unstaged README edits when index badges already match', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);

    const readmePath = join(root, 'README.md');
    const readme = await readFile(readmePath, 'utf8');
    const matchingReadme = readme.replace(
      '发布时间-04%3A00-red',
      '发布时间-05%3A00-red',
    );
    await writeFile(readmePath, matchingReadme);
    git(root, ['add', '--', 'README.md']);
    await writeFile(readmePath, matchingReadme + '\nmanual note\n');

    await expect(syncStagedChangesAndRefresh(root)).resolves.toBe(true);
    expect(await readFile(readmePath, 'utf8')).toContain('manual note');
    expect(git(root, ['show', ':README.md'])).toContain('发布时间-05%3A00-red');
    expect(git(root, ['diff', '--', 'README.md'])).not.toBe('');
  });

  it('recovers an unstaged generated workflow after an interrupted Hook run', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);

    // Simulate the complete counterpart write succeeding before its index update.
    // 模拟 Hook 已写完生成文件、但尚未更新 Index 时中断。
    await setWorkflow(root, '0 5 * * *');
    const workflowPath = '.github/workflows/build_release.yml';
    const generatedWorkflow = await readFile(join(root, workflowPath), 'utf8');
    await writeRecoveryJournal(root, workflowPath, generatedWorkflow);

    await expect(syncStagedChangesAndRefresh(root)).resolves.toBe(true);
    expect(git(root, ['show', ':.github/workflows/build_release.yml'])).toBe(
      generatedWorkflow.trimEnd(),
    );
    expect(
      git(root, ['diff', '--', '.github/workflows/build_release.yml']),
    ).toBe('');
    expect(git(root, ['show', ':README.md'])).toContain('发布时间-05%3A00-red');
  });

  it('does not trust a recovery journal after HEAD advances', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);

    await setWorkflow(root, '0 5 * * *');
    const workflowPath = '.github/workflows/build_release.yml';
    const generatedWorkflow = await readFile(join(root, workflowPath), 'utf8');
    await writeRecoveryJournal(root, workflowPath, generatedWorkflow);

    await writeFile(join(root, 'notes.txt'), 'unrelated commit\n');
    git(root, ['add', '--', 'notes.txt']);
    git(root, [
      'commit',
      '--only',
      '-m',
      'test: advance HEAD independently',
      '--',
      'notes.txt',
    ]);

    await expect(syncStagedChangesAndRefresh(root)).rejects.toThrow(
      'Target file has unstaged edits',
    );
    expect(
      git(root, ['show', ':' + workflowPath]),
    ).toContain("cron: '0 4 * * *'");
    expect(await readFile(join(root, workflowPath), 'utf8')).toBe(
      generatedWorkflow,
    );
  });

  it('recovers an unstaged generated README after an interrupted Hook run', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);

    // Simulate README rendering completing before the Hook stages the generated blob.
    // 模拟 README 已生成、但 Hook 尚未暂存时中断。
    const readmePath = join(root, 'README.md');
    const originalReadme = await readFile(readmePath, 'utf8');
    const generatedReadme = originalReadme.replace(
      '发布时间-04%3A00-red',
      '发布时间-05%3A00-red',
    );
    await writeFile(readmePath, generatedReadme);
    await writeRecoveryJournal(root, 'README.md', generatedReadme);

    await expect(syncStagedChangesAndRefresh(root)).resolves.toBe(true);
    expect(git(root, ['show', ':README.md'])).toBe(generatedReadme.trimEnd());
    expect(git(root, ['diff', '--', 'README.md'])).toBe('');
  });

  it('refuses to overwrite unstaged README edits when a schedule changes', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);
    const workflowPath = join(root, '.github/workflows/build_release.yml');
    const stagedWorkflowBefore = git(root, [
      'show',
      ':.github/workflows/build_release.yml',
    ]);
    const worktreeWorkflowBefore = await readFile(workflowPath, 'utf8');
    const readmePath = join(root, 'README.md');
    await writeFile(
      readmePath,
      (await readFile(readmePath, 'utf8')) + '\nmanual edit\n',
    );
    const readmeBefore = await readFile(readmePath, 'utf8');

    await expect(syncStagedChangesAndRefresh(root)).rejects.toThrow(
      'unstaged edits',
    );

    expect(await readFile(readmePath, 'utf8')).toBe(readmeBefore);
    expect(git(root, ['diff', '--', 'README.md'])).not.toBe('');
    expect(git(root, ['show', ':.github/workflows/build_release.yml'])).toBe(
      stagedWorkflowBefore,
    );
    expect(await readFile(workflowPath, 'utf8')).toBe(worktreeWorkflowBefore);
  });

  it('renders only the two Schedule badge values', () => {
    const source = [
      '# README',
      '[![发布时间](https://img.shields.io/badge/发布时间-04%3A00-red)](package.json#gkdRelease/schedule)',
      '[![时区](https://img.shields.io/badge/时区-Asia%2FShanghai-yellow)](package.json#gkdRelease/timezone)',
      'unrelated content',
      '',
    ].join('\n');
    const config = {
      minute: 30,
      hour: 7,
      cron: '30 7 * * *',
      timezone: 'America/Port-au-Prince',
    } as Parameters<typeof renderReleaseBadges>[1];
    const updated = renderReleaseBadges(source, config);

    expect(updated).toContain('发布时间-07%3A30-red');
    expect(updated).toContain('时区-America%2FPort--au--Prince-yellow');
    expect(updated).toContain('unrelated content');
  });
});
