import { db } from '../db/db'
import { nowIso } from '../domain/base'
import { GitHubError, type GitHubClient } from './github'
import { parseFileContent, resolvePath, serializeFile, type FileSpec } from './layout'
import type { SyncConfig } from './secrets'

export interface SyncResult {
  ok: boolean
  error?: string
}

type PushOutcome = 'ok' | 'unauthorized' | 'rate-limited' | 'network-error' | 'retries-exhausted'

function commitMessage(path: string): string {
  if (path === 'profile.json') return 'profile: update'
  if (path.startsWith('workouts/')) return `workouts: update ${path}`
  if (path.startsWith('nutrition/entries/')) return `nutrition: update ${path}`
  return `sync: ${path}`
}

// Push: последовательно, по одному файлу из outbox; при 409/422 — слить и повторить.
export async function pushAll(client: GitHubClient, cfg: SyncConfig): Promise<SyncResult> {
  const outbox = await db.outbox.toArray()
  const paths = [...new Set(outbox.map((o) => o.path))]

  for (const path of paths) {
    const spec = resolvePath(path)
    if (!spec) {
      // Не наш файл (например, README.md) — снять с очереди.
      await db.outbox.delete(path)
      continue
    }
    const outcome = await pushFile(client, cfg, spec)
    if (outcome === 'unauthorized') return { ok: false, error: 'Токен недействителен' }
    if (outcome === 'rate-limited') return { ok: false, error: 'Превышен лимит запросов GitHub' }
    if (outcome === 'network-error') return { ok: false, error: 'Сетевая ошибка' }
    if (outcome === 'retries-exhausted') return { ok: false, error: 'Не удалось слить конфликт файла' }
  }
  return { ok: true }
}

async function pushFile(client: GitHubClient, cfg: SyncConfig, spec: FileSpec): Promise<PushOutcome> {
  const known = await db.syncFiles.get(spec.path)
  let sha = known?.sha
  let content = serializeFile(await spec.read())

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await client.putFile(
        cfg.owner,
        cfg.repo,
        spec.path,
        content,
        sha,
        commitMessage(spec.path),
        cfg.branch,
      )
      await db.syncFiles.put({ path: spec.path, sha: res.sha, syncedAt: nowIso() })
      await db.outbox.delete(spec.path)
      return 'ok'
    } catch (e) {
      if (e instanceof GitHubError) {
        if (e.status === 401) return 'unauthorized'
        if (e.status === 403 || e.status === 429) return 'rate-limited'
        if (e.status === 409 || e.status === 422) {
          // Файл изменился на другом устройстве: скачать, слить по записям, повторить.
          try {
            const remote = await client.getFile(cfg.owner, cfg.repo, spec.path)
            if (remote.content != null) {
              await spec.merge(parseFileContent(remote.content))
            }
            content = serializeFile(await spec.read())
            sha = remote.sha
            continue
          } catch {
            return 'network-error'
          }
        }
      }
      return 'network-error'
    }
  }
  return 'retries-exhausted'
}

// Pull: дерево → скачать только изменившиеся файлы → слить по записям.
export async function pullAll(client: GitHubClient, cfg: SyncConfig): Promise<SyncResult> {
  let tree
  try {
    tree = await client.getTree(cfg.owner, cfg.repo, cfg.branch)
  } catch (e) {
    return { ok: false, error: errorMessage(e) }
  }

  for (const entry of tree) {
    const spec = resolvePath(entry.path)
    if (!spec) continue
    const known = await db.syncFiles.get(entry.path)
    if (known?.sha === entry.sha) continue
    try {
      const file = await client.getFile(cfg.owner, cfg.repo, entry.path)
      if (file.content == null) continue
      await spec.merge(parseFileContent(file.content))
      await db.syncFiles.put({ path: entry.path, sha: file.sha, syncedAt: nowIso() })
      // Если файл был в outbox (локальные правки) — запись остаётся, push отправит слияние.
    } catch (e) {
      return { ok: false, error: errorMessage(e) }
    }
  }
  return { ok: true }
}

export function errorMessage(e: unknown): string {
  if (e instanceof GitHubError) {
    if (e.status === 401) return 'Токен недействителен'
    if (e.status === 403 || e.status === 429) return 'Превышен лимит запросов GitHub'
    if (e.status === 404) return 'Репозиторий не найден'
  }
  return 'Сетевая ошибка'
}
