import type { ReactNode } from 'react'
import SyncIndicator from './SyncIndicator'
import styles from './Page.module.css'

interface PageProps {
  title: string
  children: ReactNode
  // Кнопка в углу шапки (например, «Статистика»).
  action?: ReactNode
}

export default function Page({ title, children, action }: PageProps) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{title}</h1>
        <div className={styles.side}>
          {action}
          <SyncIndicator />
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  )
}
