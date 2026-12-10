import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
// base '/Sport/' нужен для GitHub Pages. В dev оставляем '/',
// чтобы приложение открывалось на http://localhost:5173 (см. stage-0.md).
export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    VitePWA({
      // Новая версия ждёт нажатия «Обновить» (см. features/pwa/UpdatePrompt).
      registerType: 'prompt',
      // Регистрацию SW делает хук useRegisterSW, поэтому автоинъекцию выключаем.
      injectRegister: null,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Спорт',
        short_name: 'Спорт',
        description: 'Личный спортивный ассистент: тренировки, питание, статистика',
        lang: 'ru',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f4f6fb',
        theme_color: '#f4f6fb',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Оболочка приложения целиком в кэше: работает без сети.
        // Данные пользователя лежат в IndexedDB, а не в кэше SW, поэтому обновления их не трогают.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  base: command === 'build' ? '/Sport/' : '/',
}))
