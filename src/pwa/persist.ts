// Просим браузер не удалять данные IndexedDB при нехватке места (важно для iOS).
// Без ошибок: если API нет или отказано, приложение работает как раньше.
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      return await navigator.storage.persist()
    }
  } catch {
    // молча
  }
  return false
}
