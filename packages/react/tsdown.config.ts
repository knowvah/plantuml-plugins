import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { index: 'src/index.tsx' },
  format: ['esm'],
  target: 'es2022',
  dts: true,
  clean: true,
  copy: [{ from: 'src/style.css', to: 'dist' }],
  fixedExtension: false,
  deps: { neverBundle: ['react', '@knowvah/plantuml-core'] },
});
