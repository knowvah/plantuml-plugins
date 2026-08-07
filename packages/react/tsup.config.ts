import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.tsx', 'src/style.css'],
  format: ['esm'],
  dts: true,
  clean: true,
  treeshake: true,
  external: ['react', '@knowvah/plantuml-core'],
});
