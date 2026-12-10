import { useRef } from 'react'
import type { PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent } from 'react'

// Долгое нажатие (палец ~0,5 с) или правый клик мышью. Обычный тап вызывает onTap.
export function useLongPress(onLongPress: () => void, onTap?: () => void, ms = 500) {
  const timer = useRef<number | null>(null)
  const fired = useRef(false)
  const start = useRef<{ x: number; y: number } | null>(null)

  function clear() {
    if (timer.current != null) window.clearTimeout(timer.current)
    timer.current = null
  }

  return {
    onPointerDown(e: ReactPointerEvent) {
      if (e.button !== 0) return
      fired.current = false
      start.current = { x: e.clientX, y: e.clientY }
      clear()
      timer.current = window.setTimeout(() => {
        fired.current = true
        timer.current = null
        if (navigator.vibrate) navigator.vibrate(15)
        onLongPress()
      }, ms)
    },
    onPointerMove(e: ReactPointerEvent) {
      const s = start.current
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) clear()
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onClick(e: ReactMouseEvent) {
      if (fired.current) {
        e.preventDefault()
        fired.current = false
        return
      }
      onTap?.()
    },
    onContextMenu(e: ReactMouseEvent) {
      e.preventDefault()
      clear()
      if (!fired.current) onLongPress()
      fired.current = false
    },
  }
}
