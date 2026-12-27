/**
 * Drives real commits through a real pre-commit hook: which index git hands the
 * hook, and what ends up in the commit, are the behaviour under test.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterEach, beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';

const PACKAGE = fileURLToPath(new URL('..', import.meta.url));
const FENCE = '```plantuml\nA -> B : hi\n```\n';
const BROKEN = '```plantuml\n@startuml\nthis is !! not plantuml\n@enduml\n```\n';

let cliDir: string;
let dir: string;

beforeAll(async () => {
  // Bundled from source, so the test never runs a stale dist. It sits inside
  // the package because the bundle still imports its dependencies by name.
  cliDir = await mkdtemp(join(PACKAGE, 'node_modules', '.staged-test-'));
  await build({
    root: PACKAGE,
    configFile: false,
    logLevel: 'error',
    build: { ssr: 'src/cli.ts', outDir: cliDir, target: 'es2022' },
  });
});
afterAll(() => rm(cliDir, { recursive: true, force: true }));

beforeEach(async () => {
  dir = await realpath(await mkdtemp(join(tmpdir(), 'plantuml-md-staged-')));
  git('init', '-q');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.hooksPath', 'hooks');
  await put('hooks/pre-commit', `#!/bin/sh\nexec "${process.execPath}" "${cliDir}/cli.js" --staged\n`, 0o755);
  await put('.gitignore', 'hooks\n');
  git('add', '.gitignore');
  git('commit', '-qm', 'init');
});
afterEach(() => rm(dir, { recursive: true, force: true }));

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
}
async function put(path: string, content: string, mode?: number): Promise<void> {
  await mkdir(join(dir, path, '..'), { recursive: true });
  await writeFile(join(dir, path), content, { mode });
}
const read = (path: string): Promise<string> => readFile(join(dir, path), 'utf8');

function commit(...args: string[]): { status: number | null; stderr: string } {
  const { status, stderr } = spawnSync('git', ['commit', '-qm', 'x', ...args], {
    cwd: dir,
    encoding: 'utf8',
  });
  return { status, stderr };
}
const committed = (): string[] =>
  git('show', '--format=', '--name-status', '--no-renames', 'HEAD').trim().split('\n');
const clean = (): string => git('status', '--porcelain');

// Each test makes several commits, and each commit starts Node.
describe('--staged in a pre-commit hook', { timeout: 30_000 }, () => {
  it('commits the converted file with its image, at any depth', async () => {
    await put('docs/a guide.md', FENCE);
    git('add', '.');
    expect(commit().status).toBe(0);
    expect(committed()).toEqual(['A\tdocs/a guide.md', 'A\tdocs/images/a guide.1.svg']);
    expect(git('show', 'HEAD:docs/a guide.md')).toContain('](images/a%20guide.1.svg)');
    expect(clean()).toBe('');
  });

  it('leaves unstaged files out of it', async () => {
    await put('a.md', FENCE);
    await put('b.md', FENCE);
    git('add', 'a.md');
    expect(commit().status).toBe(0);
    expect(committed()).toEqual(['A\ta.md', 'A\timages/a.1.svg']);
    expect(await read('b.md')).toBe(FENCE);
  });

  it('works with commit -a and commits the removal of unused images', async () => {
    await put('a.md', `${FENCE}\n${FENCE}`);
    git('add', '.');
    commit();
    await put('a.md', FENCE);
    expect(commit('-a').status).toBe(0);
    expect(committed()).toEqual(['M\ta.md', 'D\timages/a.2.svg']);
    expect(clean()).toBe('');
  });

  it('includes images generated earlier but never staged', async () => {
    await put('a.md', `${FENCE}\n${FENCE}`);
    git('add', '.');
    commit();
    await put('a.md', '```plantuml\nNew -> B\n```\n');
    execFileSync(process.execPath, [join(cliDir, 'cli.js'), 'a.md'], { cwd: dir });
    git('add', 'a.md');
    expect(commit().status).toBe(0);
    expect(committed()).toEqual(['M\ta.md', 'M\timages/a.1.svg', 'D\timages/a.2.svg']);
    expect(clean()).toBe('');
  });

  it('blocks the commit on a broken diagram and writes nothing', async () => {
    await put('a.md', FENCE);
    await put('bad.md', BROKEN);
    git('add', '.');
    const result = commit();
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/^bad\.md:1: .*syntax error/m);
    expect(await read('a.md')).toBe(FENCE);
    expect(clean()).toBe('A  a.md\nA  bad.md\n');
  });

  it('blocks a partly staged file that has diagrams', async () => {
    await put('a.md', FENCE);
    git('add', '.');
    await put('a.md', `${FENCE}\nnot ready\n`);
    const result = commit();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('a.md: has unstaged changes');
    expect(await read('a.md')).toBe(`${FENCE}\nnot ready\n`);
    expect(git('show', ':a.md')).toBe(FENCE);
  });

  it('allows a partly staged file without diagrams, keeping the edits unstaged', async () => {
    await put('a.md', 'one\n');
    git('add', '.');
    await put('a.md', 'one\ntwo\n');
    expect(commit().status).toBe(0);
    expect(git('show', 'HEAD:a.md')).toBe('one\n');
    expect(clean()).toBe(' M a.md\n');
  });

  it('blocks a path-limited commit that would need to add files', async () => {
    await put('a.md', 'text\n');
    git('add', '.');
    commit();
    await put('a.md', FENCE);
    const result = commit('a.md');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('without naming files');
    expect(await read('a.md')).toBe(FENCE);

    // Generated beforehand, the image is still missing from the commit.
    execFileSync(process.execPath, [join(cliDir, 'cli.js'), 'a.md'], { cwd: dir });
    expect(commit('a.md').status).toBe(1);

    git('add', '.');
    expect(commit().status).toBe(0);
    await put('notes.md', 'text\n');
    git('add', '.');
    expect(commit('notes.md').status).toBe(0);
    expect(clean()).toBe('');
  });

  it('reports a git failure, such as ignored images, and blocks the commit', async () => {
    await put('.gitignore', 'hooks\nimages\n');
    await put('a.md', FENCE);
    git('add', '.');
    const result = commit();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('ignored');
    expect(result.stderr).not.toContain('at async');
  });
});
