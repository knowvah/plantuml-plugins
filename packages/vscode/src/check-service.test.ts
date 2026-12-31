import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CheckService } from './check-service.js';

const WORKER = fileURLToPath(new URL('./fixtures/echo-worker.mjs', import.meta.url));
const ENDED = { ok: false, message: 'The request was ended.' };

const services: CheckService[] = [];
function service(timeoutMs?: number): CheckService {
  const made = new CheckService(WORKER, timeoutMs);
  services.push(made);
  return made;
}
afterEach(() => {
  services.splice(0).forEach((made) => made.dispose());
  vi.restoreAllMocks();
});

/** The fixture answers a check with one problem: the thread it ran in, and the text. */
async function threadOf(answer: ReturnType<CheckService['check']>): Promise<number> {
  const result = await answer;
  if (!result.ok) throw new Error(result.message);
  return result.problems[0].line;
}

describe('CheckService', () => {
  it('passes the text to the worker and its problems back', async () => {
    await expect(service().check({ source: 'a', basePath: '/b' })).resolves.toEqual({
      ok: true,
      problems: [{ line: expect.any(Number), message: 'a in /b' }],
    });
  });

  it('keeps one thread for all checks, also when asked at once', async () => {
    const checks = service();
    const [a, b] = await Promise.all([
      threadOf(checks.check({ source: 'a' })),
      threadOf(checks.check({ source: 'b' })),
    ]);
    expect(b).toBe(a);
    expect(await threadOf(checks.check({ source: 'c' }))).toBe(a);
  });

  it('ends the thread of a check that is replaced, and starts a new one', async () => {
    const checks = service();
    const first = await threadOf(checks.check({ source: 'a' }));
    const terminate = vi.spyOn(Worker.prototype, 'terminate');
    const controller = new AbortController();
    const hung = checks.check({ source: 'HANG' }, controller.signal);
    const next = checks.check({ source: 'b' });
    // Its turn comes a moment after it is asked.
    await new Promise((resolve) => setTimeout(resolve, 50));
    controller.abort();
    await expect(hung).resolves.toEqual(ENDED);
    expect(terminate).toHaveBeenCalled();
    expect(await threadOf(next)).not.toBe(first);
  });

  it('keeps the thread when a check is ended before its turn', async () => {
    const checks = service();
    const first = threadOf(checks.check({ source: 'a' }));
    const controller = new AbortController();
    const waiting = checks.check({ source: 'HANG' }, controller.signal);
    controller.abort();
    await expect(waiting).resolves.toEqual(ENDED);
    expect(await threadOf(checks.check({ source: 'c' }))).toBe(await first);
  });

  it('ends a check that takes too long, and goes on', async () => {
    const checks = service(1_000);
    await expect(checks.check({ source: 'HANG' })).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining('1000 ms'),
    });
    expect(await threadOf(checks.check({ source: 'a' }))).toEqual(expect.any(Number));
  });

  it('goes on after an error in the worker', async () => {
    const checks = service();
    await expect(checks.check({ source: 'THROW' })).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining('worker exploded'),
    });
    expect(await threadOf(checks.check({ source: 'a' }))).toEqual(expect.any(Number));
  });

  it('answers what is in flight and what waits when disposed', async () => {
    const checks = service();
    const answers = [checks.check({ source: 'HANG' }), checks.check({ source: 'a' })];
    checks.dispose();
    await expect(Promise.all(answers)).resolves.toEqual([ENDED, ENDED]);
  });
});
