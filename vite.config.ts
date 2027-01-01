import { defineConfig } from 'vite';

// Onlayn jang serveri. Sinovlar shu kompyuterdagi serverga ulanadi: MAVJ_SERVER=http://127.0.0.1:8787
const proxy = { '/jang': { target: process.env.MAVJ_SERVER ?? 'https://game.izlanish.uz', ws: true, changeOrigin: true } };

export default defineConfig({
  base: './',
  // index.html — o'yin, sinov.html — tezlik sinovi
  build: { target: 'es2023', chunkSizeWarningLimit: 1200, rolldownOptions: { input: ['index.html', 'sinov.html'] } },
  // Telefon shu kompyuterga Wi-Fi orqali ulanadi: «npm run telefon»
  server: { proxy },
  preview: { port: 4173, strictPort: true, proxy },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
} as Parameters<typeof defineConfig>[0]);
