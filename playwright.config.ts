import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60000,
  workers: 2,
  fullyParallel: true,
  use: {
    baseURL: 'http://localhost:4174/space-chart/',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'computer', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  webServer: { command: 'npx vite build && npx vite preview --port 4174 --strictPort', url: 'http://localhost:4174/space-chart/', reuseExistingServer: false },
})
