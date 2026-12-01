import { defineConfig } from '@playwright/test';

const port = Number(process.env.HBS_E2E_PORT ?? 43871);
const python = process.env.HBS_TEST_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure',
    channel: process.env.HBS_TEST_BROWSER_CHANNEL || undefined,
  },
  webServer: {
    command: `npm run build -- --base / --outDir dist-e2e/${port} && "${python}" e2e/server.py ${port}`,
    url: `http://127.0.0.1:${port}/health`,
    timeout: 120000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    env: { VITE_API_BASE_URL: '/api/v1' },
  },
});
