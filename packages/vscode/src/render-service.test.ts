/**
 * Drives PlantUmlRenderService against a **real** worker thread (the
 * echo-worker fixture), not a mock. The whole point of this class is thread
 * lifecycle — spawn, message, timeout, terminate — and a mocked Worker would
 * assert nothing about the part that can actually hang the editor.
 */
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlantUmlRenderService } from './render-service.js';

const WORKER = fileURLToPath(new URL('./fixtures/echo-worker.mjs', import.meta.url));

const service = (timeout?: number | (() => number)) =>
  new PlantUmlRenderService(WORKER, timeout);

afterEach(() => void vi.restoreAllMocks());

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
      timedOut: true,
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

describe('exports for the explorer', () => {
  it('passes the page to the worker, and does not use the limit of the preview', async () => {
    const answer = service(1).xdot({ source: 'a', page: 2 });
    await expect(answer).resolves.toEqual({
      ok: true,
      result: { kind: 'graph', xdot: 'a, page 2', nodes: 0, edges: 0 },
    });
  });
});

describe('ending a request', () => {
  it('ends the thread and answers at once', async () => {
    const terminate = vi.spyOn(Worker.prototype, 'terminate');
    const controller = new AbortController();
    const answer = service().render({ source: 'HANG' }, controller.signal);
    controller.abort();
    await expect(answer).resolves.toEqual({ ok: false, message: 'The request was ended.' });
    expect(terminate).toHaveBeenCalled();
    // Settles only once the thread is gone.
    await expect(terminate.mock.results[0].value).resolves.toEqual(expect.any(Number));
  });

  it('does not start a thread for a request that was already ended', async () => {
    const post = vi.spyOn(Worker.prototype, 'postMessage');
    const answer = await service().render({ source: 'a' }, AbortSignal.abort());
    expect(answer.ok).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it('leaves other requests alone', async () => {
    const s = service();
    const controller = new AbortController();
    const ended = s.render({ source: 'HANG' }, controller.signal);
    const other = s.render({ source: 'a' });
    controller.abort();
    expect((await ended).ok).toBe(false);
    expect((await other).ok).toBe(true);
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
  it('answers what is in flight', async () => {
    const s = service();
    const answer = s.render({ source: 'HANG' });
    s.disposeAll();
    await expect(answer).resolves.toEqual({ ok: false, message: 'The request was ended.' });
  });

  it('is safe with no active workers', () => {
    expect(() => service().disposeAll()).not.toThrow();
  });

  it('is safe to call twice', () => {
    const s = service();
    s.disposeAll();
    expect(() => s.disposeAll()).not.toThrow();
  });
});
