// Тема оформления: тёмная (по умолчанию), светлая или как в системе.
// Выбор хранится только на этом устройстве (localStorage), в синхронизацию не попадает.

export type ThemeChoice = 'dark' | 'light' | 'system'

const KEY = 'sport-theme'

export const THEME_LABELS: Record<ThemeChoice, string> = {
  dark: 'Тёмная',
  light: 'Светлая',
  system: 'Как в системе',
}

export function getTheme(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'light' || value === 'system' ? value : 'dark'
  } catch {
    return 'dark'
  }
}

export function applyTheme(choice: ThemeChoice): void {
  document.documentElement.dataset.theme = choice
  try {
    localStorage.setItem(KEY, choice)
  } catch {
    // Хранилище недоступно (например, приватный режим): тема работает до перезагрузки.
  }
}
