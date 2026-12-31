// SPDX-License-Identifier: MIT
/**
 * Asks the grammar whether a diagram is valid, which takes milliseconds because
 * nothing is laid out. Its model is 3.8 MB, so it is read on the first question,
 * once per thread. No `vscode` dependency.
 */
import { accepts, loadEngine, type EngineModel } from '@knowvah/plantuml-grammar';

/** The grammar is a shortcut. When it is slow, the engine is asked instead. */
const TIMEOUT_MS = 2_000;

let model: EngineModel | undefined;

function loadModel(): EngineModel {
  // The build puts the file beside the bundle and points this line at it.
  return loadEngine(require('@knowvah/plantuml-grammar/plantuml.engine.json'));
}

/** Whether the grammar is sure that this `@start…@end` block is valid. */
export function grammarAccepts(block: string): boolean {
  try {
    model ??= loadModel();
    return accepts(model, block, { raw: true, timeoutMs: TIMEOUT_MS }).accepted;
  } catch {
    // Not an answer. The engine decides.
    return false;
  }
}
