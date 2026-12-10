import styles from './SyncIndicator.module.css'

// Индикатор синхронизации. Сама синхронизация появится на этапе 6,
// пока это неактивная точка-заглушка: место в шапке зарезервировано.
export default function SyncIndicator() {
  return (
    <span className={styles.wrap} role="status" aria-label="Синхронизация не настроена">
      <span className={styles.dot} />
    </span>
  )
}
