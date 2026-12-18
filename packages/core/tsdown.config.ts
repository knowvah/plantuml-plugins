import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'browser/index': 'src/browser.ts',
    'element/index': 'src/element.ts',
  },
  format: ['esm'],
  target: 'es2022',
  dts: true,
  clean: true,
  fixedExtension: false,
  // The engine and its stdlib bundles resolve through the consumer's own
  // install (link: to the unpublished sibling repo, for now); node builtins
  // stay external so browser/ and element/ never pull them in.
  deps: {
    neverBundle: [
      '@knowvah/plantuml-ts',
      /^@knowvah\/plantuml-stdlib/,
      'node:fs',
      'node:fs/promises',
      'node:path',
      'node:url',
      'node:worker_threads',
    ],
  },
});
