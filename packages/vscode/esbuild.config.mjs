// SPDX-License-Identifier: MIT
// Bundle the extension host and the render worker into single CJS files.
// `vscode` is provided by the runtime and must stay external; everything else
// (@knowvah/plantuml-core, @knowvah/plantuml-markdown-it, and the whole
// @knowvah/plantuml-engine engine) is inlined so the .vsix ships with no
// node_modules.
import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

/** @type {import('esbuild').BuildOptions} */
const options = {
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
  await esbuild.build(options);
}
