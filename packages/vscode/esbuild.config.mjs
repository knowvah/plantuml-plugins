// SPDX-License-Identifier: MIT
// Bundle the extension host and the render worker into single CJS files.
// `vscode` is provided by the runtime and must stay external; everything else
// (@knowvah/plantuml-core, @knowvah/plantuml-markdown-it, and the whole
// @knowvah/plantuml-engine engine) is inlined so the .vsix ships with no
// node_modules.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { bundledPackages, formatNotices } from './scripts/notices.ts';

const root = fileURLToPath(new URL('.', import.meta.url));

const watch = process.argv.includes('--watch');

/** @type {import('esbuild').BuildOptions} */
const options = {
  absWorkingDir: root,
  metafile: true,
  // extension.ts → the host; render-worker.ts → the terminable render thread.
  entryPoints: {
    extension: 'src/extension.ts',
    'render-worker': 'src/render-worker.ts',
  },
  outdir: 'dist',
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node20',
  external: ['vscode'],
  sourcemap: true,
  minify: !watch,
  logLevel: 'info',
  // plantuml-core's `import.meta.url` lives only in its child-process timeout
  // helper, which this extension never invokes — it isolates renders with a
  // worker thread instead (D9), and configures no `timeout`. Silence the benign
  // "import.meta in CJS" warning for that dead path.
  logOverride: { 'empty-import-meta': 'silent' },
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('[plantuml-vscode] watching…');
} else {
  const { metafile } = await esbuild.build(options);
  const notices = formatNotices(bundledPackages(metafile, root));
  writeFileSync(new URL('THIRD_PARTY_NOTICES.txt', import.meta.url), notices);
}
