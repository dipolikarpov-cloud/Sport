import { useRegisterSW } from 'virtual:pwa-register/react'
import styles from './UpdatePrompt.module.css'

// Плашка «Доступно обновление». Обновление не трогает данные: они лежат в IndexedDB.
export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) return null

  return (
    <div className={styles.banner} role="status">
      <span>Доступна новая версия</span>
      <div className={styles.actions}>
        <button type="button" className={styles.later} onClick={() => setNeedRefresh(false)}>
          Позже
        </button>
        <button type="button" className={styles.update} onClick={() => void updateServiceWorker(true)}>
          Обновить
        </button>
      </div>
    </div>
  )
}
