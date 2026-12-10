import { defineConfig } from '@playwright/test'

// e2e-тесты и установка браузеров (npx playwright install) отложены до этапов,
// где они нужны. Конфиг готов заранее.
export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 390, height: 844 },
    locale: 'ru-RU',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
})
