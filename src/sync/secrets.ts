import { db } from '../db/db'

// Токен и настройки репозитория хранятся ТОЛЬКО в таблице secrets (IndexedDB).
// Никогда не попадают в экспорт JSON, код, логи или репозиторий данных.
export interface SyncConfig {
  token: string
  owner: string
  repo: string
  branch: string
}

const KEYS = {
  token: 'github.token',
  owner: 'github.owner',
  repo: 'github.repo',
  branch: 'github.branch',
} as const

async function getValue(key: string): Promise<string | undefined> {
  const row = await db.secrets.get(key)
  return typeof row?.value === 'string' ? row.value : undefined
}

export async function getSyncConfig(): Promise<SyncConfig | null> {
  const token = await getValue(KEYS.token)
  const owner = await getValue(KEYS.owner)
  const repo = await getValue(KEYS.repo)
  const branch = (await getValue(KEYS.branch)) ?? 'main'
  if (!token || !owner || !repo) return null
  return { token, owner, repo, branch }
}

export async function isConfigured(): Promise<boolean> {
  return (await getSyncConfig()) !== null
}

export async function saveSyncConfig(config: SyncConfig): Promise<void> {
  await db.secrets.put({ key: KEYS.token, value: config.token })
  await db.secrets.put({ key: KEYS.owner, value: config.owner.trim() })
  await db.secrets.put({ key: KEYS.repo, value: config.repo.trim() })
  await db.secrets.put({ key: KEYS.branch, value: config.branch.trim() || 'main' })
}

export async function clearSyncConfig(): Promise<void> {
  await db.secrets.bulkDelete([KEYS.token, KEYS.owner, KEYS.repo, KEYS.branch])
}
