import { defineConfig } from '@playwright/test';

// Yig'ilgan sahifa haqiqiy Chrome'da, videokarta bilan ochiladi: WebGPU va WebGL 2 alohida tekshiriladi
// SAYT=https://… berilsa, shu kompyuterdagi nusxa emas, internetdagi sayt tekshiriladi
const site = process.env.SAYT;

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  workers: 4,
  timeout: 60_000,
  reporter: 'line',
  use: {
    actionTimeout: 10_000,
    baseURL: site ?? 'http://localhost:4174',
    channel: 'chrome',
    launchOptions: { args: ['--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] },
  },
  // O'yin va onlayn server shu yerda ochiladi: haqiqiy saytdagi janglarga tegilmaydi
  webServer: site ? undefined : [
    { command: 'npm run server', url: 'http://127.0.0.1:8787/holat', reuseExistingServer: true },
    { command: 'npm run telefon -- --port 4174', url: 'http://localhost:4174', reuseExistingServer: true, env: { MAVJ_SERVER: 'http://127.0.0.1:8787' } },
  ],
});
