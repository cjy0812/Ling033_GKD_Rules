import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const sourceRoot = resolve(import.meta.dir, '..');

// 执行命令并继承输出，让 CI 日志保留真实安装和 Hook 执行过程。
// Run commands with inherited output so CI retains the install and hook logs.
const run = (command: string, args: string[], cwd: string) =>
  execFileSync(command, args, { cwd, stdio: 'inherit' });

// 读取 Git 输出用于断言；命令失败时直接抛出，避免误报通过。
// Capture Git output for assertions and fail immediately on command errors.
const git = (cwd: string, args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
};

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

  // 真正运行安装生命周期；prepare 应由 simple-git-hooks 写入 pre-commit。
  // Run the real install lifecycle; prepare must install the pre-commit hook.
  run('bun', ['install', '--frozen-lockfile'], repoPath);

  const hookPath = join(repoPath, '.git', 'hooks', 'pre-commit');
  const hookSource = await readFile(hookPath, 'utf8');
  assert(
    hookSource.includes('bun ./scripts/releaseTime.ts --sync-staged'),
    'simple-git-hooks did not install the expected pre-commit command.',
  );

  git(repoPath, ['config', 'user.name', 'Git Hook E2E']);
  git(repoPath, ['config', 'user.email', 'git-hook-e2e@example.invalid']);

  // 正向场景：只暂存 JSON，真实 git commit 应触发 Hook 并同步 YAML 与 README。
  // Positive case: stage only JSON; a real commit must sync YAML and README.
  const packagePath = join(repoPath, 'package.json');
  const pkg = JSON.parse(await readFile(packagePath, 'utf8'));
  pkg.gkdRelease.schedule.hour = 5;
  await writeFile(packagePath, JSON.stringify(pkg, null, 2) + '\n');
  git(repoPath, ['add', '--', 'package.json']);
  run(
    'git',
    ['commit', '-m', 'test(e2e): exercise installed pre-commit hook'],
    repoPath,
  );

  const committedPackage = JSON.parse(
    git(repoPath, ['show', 'HEAD:package.json']),
  );
  const committedWorkflow = git(
    repoPath,
    ['show', 'HEAD:.github/workflows/build_release.yml'],
  );
  const committedReadme = git(repoPath, ['show', 'HEAD:README.md']);
  assert(
    committedPackage.gkdRelease.schedule.hour === 5,
    'Committed package.json schedule was not updated.',
  );
  assert(
    committedWorkflow.includes("cron: '0 5 * * *'"),
    'The real Hook did not stage the matching Workflow schedule.',
  );
  assert(
    committedReadme.includes('05%3A00'),
    'The real Hook did not stage the matching README time badge.',
  );

  // 负向场景：双边同时改成不同值时，Hook 必须阻止提交且不移动 HEAD。
  // Negative case: conflicting staged values must block the commit and preserve HEAD.
  const conflictedPackage = JSON.parse(await readFile(packagePath, 'utf8'));
  conflictedPackage.gkdRelease.schedule.hour = 6;
  await writeFile(
    packagePath,
    JSON.stringify(conflictedPackage, null, 2) + '\n',
  );
  const workflowPath = join(
    repoPath,
    '.github/workflows/build_release.yml',
  );
  const workflow = await readFile(workflowPath, 'utf8');
  await writeFile(
    workflowPath,
    workflow.replace("cron: '0 5 * * *'", "cron: '0 7 * * *'"),
  );
  git(repoPath, [
    'add',
    '--',
    'package.json',
    '.github/workflows/build_release.yml',
  ]);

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
    'Git Hook E2E passed: install, hook installation, successful synchronization, and conflict rejection.',
  );
} finally {
  // 无论断言或命令是否失败，都清理隔离仓库和 bundle。
  // Always remove the temporary repository and bundle, including on failure.
  await rm(tempRoot, { recursive: true, force: true });
}
