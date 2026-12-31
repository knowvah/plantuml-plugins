import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EDIT_DELAY_MS, NewestWins } from './newest-wins.js';

const FILE = 'file:///a.puml';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** Records which work started, and lets a test see each one's signal. */
function recorder() {
  const started: string[] = [];
  const signals = new Map<string, AbortSignal>();
  const work = (name: string) => (signal: AbortSignal) => {
    started.push(name);
    signals.set(name, signal);
  };
  return { started, signals, work };
}

describe('NewestWins', () => {
  it('runs once for five quick edits, with the last text', () => {
    const { started, work } = recorder();
    const newest = new NewestWins();
    for (const text of ['1', '2', '3', '4', '5']) {
      newest.startSoon(FILE, work(text));
      vi.advanceTimersByTime(EDIT_DELAY_MS / 5);
    }
    expect(started).toEqual([]);
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    expect(started).toEqual(['5']);
  });

  it('starts at once when asked, and drops the work that waits', () => {
    const { started, work } = recorder();
    const newest = new NewestWins();
    newest.startSoon(FILE, work('edit'));
    newest.start(FILE, work('setting'));
    expect(started).toEqual(['setting']);
    vi.advanceTimersByTime(EDIT_DELAY_MS * 2);
    expect(started).toEqual(['setting']);
  });

  it('ends running work when newer work starts, not when it begins to wait', () => {
    const { signals, work } = recorder();
    const newest = new NewestWins();
    newest.start(FILE, work('old'));
    newest.startSoon(FILE, work('new'));
    expect(signals.get('old')?.aborted).toBe(false);
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    expect(signals.get('old')?.aborted).toBe(true);
    expect(signals.get('new')?.aborted).toBe(false);
  });

  it('keeps documents apart', () => {
    const { started, signals, work } = recorder();
    const newest = new NewestWins();
    newest.start('a', work('a'));
    newest.startSoon('b', work('b'));
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    expect(started).toEqual(['a', 'b']);
    expect(signals.get('a')?.aborted).toBe(false);
  });

  it('cancel drops waiting work and ends running work', () => {
    const { started, signals, work } = recorder();
    const newest = new NewestWins();
    newest.start(FILE, work('running'));
    newest.startSoon(FILE, work('waiting'));
    newest.cancel(FILE);
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    expect(started).toEqual(['running']);
    expect(signals.get('running')?.aborted).toBe(true);
  });

  it('dispose does so for every document', () => {
    const { started, signals, work } = recorder();
    const newest = new NewestWins();
    newest.start('a', work('a'));
    newest.startSoon('b', work('b'));
    newest.dispose();
    vi.advanceTimersByTime(EDIT_DELAY_MS);
    expect(started).toEqual(['a']);
    expect(signals.get('a')?.aborted).toBe(true);
  });
});
