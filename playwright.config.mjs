import { defineConfig, devices } from '@playwright/test';

const webgl = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
export default defineConfig({
  testDir: 'tests',
  timeout: process.env.CI ? 180_000 : 90_000,      // CI draws the room in software
  expect: { timeout: process.env.CI ? 30_000 : 15_000 },
  workers: process.env.CI ? 2 : 3,
  fullyParallel: true,
  retries: 0,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4175/', viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' },
  webServer: { command: 'python3 -m http.server 4175 --bind 127.0.0.1', port: 4175, reuseExistingServer: true, stdout: 'ignore', stderr: 'ignore' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions: { args: webgl } } },
    // These two check layout, keyboard use and the flat room, which need no GPU.
    { name: 'firefox', testMatch: 'interface.spec.mjs', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } },
    { name: 'webkit', testMatch: 'interface.spec.mjs', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
  ],
});
