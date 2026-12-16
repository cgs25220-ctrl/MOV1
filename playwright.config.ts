import { defineConfig, devices } from '@playwright/test';

const projects = [
  {
    name: 'chromium-desktop',
    use: { ...devices['Desktop Chrome'] }
  },
  ...(process.env.RUN_WEBKIT === '1'
    ? [
        {
          name: 'chromium-android',
          use: { ...devices['Pixel 5'], browserName: 'chromium' as const }
        },
        {
          name: 'webkit-iphone',
          use: { ...devices['iPhone 13'], browserName: 'webkit' as const }
        }
      ]
    : [])
];

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    headless: true
  },
  projects,
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1',
    url: 'http://127.0.0.1:4173/MOV1/',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000
  }
});
