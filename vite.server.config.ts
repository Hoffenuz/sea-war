import { defineConfig } from 'vite';

// Server bitta faylga yig'iladi: serverda faqat Node kerak, node_modules ham, yig'ish ham yo'q
export default defineConfig({
  ssr: { noExternal: true },
  build: { ssr: 'server/main.ts', outDir: 'dist-server', target: 'node24', rolldownOptions: { output: { entryFileNames: 'mavj.mjs', format: 'es' } } },
  publicDir: false,
});
