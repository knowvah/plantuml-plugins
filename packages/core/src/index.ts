/**
 * The `.` export: Node build-time rendering plus the shared pure helpers and
 * option types. Browsers want `@knowvah/plantuml-core/browser` instead — this
 * entry point reaches for `node:fs`, `node:path` and `node:child_process`.
 */
export * from './shared.js';
export * from './render.js';
