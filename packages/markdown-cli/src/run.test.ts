import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { run } from './run.js';

const FENCE = '```plantuml\nA -> B : hi\n```\n';
const BROKEN = '```plantuml\n@startuml\nthis is !! not plantuml\n@enduml\n```\n';

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'plantuml-md-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

async function put(path: string, content: string): Promise<void> {
  await mkdir(join(dir, path, '..'), { recursive: true });
  await writeFile(join(dir, path), content);
}
const read = (path: string): Promise<string> => readFile(join(dir, path), 'utf8');
const images = async (path = 'images'): Promise<string[]> =>
  (await readdir(join(dir, path))).sort();

async function cli(...args: string[]): Promise<{ code: number; out: string[]; err: string[] }> {
  const out: string[] = [];
  const err: string[] = [];
  const code = await run(args, {
    cwd: dir,
    out: (line) => out.push(line),
    err: (line) => err.push(line),
  });
  return { code, out, err };
}

describe('writing', () => {
  it('writes images to an images folder beside each markdown file', async () => {
    await put('README.md', FENCE);
    await put('docs/guide.md', FENCE);
    const result = await cli('README.md', 'docs/**/*.md');
    expect(result).toEqual({
      code: 0,
      out: [
        'wrote images/README.1.svg',
        'wrote README.md',
        'wrote docs/images/guide.1.svg',
        'wrote docs/guide.md',
      ],
      err: [],
    });
    expect(await images()).toEqual(['README.1.svg']);
    expect(await images('docs/images')).toEqual(['guide.1.svg']);
    expect(await read('docs/guide.md')).toContain('](images/guide.1.svg)');
  });

  it('writes nothing the second time', async () => {
    await put('README.md', FENCE);
    await cli('README.md');
    expect(await cli('README.md')).toEqual({ code: 0, out: [], err: [] });
  });

  it('does not create an images folder for a file without diagrams', async () => {
    await put('README.md', '# Hi\n');
    expect(await cli('README.md')).toEqual({ code: 0, out: [], err: [] });
    expect(await readdir(dir)).toEqual(['README.md']);
  });

  it('removes its own leftover images and no others', async () => {
    await put('README.md', `${FENCE}\n${FENCE}`);
    await cli('README.md');
    await put('images/README.9.svg', '<svg/>');
    await put('images/README.logo.svg', '<svg/>');
    await put('images/other.2.svg', await read('images/README.2.svg'));
    await put('README.md', FENCE);
    const result = await cli('README.md');
    expect(result.out).toContain('removed images/README.2.svg');
    expect(await images()).toEqual([
      'README.1.svg',
      'README.9.svg',
      'README.logo.svg',
      'other.2.svg',
    ]);
  });

  it('refuses to overwrite an image it did not generate', async () => {
    await put('README.md', FENCE);
    await put('images/README.1.svg', '<svg id="mine"/>');
    const result = await cli('README.md');
    expect(result.code).toBe(1);
    expect(result.err[0]).toContain('images/README.1.svg');
    expect(await read('images/README.1.svg')).toBe('<svg id="mine"/>');
    expect(await read('README.md')).toBe(FENCE);
  });

  it('resolves relative includes against the markdown file', async () => {
    await put('docs/guide.md', '```plantuml\n!include ./shared.iuml\n```\n');
    await put('docs/shared.iuml', 'Alice -> Marker : hi\n');
    expect((await cli('docs/guide.md')).code).toBe(0);
    expect(await read('docs/images/guide.1.svg')).toContain('Marker');
  });

  it('skips node_modules when expanding a pattern', async () => {
    await put('README.md', FENCE);
    await put('node_modules/x/README.md', FENCE);
    await cli('**/*.md');
    expect(await read('node_modules/x/README.md')).toBe(FENCE);
    expect(await images()).toEqual(['README.1.svg']);
  });
});

describe('failures', () => {
  it('reports file and line, keeps the old image, still updates other files', async () => {
    await put('bad.md', FENCE);
    await cli('bad.md');
    const before = await read('images/bad.1.svg');
    await put('bad.md', `# T\n\n${BROKEN}`);
    await put('good.md', FENCE);
    const result = await cli('bad.md', 'good.md');
    expect(result.code).toBe(1);
    expect(result.err).toHaveLength(1);
    expect(result.err[0]).toMatch(/^bad\.md:3: .*syntax error/);
    expect(await read('images/bad.1.svg')).toBe(before);
    expect(await images()).toEqual(['bad.1.svg', 'good.1.svg']);
  });
});

describe('--check', () => {
  it('fails on stale output without writing', async () => {
    await put('README.md', FENCE);
    const result = await cli('--check', 'README.md');
    expect(result.code).toBe(1);
    expect(result.err).toEqual(['stale images/README.1.svg', 'stale README.md']);
    expect(await readdir(dir)).toEqual(['README.md']);
  });

  it('passes when current, including after a CRLF checkout of the image', async () => {
    await put('README.md', FENCE);
    await cli('README.md');
    const svg = await read('images/README.1.svg');
    await put('images/README.1.svg', svg.replaceAll('\n', '\r\n'));
    expect(await cli('--check', 'README.md')).toEqual({ code: 0, out: [], err: [] });
  });

  it('fails on a leftover image', async () => {
    await put('README.md', FENCE);
    await cli('README.md');
    await put('images/README.2.svg', await read('images/README.1.svg'));
    const result = await cli('--check', 'README.md');
    expect(result).toEqual({ code: 1, out: [], err: ['stale images/README.2.svg'] });
    expect(await images()).toEqual(['README.1.svg', 'README.2.svg']);
  });
});

describe('usage', () => {
  it('prints help', async () => {
    const result = await cli('--help');
    expect(result.code).toBe(0);
    expect(result.out[0]).toContain('Usage: plantuml-md');
  });

  it.each([
    [[], 'Usage: plantuml-md'],
    [['--nope', 'README.md'], '--nope'],
    [['missing.md'], 'missing.md'],
    [['notes.txt'], 'notes.txt'],
    [['--staged', 'README.md'], '--staged'],
    [['--staged', '--check'], '--staged'],
  ])('rejects %j', async (args, message) => {
    await put('notes.txt', FENCE);
    const result = await cli(...args);
    expect(result.code).toBe(2);
    expect(result.err.join('\n')).toContain(message);
  });
});
