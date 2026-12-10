import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { GitHubError, MockGitHubClient } from './github'
import { pullAll, pushAll } from './engine'
import { serializeFile } from './layout'
import type { SyncConfig } from './secrets'
import type { BodyMeasurement, Profile } from '../domain/types'

const cfg: SyncConfig = { token: 't', owner: 'o', repo: 'r', branch: 'main' }

function profile(updatedAt = '2026-01-01T00:00:00+03:00'): Profile {
  return {
    id: 'p1',
    createdAt: '2026-01-01T00:00:00+03:00',
    updatedAt,
    deviceId: 'd',
    name: 'Иван',
    sex: 'male',
    birthDate: '1990-01-01',
    heightCm: 180,
    level: 'beginner',
  }
}

function measurement(id: string, date: string, weightKg: number): BodyMeasurement {
  return { id, createdAt: '2026-01-01T00:00:00+03:00', updatedAt: '2026-01-01T00:00:00+03:00', deviceId: 'd', date, weightKg }
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('pushAll', () => {
  it('отправляет файлы из outbox и чистит очередь', async () => {
    await db.profile.put(profile())
    await db.outbox.put({ path: 'profile.json' })

    const client = new MockGitHubClient()
    const res = await pushAll(client, cfg)

    expect(res.ok).toBe(true)
    expect(await db.outbox.count()).toBe(0)
    expect((await db.syncFiles.get('profile.json'))?.sha).toBeTruthy()
    expect(client.files.get('profile.json')?.content).toContain('Иван')
  })

  it('409: скачивает, сливает по записям и повторяет', async () => {
    const remoteProfile = profile('2099-01-01T00:00:00+03:00') // реально новее
    await db.profile.put(profile('2026-01-01T00:00:00+03:00'))
    await db.syncFiles.put({ path: 'profile.json', sha: 'stale-sha' })
    await db.outbox.put({ path: 'profile.json' })

    const client = new MockGitHubClient()
    client.files.set('profile.json', { sha: 'remote-sha', content: serializeFile([remoteProfile]) })

    const res = await pushAll(client, cfg)

    expect(res.ok).toBe(true)
    // после слияния победила удалённая (более новая) запись
    expect((await db.profile.get('p1'))?.updatedAt).toBe('2099-01-01T00:00:00+03:00')
    expect(await db.outbox.count()).toBe(0)
  })

  it('401 — токен недействителен, файл остаётся в очереди', async () => {
    await db.profile.put(profile())
    await db.outbox.put({ path: 'profile.json' })

    const client = new MockGitHubClient()
    client.failPut = () => new GitHubError(401, 'bad credentials')

    const res = await pushAll(client, cfg)

    expect(res.ok).toBe(false)
    expect(res.error).toBe('Токен недействителен')
    expect(await db.outbox.count()).toBe(1)
  })

  it('403/429 — лимит, файл остаётся в очереди', async () => {
    await db.profile.put(profile())
    await db.outbox.put({ path: 'profile.json' })

    const client = new MockGitHubClient()
    client.failPut = () => new GitHubError(403, 'rate limited')

    const res = await pushAll(client, cfg)

    expect(res.ok).toBe(false)
    expect(res.error).toBe('Превышен лимит запросов GitHub')
    expect(await db.outbox.count()).toBe(1)
  })

  it('сетевая ошибка не теряет файл, успешные уже отправлены', async () => {
    await db.bodyMeasurements.put(measurement('m1', '2026-12-10', 80))
    await db.outbox.put({ path: 'body/measurements.json' })
    await db.profile.put(profile())
    await db.outbox.put({ path: 'profile.json' })

    const client = new MockGitHubClient()
    client.failPut = (path) => (path === 'profile.json' ? new Error('network down') : null)

    const res = await pushAll(client, cfg)

    expect(res.ok).toBe(false)
    expect(res.error).toBe('Сетевая ошибка')
    // первый (body) отправлен и убран, второй (profile) остался
    expect(await db.outbox.get('profile.json')).toBeTruthy()
    expect(await db.outbox.get('body/measurements.json')).toBeUndefined()
  })
})

describe('pullAll', () => {
  it('скачивает изменившиеся файлы и сливает', async () => {
    const client = new MockGitHubClient()
    client.files.set('body/measurements.json', {
      sha: 'remote-sha',
      content: serializeFile([measurement('m1', '2026-12-10', 82.5)]),
    })

    const res = await pullAll(client, cfg)

    expect(res.ok).toBe(true)
    expect((await db.bodyMeasurements.get('m1'))?.weightKg).toBe(82.5)
    expect((await db.syncFiles.get('body/measurements.json'))?.sha).toBe('remote-sha')
  })

  it('пропускает файлы с совпадающим sha и неизвестные пути', async () => {
    const client = new MockGitHubClient()
    client.files.set('body/measurements.json', { sha: 'same-sha', content: serializeFile([]) })
    client.files.set('README.md', { sha: 'x', content: 'hello' })
    await db.syncFiles.put({ path: 'body/measurements.json', sha: 'same-sha' })

    const res = await pullAll(client, cfg)

    expect(res.ok).toBe(true)
    expect(await db.bodyMeasurements.count()).toBe(0) // не скачивали (sha совпал)
  })
})
