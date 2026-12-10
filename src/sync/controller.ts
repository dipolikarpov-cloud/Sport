import { useSyncExternalStore } from 'react'
import { db } from '../db/db'
import { nowIso } from '../domain/base'
import { createGitHubClient, type GitHubClient } from './github'
import { errorMessage, pullAll, pushAll } from './engine'
import { getSyncConfig, type SyncConfig } from './secrets'

export type SyncPhase = 'idle' | 'syncing' | 'error'

export interface SyncState {
  phase: SyncPhase
  error: string | null
  lastSyncedAt: string | null
}

// Авто-синхронизация в dev-режиме выключена по умолчанию (ручная — работает).
export const DEV_MODE = (import.meta.env?.DEV as boolean | undefined) === true

let state: SyncState = { phase: 'idle', error: null, lastSyncedAt: null }
const listeners = new Set<() => void>()

function setState(patch: Partial<SyncState>): void {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}

export function subscribeSync(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getSyncSnapshot(): SyncState {
  return state
}

export function useSyncStatus(): SyncState {
  return useSyncExternalStore(subscribeSync, getSyncSnapshot)
}

// Для тестов — подменить фабрику клиента.
type ClientFactory = (token: string) => GitHubClient
let clientFactory: ClientFactory = (token) => createGitHubClient(token)
export function setClientFactoryForTests(factory: ClientFactory): void {
  clientFactory = factory
}

const SKIPPED = Symbol('skipped')

// Web Locks: синк идёт в одной вкладке (ifAvailable — пропускаем, если занята).
async function withLock<T>(fn: () => Promise<T>): Promise<T | typeof SKIPPED> {
  const nav = (typeof navigator !== 'undefined' ? navigator : undefined) as
    | { locks?: { request: (name: string, opts: { ifAvailable: boolean }, cb: (lock: unknown) => Promise<T>) => Promise<T> } }
    | undefined
  if (nav?.locks?.request) {
    return nav.locks.request('sport-sync', { ifAvailable: true }, (lock) => {
      if (!lock) return Promise.resolve(SKIPPED as unknown as T)
      return fn()
    })
  }
  return fn()
}

export async function syncNow(): Promise<boolean> {
  const cfg = await getSyncConfig()
  if (!cfg) return false
  const result = await withLock(() => doSync(cfg))
  return result === SKIPPED ? true : result
}

async function doSync(cfg: SyncConfig): Promise<boolean> {
  const client = clientFactory(cfg.token)
  setState({ phase: 'syncing', error: null })
  try {
    const pull = await pullAll(client, cfg)
    if (!pull.ok) {
      setState({ phase: 'error', error: pull.error ?? 'Ошибка синхронизации' })
      return false
    }
    const push = await pushAll(client, cfg)
    if (!push.ok) {
      setState({ phase: 'error', error: push.error ?? 'Ошибка синхронизации' })
      return false
    }
    setState({ phase: 'idle', lastSyncedAt: nowIso() })
    return true
  } catch (e) {
    setState({ phase: 'error', error: errorMessage(e) })
    return false
  }
}

export async function pullOnly(): Promise<boolean> {
  const cfg = await getSyncConfig()
  if (!cfg) return false
  const result = await withLock(async () => {
    const client = clientFactory(cfg.token)
    setState({ phase: 'syncing', error: null })
    try {
      const res = await pullAll(client, cfg)
      if (!res.ok) {
        setState({ phase: 'error', error: res.error ?? 'Ошибка синхронизации' })
        return false
      }
      setState({ phase: 'idle', lastSyncedAt: nowIso() })
      return true
    } catch (e) {
      setState({ phase: 'error', error: errorMessage(e) })
      return false
    }
  })
  return result === SKIPPED ? true : result
}

export async function checkConnection(
  cfg: SyncConfig,
): Promise<{ ok: boolean; isPrivate?: boolean; error?: string }> {
  try {
    const repo = await clientFactory(cfg.token).getRepo(cfg.owner, cfg.repo)
    return { ok: true, isPrivate: repo.private }
  } catch (e) {
    return { ok: false, error: errorMessage(e) }
  }
}

// ---- Фоновая синхронизация: debounce, online, visibility ----

let initialized = false
let debounceTimer: number | undefined

function autoSync(): void {
  if (DEV_MODE) return
  void syncNow()
}

function schedule(): void {
  if (typeof window === 'undefined' || debounceTimer) return
  debounceTimer = window.setTimeout(() => {
    debounceTimer = undefined
    autoSync()
  }, 7000)
}

export function initSync(): void {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  db.outbox.hook('creating', schedule)
  db.outbox.hook('updating', schedule)
  window.addEventListener('online', autoSync)
  document.addEventListener('visibilitychange', autoSync)
  window.addEventListener('pagehide', autoSync)
}
