import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import {
  checkConnection,
  DEV_MODE,
  syncNow,
  useSyncStatus,
} from '../../sync/controller'
import { clearSyncConfig, getSyncConfig, saveSyncConfig } from '../../sync/secrets'
import Button from '../../ui/Button'
import Field from '../../ui/Field'
import styles from './SyncSettings.module.css'

export default function SyncSettings() {
  const config = useLiveQuery(() => getSyncConfig(), [])
  const queue = useLiveQuery(() => db.outbox.count(), [], 0)
  const { phase, error, lastSyncedAt } = useSyncStatus()

  const [editing, setEditing] = useState(false)
  const [token, setToken] = useState('')
  const [owner, setOwner] = useState('')
  const [repo, setRepo] = useState('')
  const [branch, setBranch] = useState('main')
  const [showToken, setShowToken] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const showForm = !config || editing

  async function handleCheck() {
    setMessage(null)
    setBusy(true)
    try {
      const res = await checkConnection({ token, owner, repo, branch: branch || 'main' })
      if (!res.ok) {
        setMessage(res.error ?? 'Не удалось подключиться')
      } else if (res.isPrivate === false) {
        setMessage('⚠️ Внимание: репозиторий публичный — ваши данные будут видны всем.')
      } else {
        setMessage('Подключение работает, репозиторий приватный.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleSave() {
    if (!token.trim() || !owner.trim() || !repo.trim()) {
      setMessage('Заполните токен, владельца и имя репозитория')
      return
    }
    await saveSyncConfig({ token: token.trim(), owner, repo, branch: branch.trim() || 'main' })
    setMessage('Настройки сохранены')
    setEditing(false)
  }

  async function handleSyncNow() {
    setMessage(null)
    setBusy(true)
    try {
      const ok = await syncNow()
      setMessage(ok ? 'Синхронизация завершена' : 'Синхронизация не удалась')
    } finally {
      setBusy(false)
    }
  }

  async function handleRemove() {
    if (!window.confirm('Удалить токен и настройки синхронизации с этого устройства?')) return
    await clearSyncConfig()
    setToken('')
    setOwner('')
    setRepo('')
    setMessage('Токен удалён')
  }

  const statusText =
    phase === 'syncing'
      ? 'Синхронизация…'
      : phase === 'error'
        ? (error ?? 'Ошибка')
        : (queue ?? 0) > 0
          ? `В очереди: ${queue}`
          : 'Всё синхронизировано'

  return (
    <div>
      {DEV_MODE && <p className={styles.warn}>Dev-режим: автосинхронизация выключена. Пользуйтесь «Синхронизировать сейчас».</p>}

      {showForm ? (
        <>
          <Field label="Токен">
            <div className={styles.tokenRow}>
              <input
                className="formControl"
                type={showToken ? 'text' : 'password'}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="github_pat_…"
                autoComplete="off"
              />
              <button type="button" className={styles.linkBtn} onClick={() => setShowToken((v) => !v)}>
                {showToken ? 'Скрыть' : 'Показать'}
              </button>
            </div>
            <p className={styles.hint}>Токен хранится только на этом устройстве. Сохраните его в менеджере паролей.</p>
          </Field>
          <Field label="Владелец">
            <input className="formControl" value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="dipolikarpov-cloud" />
          </Field>
          <Field label="Репозиторий">
            <input className="formControl" value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="Sport-Data" />
          </Field>
          <Field label="Ветка">
            <input className="formControl" value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="main" />
          </Field>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => void handleCheck()} disabled={busy}>
              Проверить подключение
            </Button>
            <Button onClick={() => void handleSave()} disabled={busy}>
              Сохранить
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className={styles.statusRow}>
            <span className={styles.statusLabel}>Статус</span>
            <span className={styles.statusValue}>{statusText}</span>
          </div>
          {lastSyncedAt && (
            <div className={styles.statusRow}>
              <span className={styles.statusLabel}>Последняя синхронизация</span>
              <span className={styles.statusValue}>{new Date(lastSyncedAt).toLocaleTimeString('ru')}</span>
            </div>
          )}
          <div className={styles.statusRow}>
            <span className={styles.statusLabel}>Репозиторий</span>
            <span className={styles.statusValue}>
              {config.owner}/{config.repo} · {config.branch}
            </span>
          </div>
          <div className={styles.actions}>
            <Button onClick={() => void handleSyncNow()} disabled={busy}>
              Синхронизировать сейчас
            </Button>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Изменить
            </Button>
            <Button variant="danger" onClick={() => void handleRemove()}>
              Удалить токен
            </Button>
          </div>
        </>
      )}

      {message && <p className={styles.message}>{message}</p>}
    </div>
  )
}
