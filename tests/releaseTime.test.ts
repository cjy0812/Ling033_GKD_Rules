import { afterEach, describe, expect, it } from 'bun:test';
import { parseDocument } from 'yaml';
import {
  encodeBadgeValue,
  renderReleaseBadges,
} from '../scripts/updateReadMeMd';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  assertUnchanged,
  checkSchedule,
  parseCronExpression,
  syncStagedChanges,
  syncStagedChangesAndRefresh,
} from '../scripts/releaseTime';

const roots: string[] = [];

const git = (cwd: string, args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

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

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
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

  it('refuses to overwrite unstaged README edits when a schedule changes', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);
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
