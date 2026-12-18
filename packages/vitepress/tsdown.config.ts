import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    client: 'src/client.ts',
    'markdown-it': 'src/markdown-it.ts',
  },
  format: ['esm'],
  target: 'es2022',
  dts: true,
  clean: true,
  fixedExtension: false,
  deps: { neverBundle: ['markdown-it', '@knowvah/plantuml-core', '@knowvah/plantuml-markdown-it'] },
});
