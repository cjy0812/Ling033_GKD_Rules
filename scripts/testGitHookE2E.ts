import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const sourceRoot = resolve(import.meta.dir, '..');

// 清除 Hook 可能注入的仓库定位变量，避免命令误操作调用者仓库。
// Remove repository-location variables exported by hooks to prevent touching the caller's repository.
const gitEnvironment = { ...process.env };
for (const key of [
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
]) {
  delete gitEnvironment[key];
}

// 执行命令并继承输出，让 CI 日志保留真实安装和 Hook 执行过程。
// Run commands with inherited output so CI retains the install and hook logs.
const run = (command: string, args: string[], cwd: string) =>
  execFileSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: gitEnvironment,
  });

// 读取 Git 输出用于断言；命令失败时直接抛出，避免误报通过。
// Capture Git output for assertions and fail immediately on command errors.
const git = (cwd: string, args: string[]) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: gitEnvironment,
  }).trim();

const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
};

// 用固定的测试配置隔离 E2E 断言，不继承 PR 当前的发布时间。
// Use a controlled schedule so E2E expectations never depend on the PR's configured release time.
const baselineSchedule = {
  minute: 0,
  hour: 4,
  dayOfMonth: null,
  month: null,
  dayOfWeek: null,
};
const baselineTimezone = 'Asia/Shanghai';
const baselineCron = '0 4 * * *';

// 故意使用非默认分钟和日历字段，确保同步及断言覆盖完整 Cron。
// Use non-default minute and calendar fields to verify the complete Cron schedule.
const testSchedule = {
  minute: 15,
  hour: 5,
  dayOfMonth: 12,
  month: 6,
  dayOfWeek: 2,
};
const testTimezone = 'Asia/Shanghai';
const testCron = '15 5 12 6 2';
const testBadgeTime = '05%3A15';

const tempRoot = await mkdtemp(join(tmpdir(), 'gkd-git-hook-e2e-'));
const bundlePath = join(tempRoot, 'source.bundle');
const repoPath = join(tempRoot, 'repo');

try {
  // Bundle 当前检出的提交，确保测试的是 CI 正在验证的代码，而非默认分支。
  // Bundle the checked-out commit so the test does not accidentally use the default branch.
  run('git', ['bundle', 'create', bundlePath, 'HEAD'], sourceRoot);
  run(
    'git',
    ['clone', '--quiet', '--no-hardlinks', bundlePath, repoPath],
    tempRoot,
  );

  git(repoPath, ['config', 'user.name', 'Git Hook E2E']);
  git(repoPath, ['config', 'user.email', 'git-hook-e2e@example.invalid']);

  // 先在未安装 Hook 的临时仓库中写入确定基线，避免 PR 的 Schedule 影响测试。
  // Establish a deterministic baseline before installing hooks, independent of the PR schedule.
  const packagePath = join(repoPath, 'package.json');
  const pkg = JSON.parse(await readFile(packagePath, 'utf8'));
  pkg.gkdRelease.schedule = baselineSchedule;
  pkg.gkdRelease.timezone = baselineTimezone;
  await writeFile(packagePath, JSON.stringify(pkg, null, 2) + '\n');

  const workflowRelativePath =
    pkg.gkdRelease.workflowPath ?? '.github/workflows/build_release.yml';
  const workflowPath = join(repoPath, workflowRelativePath);
  const workflow = await readFile(workflowPath, 'utf8');
  const baselineWorkflow = workflow
    .replace(/cron:\s*['"][^'"]+['"]/, "cron: '" + baselineCron + "'")
    .replace(
      /timezone:\s*['"][^'"]+['"]/,
      "timezone: '" + baselineTimezone + "'",
    );
  assert(
    /cron:\s*['"]0 4 \* \* \*['"]/.test(baselineWorkflow) &&
      /timezone:\s*['"]Asia\/Shanghai['"]/.test(baselineWorkflow),
    'Could not normalize the disposable workflow schedule.',
  );
  await writeFile(workflowPath, baselineWorkflow);

  const readmePath = join(repoPath, 'README.md');
  const readme = await readFile(readmePath, 'utf8');
  const baselineReadme = readme
    .replace(
      /(发布时间-)[^)]*(-red\)\]\(package\.json#gkdRelease\/schedule\))/,
      '$1' + '04%3A00' + '$2',
    )
    .replace(
      /(时区-)[^)]*(-yellow\)\]\(package\.json#gkdRelease\/timezone\))/,
      '$1' + 'Asia%2FShanghai' + '$2',
    );
  assert(
    baselineReadme.includes('发布时间-04%3A00-red') &&
      baselineReadme.includes('时区-Asia%2FShanghai-yellow'),
    'Could not normalize the disposable README schedule badges.',
  );
  await writeFile(readmePath, baselineReadme);

  git(repoPath, ['add', '--', 'package.json', workflowPath, 'README.md']);
  run(
    'git',
    [
      'commit',
      '--allow-empty',
      '-m',
      'test(e2e): normalize disposable schedule baseline',
    ],
    repoPath,
  );

  // 真正运行安装生命周期；prepare 应由 simple-git-hooks 写入 pre-commit。
  // Run the real install lifecycle; prepare must install the pre-commit hook.
  run('bun', ['install', '--frozen-lockfile'], repoPath);

  const hookPath = join(repoPath, '.git', 'hooks', 'pre-commit');
  const hookSource = await readFile(hookPath, 'utf8');
  assert(
    hookSource.includes('bun ./scripts/releaseTime.ts --sync-staged'),
    'simple-git-hooks did not install the expected pre-commit command.',
  );

  // 正向场景：只暂存 JSON，真实 git commit 应同步完整 Cron、Workflow 与 README 徽章。
  // Positive case: stage only JSON; a real commit must sync full Cron, Workflow, and README badges.
  const updatedPackage = JSON.parse(await readFile(packagePath, 'utf8'));
  updatedPackage.gkdRelease.schedule = testSchedule;
  updatedPackage.gkdRelease.timezone = testTimezone;
  await writeFile(packagePath, JSON.stringify(updatedPackage, null, 2) + '\n');
  git(repoPath, ['add', '--', 'package.json']);
  run(
    'git',
    ['commit', '-m', 'test(e2e): exercise installed pre-commit hook'],
    repoPath,
  );

  const committedPackage = JSON.parse(
    git(repoPath, ['show', 'HEAD:package.json']),
  );
  const committedWorkflow = git(repoPath, [
    'show',
    'HEAD:' + workflowRelativePath.replaceAll('\\', '/'),
  ]);
  const committedReadme = git(repoPath, ['show', 'HEAD:README.md']);
  assert(
    JSON.stringify(committedPackage.gkdRelease.schedule) ===
      JSON.stringify(testSchedule) &&
      committedPackage.gkdRelease.timezone === testTimezone,
    'Committed package.json schedule differs from the controlled test input.',
  );
  assert(
    committedWorkflow.includes("cron: '" + testCron + "'") &&
      committedWorkflow.includes("timezone: '" + testTimezone + "'"),
    'The real Hook did not stage the matching complete Workflow schedule.',
  );
  assert(
    committedReadme.includes(testBadgeTime) &&
      committedReadme.includes('Asia%2FShanghai'),
    'The real Hook did not stage the matching README schedule badges.',
  );

  // 负向场景：双边同时改成不同值时，Hook 必须阻止提交且不移动 HEAD。
  // Negative case: conflicting staged values must block the commit and preserve HEAD.
  const conflictedPackage = JSON.parse(await readFile(packagePath, 'utf8'));
  conflictedPackage.gkdRelease.schedule = {
    ...testSchedule,
    minute: 16,
    hour: 6,
  };
  await writeFile(
    packagePath,
    JSON.stringify(conflictedPackage, null, 2) + '\n',
  );
  const currentWorkflow = await readFile(workflowPath, 'utf8');
  const conflictedCron = '16 6 12 6 2';
  await writeFile(
    workflowPath,
    currentWorkflow.replace(
      "cron: '" + testCron + "'",
      "cron: '" + conflictedCron + "'",
    ),
  );
  git(repoPath, ['add', '--', 'package.json', workflowPath]);

  const headBeforeConflict = git(repoPath, ['rev-parse', 'HEAD']);
  let conflictOutput = '';
  try {
    execFileSync(
      'git',
      ['commit', '-m', 'test(e2e): reject conflicting schedules'],
      {
        cwd: repoPath,
        encoding: 'utf8',
        stdio: 'pipe',
        env: gitEnvironment,
      },
    );
  } catch (error) {
    const failure = error as {
      stdout?: string | Buffer;
      stderr?: string | Buffer;
    };
    conflictOutput = [failure.stdout, failure.stderr]
      .map((value) => (value ? String(value) : ''))
      .join('\n');
  }

  assert(
    conflictOutput.length > 0,
    'The real Hook unexpectedly allowed a conflicting commit.',
  );
  const expectedConflict = conflictOutput.includes(
    'Both staged release schedules changed and conflict',
  );
  assert(
    expectedConflict,
    'The commit failed for an unexpected reason instead of the schedule conflict: ' +
      conflictOutput,
  );
  assert(
    git(repoPath, ['rev-parse', 'HEAD']) === headBeforeConflict,
    'HEAD moved even though the conflicting commit should have been rejected.',
  );

  console.log(
    'Git Hook E2E passed: isolated install, real commit synchronization, and conflict rejection.',
  );
} finally {
  // 无论断言或命令是否失败，都清理隔离仓库和 bundle。
  // Always remove the temporary repository and bundle, including on failure.
  await rm(tempRoot, { recursive: true, force: true });
}
