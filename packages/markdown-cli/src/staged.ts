/**
 * `--staged`: convert the Markdown files in the commit being made, and add the
 * results to it. Meant for a pre-commit hook.
 */
import { execFile } from 'node:child_process';
import { basename, join, relative, sep } from 'node:path';
import { promisify } from 'node:util';
import { hasDiagrams } from './markdown.js';
import {
  applyPlan,
  EXTENSION,
  imageDirOf,
  numberedImages,
  planFile,
  readIfExists,
  type FilePlan,
} from './plan.js';
import type { Io } from './run.js';

const GIT_TIMEOUT_MS = 30_000;
const GIT_MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

const exec = promisify(execFile);

class GitError extends Error {}

async function git(cwd: string, ...args: string[]): Promise<string> {
  try {
    const { stdout } = await exec('git', args, {
      cwd,
      timeout: GIT_TIMEOUT_MS,
      maxBuffer: GIT_MAX_OUTPUT_BYTES,
    });
    return stdout;
  } catch (err: unknown) {
    throw new GitError((err as Error).message.trimEnd(), { cause: err });
  }
}

const splitNul = (output: string): string[] => output.split('\0').filter(Boolean);

/**
 * `git commit <paths>` gives the hook a throwaway index. Files added there
 * reach the commit but not the real index, which would then show them as
 * staged deletions.
 */
function isPathLimitedCommit(): boolean {
  return basename(process.env.GIT_INDEX_FILE ?? '').startsWith('next-index');
}

/** Why converting this partly staged file is unsafe, if it is. */
async function partlyStagedError(root: string, file: string): Promise<string | undefined> {
  const staged = await git(root, 'show', `:${file}`);
  const onDisk = (await readIfExists(join(root, file))) ?? '';
  if (!hasDiagrams(staged) && !hasDiagrams(onDisk)) return undefined;
  return `${file}: has unstaged changes, and adding its diagrams would commit them too. Stage or stash them first.`;
}

/** Images of `plan`'s file that git tracks but the file no longer shows. */
async function droppedImages(root: string, plan: FilePlan): Promise<string[]> {
  const dir = imageDirOf(plan.path);
  const tracked = splitNul(
    await git(root, '--literal-pathspecs', 'ls-files', '-z', '--', relative(root, dir)),
  ).map((path) => join(root, path));
  const own = new Set(numberedImages(plan.path, tracked.map((path) => basename(path))));
  const dropped: string[] = [];
  for (const path of tracked) {
    if (path !== join(dir, basename(path)) || !own.has(basename(path))) continue;
    if ((await readIfExists(path)) === undefined) dropped.push(path);
  }
  return dropped;
}

/** Everything the commit needs for these files, relative to the root. */
async function commitPaths(root: string, plans: FilePlan[]): Promise<string[]> {
  const paths: string[] = [];
  for (const plan of plans) {
    paths.push(plan.path, ...plan.images, ...(await droppedImages(root, plan)));
  }
  return paths.map((path) => relative(root, path));
}

/** True when the index already matches the disk for every path. */
async function isFullyStaged(root: string, paths: string[]): Promise<boolean> {
  const literal = ['--literal-pathspecs'];
  const changed = await git(root, ...literal, 'diff', '--name-only', '--', ...paths);
  const untracked = await git(root, ...literal, 'ls-files', '--others', '--', ...paths);
  return changed + untracked === '';
}

async function plansNeedAdding(root: string, plans: FilePlan[]): Promise<boolean> {
  if (plans.length === 0) return false;
  if (plans.some((plan) => plan.writes.size + plan.deletes.length > 0)) return true;
  return !(await isFullyStaged(root, await commitPaths(root, plans)));
}

async function convertStaged(io: Io): Promise<boolean> {
  const root = (await git(io.cwd, 'rev-parse', '--show-toplevel')).trimEnd();
  const show = (path: string): string => relative(root, path).split(sep).join('/');
  const pathspec = ['-z', '--', `*${EXTENSION}`];
  const staged = splitNul(
    await git(root, 'diff', '--cached', '--name-only', '--diff-filter=ACMR', ...pathspec),
  );
  const edited = new Set(splitNul(await git(root, 'diff', '--name-only', ...pathspec)));

  const errors: string[] = [];
  const plans: FilePlan[] = [];
  for (const file of staged) {
    if (edited.has(file)) {
      const error = await partlyStagedError(root, file);
      if (error !== undefined) errors.push(error);
      continue;
    }
    const plan = await planFile(join(root, file), show);
    errors.push(...plan.errors);
    plans.push(plan);
  }

  if (errors.length === 0 && isPathLimitedCommit() && (await plansNeedAdding(root, plans))) {
    errors.push(
      'Diagrams need to be added to this commit. Stage the files, then commit without naming files.',
    );
  }
  if (errors.length > 0) {
    errors.forEach(io.err);
    return false;
  }
  for (const plan of plans) {
    await applyPlan(plan, (action, path) => io.out(`${action} ${show(path)}`));
  }
  if (plans.length > 0) {
    const paths = await commitPaths(root, plans);
    await git(root, '--literal-pathspecs', 'add', '-A', '--', ...paths);
  }
  return true;
}

/** Returns false when the commit should not go ahead. */
export async function runStaged(io: Io): Promise<boolean> {
  try {
    return await convertStaged(io);
  } catch (err: unknown) {
    if (!(err instanceof GitError)) throw err;
    io.err(err.message);
    return false;
  }
}
