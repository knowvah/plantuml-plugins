import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as esbuild from 'esbuild';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toExport, type Export } from './explorer-export.js';
import { PlantUmlRenderService } from './render-service.js';

const uml = (...lines: string[]): string => ['@startuml', ...lines, '@enduml'].join('\n');
const textOf = (result: Export): string =>
  result.ok ? new TextDecoder().decode(result.bytes) : result.message;

/** With the real worker, because the limits of a thread matter here. */
describe.concurrent('an export', () => {
  const folder = mkdtempSync(join(tmpdir(), 'plantuml-export-'));
  const worker = join(folder, 'worker.cjs');
  const service = new PlantUmlRenderService(worker);
  const run = async (source: string, page = 0, firstLine = 0): Promise<Export> =>
    toExport(await service.xdot({ source, page }), firstLine);

  beforeAll(async () => {
    await esbuild.build({
      entryPoints: [new URL('./render-worker.ts', import.meta.url).pathname],
      outfile: worker,
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['*.json'],
      logLevel: 'error',
      logOverride: { 'empty-import-meta': 'silent' },
    });
  });
  afterAll(() => rmSync(folder, { recursive: true }));

  it('gives the graph of a component diagram as bytes', async () => {
    const result = await run(uml('[one] --> [two]'));
    expect(result).toMatchObject({ ok: true, nodes: 2, edges: 1 });
    expect(textOf(result)).toMatch(/^digraph \{[\s\S]*label="two"[\s\S]*\}\n$/);
  });

  it('gives the page that was asked for', async () => {
    const pages = uml('A -> B', 'newpage', 'C -> D');
    expect(textOf(await run(pages, 0))).toContain('label="A"');
    expect(textOf(await run(pages, 1))).toContain('label="C"');
    expect(textOf(await run(pages, 2))).toBe('This diagram has no page 3 any more.');
  });

  it('lays out a chain of 3,000 components without running out of stack', async () => {
    const chain = Array.from({ length: 2_999 }, (_, i) => `[c${i}] --> [c${i + 1}]`);
    expect(await run(uml(...chain))).toMatchObject({ ok: true, nodes: 3_000, edges: 2_999 });
  }, 30_000);

  it('ends within a second when it is cancelled', async () => {
    // A chain with links across it, which takes far longer than this test.
    const links = [
      ...Array.from({ length: 999 }, (_, i) => `[c${i}] --> [c${i + 1}]`),
      ...Array.from({ length: 300 }, (_, i) => `[c${(i * 37) % 1_000}] --> [c${(i * 11) % 1_000}]`),
    ];
    const controller = new AbortController();
    const answer = service.xdot({ source: uml(...links), page: 0 }, controller.signal);
    await new Promise((resolve) => setTimeout(resolve, 500));
    const started = performance.now();
    controller.abort();
    expect((await answer).ok).toBe(false);
    expect(performance.now() - started).toBeLessThan(1_000);
  });

  it('names the types it can show for one that it cannot', async () => {
    const result = await run('@startmindmap\n* a\n@endmindmap');
    expect(result).toMatchObject({ ok: false, problem: 'no graph' });
    expect(textOf(result)).toMatch(/sequence, class, object, component/);
  });

  it.each([uml('!pragma layout elk', '[a] --> [b]'), uml('!pragma layout elk', 'class A', 'A --> B')])(
    'blames the ELK layout, not the type, for %j',
    async (source) => {
      const result = await run(source);
      expect(result).toMatchObject({ ok: false, problem: 'ELK layout' });
      expect(textOf(result)).toContain('!pragma layout elk');
    },
  );

  it('gives the line of an error in the file, also on a later page', async () => {
    const source = uml('A -> B', 'not valid (');
    const expected = { ok: false, message: 'Line 13: Syntax Error?', problem: 'error (source)', line: 13 };
    expect(await run(source, 0, 10)).toEqual(expected);
    expect(await run(source, 1, 10)).toEqual(expected);
  });

  it('explains an include that is not found as the preview does', async () => {
    expect(textOf(await run(uml('!include <nosuch/thing>')))).toContain('not in the built-in libraries');
  });

  it('says that a diagram is empty', async () => {
    expect(textOf(await run(uml()))).toBe('The diagram is empty.');
  });
});

describe('toExport', () => {
  it('says how long a layout may take', () => {
    expect(toExport({ ok: false, message: 'x', timedOut: true }, 0)).toEqual({
      ok: false,
      message: 'The layout was stopped after 2 hours.',
      problem: 'out of time',
    });
  });

  it('keeps the message of a failed worker out of what is logged', () => {
    expect(toExport({ ok: false, message: 'quotes the file' }, 0)).toEqual({
      ok: false,
      message: 'quotes the file',
      problem: 'the worker failed',
    });
  });

  it('keeps an error without a line as it is', () => {
    const result = { kind: 'error', reason: 'internal', message: 'Oops' } as const;
    expect(toExport({ ok: true, result }, 5)).toEqual({
      ok: false,
      message: 'Oops',
      problem: 'error (internal)',
    });
  });
});
