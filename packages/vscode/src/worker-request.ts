// SPDX-License-Identifier: MIT
/**
 * What the host and the render worker say to each other, and how the host asks:
 * with a time limit, and a signal that ends the request. No `vscode` dependency.
 */
import type { Worker } from 'node:worker_threads';
import type { ThemeName } from '@knowvah/plantuml-core';
import type { DiagramXdot } from '@knowvah/plantuml-core/browser';
import type { Problem } from './check.js';

/** What to draw. */
export interface RenderRequest {
  source: string;
  theme?: ThemeName;
  /** The folder relative `!include`s resolve against. Unset for unsaved files. */
  basePath?: string;
}

export type CheckRequest = Omit<RenderRequest, 'theme'>;

export interface XdotRequest extends CheckRequest {
  /** A page of the diagram, counted from 0. */
  page: number;
}

/** What the host posts to the worker, by `kind`. */
export type WorkerRequest =
  | ({ kind: 'render' } & RenderRequest)
  | ({ kind: 'check' } & CheckRequest)
  | ({ kind: 'xdot' } & XdotRequest);

export interface Failure {
  ok: false;
  message: string;
  /** The time limit ended it. */
  timedOut?: true;
}

/** What the worker posts back. */
export type RenderResponse = { ok: true; svg: string } | Failure;
export type CheckResponse = { ok: true; problems: Problem[] } | Failure;
export type XdotResponse = { ok: true; result: DiagramXdot } | Failure;

export interface AskOptions {
  timeoutMs: number;
  /** Ends the request, and the thread, when it aborts. */
  signal?: AbortSignal;
}

/** The answer to a request that was ended. Not worth showing. */
export const ENDED: Failure = { ok: false, message: 'The request was ended.' };

/**
 * Asks `worker`, which must not be busy. Never rejects. The thread is ended when
 * the time is up or `signal` aborts, since nothing else stops a layout.
 */
export function ask<T>(
  worker: Worker,
  request: WorkerRequest,
  { timeoutMs, signal }: AskOptions,
): Promise<T | Failure> {
  return new Promise((resolve) => {
    const finish = (answer: T | Failure): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      worker.off('message', finish).off('error', onError).off('exit', onExit);
      resolve(answer);
    };
    const end = (reason: Failure): void => {
      finish(reason);
      void worker.terminate();
    };
    const onAbort = (): void => end(ENDED);
    const onError = (error: Error): void => end({ ok: false, message: error.message });
    // Without an answer, as when the host ends the thread.
    const onExit = (): void => finish(ENDED);
    const timer = setTimeout(() => end(timedOut(timeoutMs)), timeoutMs);
    signal?.addEventListener('abort', onAbort);
    worker.on('message', finish).on('error', onError).on('exit', onExit);
    worker.postMessage(request);
  });
}

function timedOut(timeoutMs: number): Failure {
  const message = `Rendering exceeded the ${timeoutMs} ms timeout and was aborted.`;
  return { ok: false, message, timedOut: true };
}
