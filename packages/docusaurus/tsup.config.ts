import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', client: 'src/client.ts' },
  format: ['esm'],
  dts: true,
  clean: true,
  treeshake: true,
  external: ['@knowvah/plantuml-core', '@knowvah/plantuml-react', 'unist-util-visit', 'react'],
});
