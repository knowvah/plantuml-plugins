import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { cli: 'src/cli.ts' },
  format: ['esm'],
  target: 'es2022',
  dts: false,
  clean: true,
  fixedExtension: false,
  deps: { neverBundle: ['markdown-it', '@knowvah/plantuml-core'] },
});
