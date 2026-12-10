import type { ReactNode } from 'react'
import styles from './Sheet.module.css'

interface SheetProps {
  title: string
  onClose: () => void
  children: ReactNode
}

// Нижний лист: затемнение + панель. Закрывается по «Закрыть» и тапу по фону.
export default function Sheet({ title, onClose, children }: SheetProps) {
  return (
    <div className={styles.overlay} onClick={onClose} role="presentation">
      <div className={styles.panel} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <h2 className={styles.title}>{title}</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Закрыть">
            ×
          </button>
        </header>
        <div className={styles.body}>{children}</div>
      </div>
    </div>
  )
}
