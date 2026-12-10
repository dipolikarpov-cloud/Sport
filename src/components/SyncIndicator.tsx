import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { getSyncConfig } from '../sync/secrets'
import { useSyncStatus } from '../sync/controller'
import styles from './SyncIndicator.module.css'

export default function SyncIndicator() {
  const navigate = useNavigate()
  const config = useLiveQuery(() => getSyncConfig(), [])
  const queue = useLiveQuery(() => db.outbox.count(), [], 0)
  const { phase, error } = useSyncStatus()

  let color = 'off'
  let label = 'Синхронизация не настроена'
  if (config) {
    if (phase === 'error') {
      color = 'error'
      label = error ?? 'Ошибка синхронизации'
    } else if (phase === 'syncing' || (queue ?? 0) > 0) {
      color = 'pending'
      label = 'Есть неотправленные изменения'
    } else {
      color = 'ok'
      label = 'Всё синхронизировано'
    }
  }

  return (
    <button
      type="button"
      className={styles.wrap}
      onClick={() => navigate('/profile')}
      aria-label={label}
      title={label}
    >
      <span className={`${styles.dot} ${styles[color]}`} />
    </button>
  )
}
