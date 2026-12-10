import { useEffect, useState } from 'react'

// Текущее время с тиком раз в секунду, пока active = true.
// Таймеры считаются от timestamp (а не накоплением тиков) — тик только перерисовывает.
export function useNow(active = true): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [active])
  return now
}
