import { decodeBase64, encodeBase64 } from './encoding'

export class GitHubError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'GitHubError'
    this.status = status
  }
}

export interface TreeEntry {
  path: string
  sha: string
}

export interface RemoteFile {
  sha: string
  content: string | null
}

export interface RepoInfo {
  private: boolean
}

// Интерфейс клиента GitHub — за ним fetch-реализация и мок для тестов.
export interface GitHubClient {
  getRepo(owner: string, repo: string): Promise<RepoInfo>
  getTree(owner: string, repo: string, branch: string): Promise<TreeEntry[]>
  getFile(owner: string, repo: string, path: string): Promise<RemoteFile>
  putFile(
    owner: string,
    repo: string,
    path: string,
    content: string,
    sha: string | undefined,
    message: string,
    branch: string,
  ): Promise<{ sha: string }>
}

const BASE = 'https://api.github.com'

function encodePath(path: string): string {
  return path
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')
}

async function ghFetch(
  token: string,
  method: string,
  path: string,
  body?: unknown,
  accept = 'application/vnd.github+json',
): Promise<Response> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: accept,
    'X-GitHub-Api-Version': '2022-11-28',
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  })
  if (res.status >= 400) {
    const text = await res.text().catch(() => '')
    throw new GitHubError(res.status, text)
  }
  return res
}

export function createGitHubClient(token: string): GitHubClient {
  return {
    async getRepo(owner, repo) {
      const res = await ghFetch(token, 'GET', `/repos/${owner}/${repo}`)
      const json = (await res.json()) as { private: boolean }
      return { private: json.private }
    },

    async getTree(owner, repo, branch) {
      const res = await ghFetch(token, 'GET', `/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`)
      const json = (await res.json()) as { tree?: Array<{ path: string; sha: string; type: string }> }
      return (json.tree ?? [])
        .filter((t) => t.type === 'blob')
        .map((t) => ({ path: t.path, sha: t.sha }))
    },

    async getFile(owner, repo, path) {
      const res = await ghFetch(token, 'GET', `/repos/${owner}/${repo}/contents/${encodePath(path)}`)
      const json = (await res.json()) as { sha: string; content?: string }
      if (typeof json.content === 'string') {
        return { sha: json.sha, content: decodeBase64(json.content) }
      }
      // Файл больше 1 МБ — fallback через blobs API (в обычной работе не нужен: файлы маленькие).
      const raw = await fetch(`${BASE}/repos/${owner}/${repo}/git/blobs/${json.sha}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw' },
        cache: 'no-store',
      })
      if (!raw.ok) throw new GitHubError(raw.status, 'blob fetch failed')
      return { sha: json.sha, content: await raw.text() }
    },

    async putFile(owner, repo, path, content, sha, message, branch) {
      const body: Record<string, unknown> = { message, content: encodeBase64(content), branch }
      if (sha) body.sha = sha
      const res = await ghFetch(token, 'PUT', `/repos/${owner}/${repo}/contents/${encodePath(path)}`, body)
      const json = (await res.json()) as { content?: { sha?: string }; sha?: string }
      return { sha: json.content?.sha ?? json.sha ?? '' }
    },
  }
}

// Мок для тестов: in-memory файлы, настраиваемые ошибки.
export class MockGitHubClient implements GitHubClient {
  files = new Map<string, { sha: string; content: string }>()
  private seq = 0
  repoPrivate = true
  // Функция-инжектор ошибок для putFile (по пути): GitHubError или сетевая ошибка.
  failPut: ((path: string) => Error | null) | null = null

  async getRepo(): Promise<RepoInfo> {
    return { private: this.repoPrivate }
  }

  async getTree(): Promise<TreeEntry[]> {
    return [...this.files.entries()].map(([path, f]) => ({ path, sha: f.sha }))
  }

  async getFile(_o: string, _r: string, path: string): Promise<RemoteFile> {
    const f = this.files.get(path)
    return f ? { sha: f.sha, content: f.content } : { sha: '', content: null }
  }

  async putFile(
    _o: string,
    _r: string,
    path: string,
    content: string,
    sha: string | undefined,
  ): Promise<{ sha: string }> {
    if (this.failPut) {
      const err = this.failPut(path)
      if (err) throw err
    }
    const existing = this.files.get(path)
    if (existing && sha && existing.sha !== sha) {
      throw new GitHubError(409, 'sha mismatch')
    }
    const nextSha = `sha-${++this.seq}`
    this.files.set(path, { sha: nextSha, content })
    return { sha: nextSha }
  }
}
