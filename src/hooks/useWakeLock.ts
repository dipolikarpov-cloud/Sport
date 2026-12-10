import { useEffect } from 'react'

// Опция «Не гасить экран» через Wake Lock API. Без ошибок, если API нет.
export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    let sentinel: { release: () => Promise<void> } | undefined
    let cancelled = false

    async function request() {
      try {
        if (navigator.wakeLock) {
          sentinel = await navigator.wakeLock.request('screen')
        }
      } catch {
        // не поддерживается или отказано — молча
      }
    }

    void request()
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !cancelled) void request()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void sentinel?.release()
    }
  }, [enabled])
}
