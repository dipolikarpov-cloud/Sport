import type { ReactNode } from 'react'
import SyncIndicator from './SyncIndicator'
import styles from './Page.module.css'

interface PageProps {
  title: string
  children: ReactNode
}

export default function Page({ title, children }: PageProps) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{title}</h1>
        <SyncIndicator />
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  )
}
