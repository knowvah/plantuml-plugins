import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    client: 'src/client.ts',
    'markdown-it': 'src/markdown-it.ts',
  },
  format: ['esm'],
  dts: true,
  clean: true,
  treeshake: true,
  external: ['markdown-it', '@knowvah/plantuml-core', '@knowvah/plantuml-markdown-it'],
});
