// Тема оформления: светлая (по умолчанию), тёмная или как в системе.
// Выбор хранится только на этом устройстве (localStorage), в синхронизацию не попадает.

export type ThemeChoice = 'light' | 'dark' | 'system'

// Новый ключ: старый 'sport-theme' записывался автоматически при каждом запуске
// (там почти всегда 'dark'), поэтому явным выбором его считать нельзя.
const KEY = 'sport-theme-v2'
const LEGACY_KEY = 'sport-theme'

export const THEME_LABELS: Record<ThemeChoice, string> = {
  light: 'Светлая',
  dark: 'Тёмная',
  system: 'Как в системе',
}

function isChoice(value: string | null): value is ThemeChoice {
  return value === 'light' || value === 'dark' || value === 'system'
}

export function getTheme(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY)
    if (isChoice(value)) return value
    // Из старого ключа переносим только «как в системе» — это точно выбирали руками.
    if (localStorage.getItem(LEGACY_KEY) === 'system') return 'system'
    return 'light'
  } catch {
    return 'light'
  }
}

// Применить тему на странице; persist=true — пользователь выбрал её сам.
export function applyTheme(choice: ThemeChoice, persist = true): void {
  document.documentElement.dataset.theme = choice
  if (!persist) return
  try {
    localStorage.setItem(KEY, choice)
  } catch {
    // Хранилище недоступно (например, приватный режим): тема работает до перезагрузки.
  }
}
