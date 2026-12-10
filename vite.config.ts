import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// base '/Sport/' нужен для GitHub Pages. В dev оставляем '/',
// чтобы приложение открывалось на http://localhost:5173 (см. stage-0.md).
export default defineConfig(({ command }) => ({
  plugins: [react()],
  base: command === 'build' ? '/Sport/' : '/',
}))
