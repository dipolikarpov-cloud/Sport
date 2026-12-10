# Спорт

Личное спортивное приложение (PWA): анатомия мышц, счётчик тренировки, программы, питание, профиль.

Техдокументация и план разработки — в `~/Documents/Спорт/` (файлы `01`–`10`, рабочая папка `_work/`).

## Запуск

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # юнит-тесты (Vitest)
npm run build    # продакшн-сборка (base /Sport/)
npm run lint     # oxlint
```

## Стек

Vite + React + TypeScript, react-router-dom (HashRouter), CSS Modules, CSS-переменные для темы, Vitest + Playwright.
