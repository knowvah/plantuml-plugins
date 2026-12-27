/**
 * Drives PlantUmlRenderService against a **real** worker thread (the
 * echo-worker fixture), not a mock. The whole point of this class is thread
 * lifecycle — spawn, message, timeout, terminate — and a mocked Worker would
 * assert nothing about the part that can actually hang the editor.
 */
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PlantUmlRenderService } from './render-service.js';

const WORKER = fileURLToPath(new URL('./fixtures/echo-worker.mjs', import.meta.url));

const service = (timeout?: number | (() => number)) =>
  new PlantUmlRenderService(WORKER, timeout);

describe('successful renders', () => {
  it('resolves with the svg the worker posts back', async () => {
    const result = await service().render({ source: '@startuml\nA -> B\n@enduml' });
    expect(result.ok).toBe(true);
    expect(result).toMatchObject({ svg: expect.stringContaining('<svg') });
  });

  it('passes the theme through to the worker', async () => {
    const result = await service().render({ source: 'x', theme: 'dark' });
    expect(result).toMatchObject({ svg: expect.stringContaining('data-theme="dark"') });
  });

  it('handles several sequential renders', async () => {
    const s = service();
    const results = await Promise.all([
      s.render({ source: 'a' }),
      s.render({ source: 'b' }),
      s.render({ source: 'c' }),
    ]);
    expect(results.every((r) => r.ok)).toBe(true);
  });
});

describe('failures never reject and never hang (criterion 3)', () => {
  it('terminates a non-terminating render and reports a timeout', async () => {
    const started = Date.now();
    const result = await service(150).render({ source: 'HANG' });
    expect(result).toEqual({
      ok: false,
      message: expect.stringContaining('timeout'),
    });
    // The point is that it came back at all — a hung worker would never resolve.
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it('stays responsive: a later render succeeds after a timeout', async () => {
    // Only the hung render gets the short limit. Starting a worker can take
    // longer than that on a busy machine.
    let ms = 150;
    const s = service(() => ms);
    await s.render({ source: 'HANG' });
    ms = 10_000;
    await expect(s.render({ source: 'ok' })).resolves.toMatchObject({ ok: true });
  });

  it('surfaces a worker-reported failure', async () => {
    await expect(service().render({ source: 'FAIL' })).resolves.toEqual({
      ok: false,
      message: 'bad diagram',
    });
  });

  it('surfaces a thrown worker error rather than hanging', async () => {
    await expect(service().render({ source: 'THROW' })).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining('worker exploded'),
    });
  });
});

describe('timeout configuration', () => {
  it('reads a getter at each render, so a setting change needs no reload', async () => {
    let ms = 150;
    const s = service(() => ms);
    const first = await s.render({ source: 'HANG' });
    expect(first).toMatchObject({ message: expect.stringContaining('150 ms') });
    ms = 200;
    const second = await s.render({ source: 'HANG' });
    expect(second).toMatchObject({ message: expect.stringContaining('200 ms') });
  });
});

describe('disposeAll', () => {
  it('is safe with no active workers', () => {
    expect(() => service().disposeAll()).not.toThrow();
  });

  it('is safe to call twice', () => {
    const s = service();
    s.disposeAll();
    expect(() => s.disposeAll()).not.toThrow();
  });
});
