import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { index: 'src/index.ts', client: 'src/client.ts' },
  format: ['esm'],
  target: 'es2022',
  dts: true,
  clean: true,
  fixedExtension: false,
  deps: { neverBundle: ['@knowvah/plantuml-core', '@knowvah/plantuml-react', 'unist-util-visit', 'react'] },
});
