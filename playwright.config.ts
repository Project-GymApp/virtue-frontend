import { defineConfig, devices } from '@playwright/test'

/** Stories against the running platform: start the services first, see README. */
export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
  webServer: [
    { command: 'pnpm dev', url: 'http://localhost:5173', reuseExistingServer: true },
    // The built client (CSP on, service worker registered) for what only the build does.
    { command: 'pnpm build && pnpm preview', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 180_000 },
    { command: 'pnpm dev:console', url: 'http://localhost:5174', reuseExistingServer: true },
    { command: 'pnpm build:console && pnpm preview:console', url: 'http://localhost:4174', reuseExistingServer: true, timeout: 180_000 },
  ],
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /(pwa|timing)\.spec\.ts/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: /(pwa|timing)\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true }, testIgnore: /(pwa|timing)\.spec\.ts/ },
    { name: 'built', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4173' }, testMatch: /(pwa|a11y|timing)\.spec\.ts/ },
  ],
})
