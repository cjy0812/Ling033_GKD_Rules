import { afterEach, describe, expect, it } from 'bun:test';
import { encodeBadgeValue } from './updateReadMeMd';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  assertUnchanged,
  checkSchedule,
  getChangedFiles,
  parseCronExpression,
  syncFromChanges,
  syncStagedChanges,
} from './releaseTime';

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
  await writeFile(join(root, 'README.md'), '# test\n');

  git(root, ['init', '-b', 'main']);
  git(root, ['config', 'user.name', 'Release Schedule Tests']);
  git(root, ['config', 'user.email', 'tests@example.invalid']);
  git(root, ['add', '.']);
  git(root, ['commit', '-m', 'test: initial fixture']);
  const initial = git(root, ['rev-parse', 'HEAD']);
  return { root, initial };
};

const commit = (root: string, message: string) => {
  git(root, ['add', '.']);
  git(root, ['commit', '-m', message]);
  return git(root, ['rev-parse', 'HEAD']);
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

const pushEnv = (base: string, head: string) => ({
  RELEASE_DIFF_BASE: base,
  RELEASE_DIFF_HEAD: head,
  RELEASE_DIFF_MODE: 'push' as const,
});

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

describe('staged Git Hook synchronization', () => {
  it('syncs only a staged gkdRelease schedule change into the workflow', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);

    await syncStagedChanges(root);

    const stagedWorkflow = git(root, ['show', ':.github/workflows/build_release.yml']);
    expect(stagedWorkflow).toContain("cron: '0 5 * * *'");
    expect(git(root, ['diff', '--cached', '--name-only']).split(/\r?\n/)).toContain(
      '.github/workflows/build_release.yml',
    );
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
    git(root, ['add', '--', 'package.json', '.github/workflows/build_release.yml']);

    await expect(syncStagedChanges(root)).resolves.toBeUndefined();
  });

  it('rejects conflicting staged changes without choosing a side', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    await setWorkflow(root, '0 6 * * *');
    git(root, ['add', '--', 'package.json', '.github/workflows/build_release.yml']);

    const packageBefore = git(root, ['show', ':package.json']);
    const workflowBefore = git(root, ['show', ':.github/workflows/build_release.yml']);
    await expect(syncStagedChanges(root)).rejects.toThrow('schedules changed and conflict');
    expect(git(root, ['show', ':package.json'])).toBe(packageBefore);
    expect(git(root, ['show', ':.github/workflows/build_release.yml'])).toBe(
      workflowBefore,
    );
  });

  it('skips package.json changes outside gkdRelease schedule values', async () => {
    const { root } = await createProject();
    const path = join(root, 'package.json');
    const pkg = JSON.parse(await readFile(path, 'utf8'));
    pkg.name = 'unrelated-package-edit';
    pkg.scripts = { build: 'bun run build' };
    await writeFile(path, JSON.stringify(pkg, null, 2) + '\n');
    git(root, ['add', '--', 'package.json']);

    await syncStagedChanges(root);

    expect(git(root, ['diff', '--cached', '--name-only'])).toBe('package.json');
    expect(git(root, ['show', ':.github/workflows/build_release.yml'])).toContain(
      "cron: '0 4 * * *'",
    );
  });

  it('refuses to overwrite unstaged edits in the synchronization target', async () => {
    const { root } = await createProject();
    await setPackageHour(root, 5);
    git(root, ['add', '--', 'package.json']);

    const workflowPath = join(root, '.github/workflows/build_release.yml');
    const workflow = await readFile(workflowPath, 'utf8');
    await writeFile(workflowPath, workflow + '# keep this unstaged edit\n');

    await expect(syncStagedChanges(root)).rejects.toThrow('Target file has unstaged edits');
    expect(await readFile(workflowPath, 'utf8')).toBe(
      workflow + '# keep this unstaged edit\n',
    );
  });
});

describe('Cron normalization', () => {
  it('normalizes leading zeros and repeated whitespace', () => {
    expect(parseCronExpression('  00   04 *  *  *  ').normalized).toBe(
      '0 4 * * *',
    );
  });

  it('rejects ranges, lists, steps, and out-of-range values', () => {
    expect(() => parseCronExpression('*/5 * * * *')).toThrow();
    expect(() => parseCronExpression('1-5 * * * *')).toThrow();
    expect(() => parseCronExpression('1,3,5 * * * *')).toThrow();
    expect(() => parseCronExpression('60 4 * * *')).toThrow();
  });
});

describe('bidirectional synchronization', () => {
  it('syncs JSON-only changes into the workflow', async () => {
    const { root, initial } = await createProject();
    await setPackageHour(root, 5);
    const head = commit(root, 'test: change package schedule');

    await syncFromChanges(root, pushEnv(initial, head));

    const workflow = await readFile(
      join(root, '.github/workflows/build_release.yml'),
      'utf8',
    );
    expect(workflow).toContain("cron: '0 5 * * *'");
  });

  it('accepts equivalent non-canonical Cron formatting after YAML-only sync', async () => {
    const { root, initial } = await createProject();
    await setWorkflow(root, '00  04 * * *');
    const head = commit(root, 'test: use equivalent Cron formatting');

    await syncFromChanges(root, pushEnv(initial, head));
    await expect(checkSchedule(root)).resolves.toBeUndefined();
  });

  it('syncs YAML-only changes into package.json', async () => {
    const { root, initial } = await createProject();
    await setWorkflow(root, '0 6 * * *', 'UTC');
    const head = commit(root, 'test: change workflow schedule');

    await syncFromChanges(root, pushEnv(initial, head));

    const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
    expect(pkg.gkdRelease.schedule.hour).toBe(6);
    expect(pkg.gkdRelease.timezone).toBe('UTC');
  });

  it('accepts matching edits to both sides', async () => {
    const { root, initial } = await createProject();
    await setPackageHour(root, 5);
    await setWorkflow(root, '0 5 * * *');
    const head = commit(root, 'test: update both sides consistently');

    await expect(
      syncFromChanges(root, pushEnv(initial, head)),
    ).resolves.toBeUndefined();
  });

  it('rejects conflicting edits without overwriting either side', async () => {
    const { root, initial } = await createProject();
    await setPackageHour(root, 5);
    await setWorkflow(root, '0 6 * * *');
    const head = commit(root, 'test: create conflicting edits');
    const packageBefore = await readFile(join(root, 'package.json'), 'utf8');
    const workflowBefore = await readFile(
      join(root, '.github/workflows/build_release.yml'),
      'utf8',
    );

    await expect(syncFromChanges(root, pushEnv(initial, head))).rejects.toThrow(
      'schedules conflict',
    );
    expect(await readFile(join(root, 'package.json'), 'utf8')).toBe(
      packageBefore,
    );
    expect(
      await readFile(join(root, '.github/workflows/build_release.yml'), 'utf8'),
    ).toBe(workflowBefore);
  });

  it('detects drift when neither config file changed in the push', async () => {
    const { root, initial } = await createProject({
      packageHour: 4,
      workflowHour: 3,
    });
    await writeFile(join(root, 'README.md'), '# unrelated change\n');
    const head = commit(root, 'docs: unrelated change');

    await expect(syncFromChanges(root, pushEnv(initial, head))).rejects.toThrow(
      'configuration mismatch',
    );
  });

  it('rejects unsupported Cron and invalid timezone without changing JSON', async () => {
    const { root, initial } = await createProject();
    await setWorkflow(root, '*/5 * * * *');
    const head = commit(root, 'test: unsupported Cron');

    const packageBefore = await readFile(join(root, 'package.json'), 'utf8');
    await expect(syncFromChanges(root, pushEnv(initial, head))).rejects.toThrow(
      'Unsupported workflow cron',
    );
    expect(await readFile(join(root, 'package.json'), 'utf8')).toBe(
      packageBefore,
    );

    const nextBase = git(root, ['rev-parse', 'HEAD']);
    await setWorkflow(root, '0 4 * * *', 'Mars/Phobos');
    const nextHead = commit(root, 'test: invalid timezone');
    await expect(
      syncFromChanges(root, pushEnv(nextBase, nextHead)),
    ).rejects.toThrow('Invalid release timezone');
    expect(await readFile(join(root, 'package.json'), 'utf8')).toBe(
      packageBefore,
    );
  });

  it('refuses to overwrite a file changed after its snapshot was read', async () => {
    const { root } = await createProject();
    const path = join(root, 'package.json');
    const original = await readFile(path, 'utf8');
    await writeFile(path, original + ' ');
    await expect(assertUnchanged(path, original)).rejects.toThrow(
      'refusing to overwrite',
    );
  });
});

describe('Git change range detection', () => {
  it('detects an earlier config commit on a first multi-commit push', async () => {
    const { root, initial } = await createProject();
    await setPackageHour(root, 5);
    const packageCommit = commit(root, 'test: change package schedule');
    await writeFile(join(root, 'README.md'), '# later unrelated change\n');
    const head = commit(root, 'docs: change README');

    const eventPath = join(root, 'push-event.json');
    await writeFile(
      eventPath,
      JSON.stringify({
        after: head,
        size: 3,
        // 顺序故意打乱，验证实现不依赖 webhook 数组顺序。
        commits: [head, initial, packageCommit].map((id) => ({ id })),
      }),
    );

    await syncFromChanges(root, {
      RELEASE_DIFF_BASE: '0'.repeat(40),
      RELEASE_DIFF_HEAD: head,
      RELEASE_DIFF_MODE: 'push',
      GITHUB_EVENT_PATH: eventPath,
    });

    const workflow = await readFile(
      join(root, '.github/workflows/build_release.yml'),
      'utf8',
    );
    expect(workflow).toContain("cron: '0 5 * * *'");
  });

  it('includes earlier config commits in a normal multi-commit push', async () => {
    const { root, initial } = await createProject();
    await setPackageHour(root, 5);
    commit(root, 'test: earlier package schedule change');
    await writeFile(join(root, 'README.md'), '# later documentation change\\n');
    const head = commit(root, 'docs: later README change');

    await syncFromChanges(root, pushEnv(initial, head));

    const workflow = await readFile(
      join(root, '.github/workflows/build_release.yml'),
      'utf8',
    );
    expect(workflow).toContain("cron: '0 5 * * *'");
  });

  it('includes commits pushed after a queued first-push event', async () => {
    const { root, initial } = await createProject();
    await setPackageHour(root, 5);
    const firstPushHead = commit(root, 'test: initial package schedule change');

    const eventPath = join(root, 'queued-push-event.json');
    await writeFile(
      eventPath,
      JSON.stringify({
        after: firstPushHead,
        size: 2,
        commits: [initial, firstPushHead].map((id) => ({ id })),
      }),
    );

    // 模拟该 run 排队期间，后续 push 只修改 README。
    // Simulate a later README-only push while the first-push run is queued.
    await writeFile(join(root, 'README.md'), '# later queued change\\n');
    const latestHead = commit(root, 'docs: queued README change');

    await syncFromChanges(root, {
      RELEASE_DIFF_BASE: '0'.repeat(40),
      RELEASE_DIFF_HEAD: latestHead,
      RELEASE_DIFF_MODE: 'push',
      GITHUB_EVENT_PATH: eventPath,
    });

    const workflow = await readFile(
      join(root, '.github/workflows/build_release.yml'),
      'utf8',
    );
    expect(workflow).toContain("cron: '0 5 * * *'");
  });

  it('fails closed when the push base is missing or not an ancestor', async () => {
    const { root, initial } = await createProject();
    await writeFile(join(root, 'README.md'), '# normal change\n');
    const head = commit(root, 'docs: normal change');

    await expect(
      getChangedFiles(root, '.github/workflows/build_release.yml', {
        RELEASE_DIFF_BASE: '1'.repeat(40),
        RELEASE_DIFF_HEAD: head,
        RELEASE_DIFF_MODE: 'push',
      }),
    ).rejects.toThrow('unavailable');

    git(root, ['checkout', '--orphan', 'unrelated']);
    git(root, ['rm', '-rf', '.']);
    await writeFile(join(root, 'README.md'), '# unrelated history\n');
    const unrelatedHead = commit(root, 'test: unrelated history');

    await expect(
      getChangedFiles(root, '.github/workflows/build_release.yml', {
        RELEASE_DIFF_BASE: initial,
        RELEASE_DIFF_HEAD: unrelatedHead,
        RELEASE_DIFF_MODE: 'push',
      }),
    ).rejects.toThrow('force-push or missing history');
  });

  it('uses merge-base for PR changes and excludes base-only commits', async () => {
    const { root, initial } = await createProject();
    git(root, ['checkout', '-b', 'feature']);
    await writeFile(join(root, 'README.md'), '# feature change\n');
    const head = commit(root, 'docs: feature README');

    git(root, ['checkout', 'main']);
    await setPackageHour(root, 5);
    const base = commit(root, 'test: base-only package change');

    const changes = await getChangedFiles(
      root,
      '.github/workflows/build_release.yml',
      {
        RELEASE_DIFF_BASE: base,
        RELEASE_DIFF_HEAD: head,
        RELEASE_DIFF_MODE: 'pull_request',
      },
    );

    expect(changes.changedFiles.has('README.md')).toBe(false);
    expect(changes.changedFiles.has('package.json')).toBe(false);
    expect(changes.changedFiles.size).toBe(0);
    expect(initial).toBeTruthy();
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
