// SPDX-License-Identifier: MIT
/**
 * Build the self-contained browser bundle the JetBrains plugin loads into JCEF.
 *
 * Everything is inlined — `@knowvah/plantuml-core/browser` and the whole
 * `@knowvah/plantuml-engine` engine — because the plugin ships as a zip and JCEF
 * gets no module loader and no network. One IIFE, no imports, no fetches at
 * load time.
 *
 * The output is **committed** to the repository (D4): `./gradlew runIde` then
 * works on a machine with no Node toolchain at all, the same way shipping
 * Mermaid plugins vendor `mermaid.min.js`. A committed generated file goes
 * stale silently, so this script also writes a `.sha256` sidecar that Gradle
 * checks — staleness fails the build instead of shipping.
 *
 * Refresh after any change to plantuml-core:  pnpm run bundle
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, 'src', 'main', 'resources', 'plantuml');
const BUNDLE = join(OUT_DIR, 'plantuml-bundle.js');
const SIDECAR = `${BUNDLE}.sha256`;

const watch = process.argv.includes('--watch');

/**
 * The bundle's only job is to put the render functions on `window`. bridge.js —
 * a separate, unbundled resource — drives it. Keeping them apart means the
 * bridge stays readable and hand-editable while the 2.6 MB engine stays a build
 * artifact.
 */
const ENTRY = [
  "import { loadElk, renderDiagram } from '@knowvah/plantuml-core/browser';",
  'window.PlantUmlCore = { loadElk, renderDiagram };',
].join('\n');

/** @type {import('esbuild').BuildOptions} */
const options = {
  stdin: { contents: ENTRY, resolveDir: HERE, loader: 'js' },
  outfile: BUNDLE,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  minify: !watch,
  // No sourcemap: it would double the plugin artifact for a file nobody
  // debugs from inside the IDE's JCEF panel.
  sourcemap: false,
  logLevel: 'info',
};

async function writeSidecar() {
  const bytes = await readFile(BUNDLE);
  const hash = createHash('sha256').update(bytes).digest('hex');
  // Trailing newline, `<hash>  <name>` — the shape `shasum -c` reads, so the
  // sidecar can be checked by hand as well as by Gradle.
  await writeFile(SIDECAR, `${hash}  plantuml-bundle.js\n`);
  console.log(`[plantuml-jetbrains] ${(bytes.length / 1024).toFixed(0)} KB  sha256 ${hash.slice(0, 16)}…`);
}

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('[plantuml-jetbrains] watching…');
} else {
  await esbuild.build(options);
  await writeSidecar();
}
