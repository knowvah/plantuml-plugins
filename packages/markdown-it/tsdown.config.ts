import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { index: 'src/index.ts' },
  format: ['esm'],
  target: 'es2022',
  dts: true,
  clean: true,
  fixedExtension: false,
  deps: { neverBundle: ['markdown-it', '@knowvah/plantuml-core'] },
});
