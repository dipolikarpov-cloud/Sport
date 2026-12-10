export function newId(): string {
  return crypto.randomUUID()
}

// ISO 8601 с локальным смещением и миллисекундами, напр. "2026-12-10T11:05:00.123+03:00".
export function nowIso(): string {
  const d = new Date()
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const abs = Math.abs(off)
  const pad = (n: number) => String(n).padStart(2, '0')
  const hh = String(Math.floor(abs / 60)).padStart(2, '0')
  const mm = String(abs % 60).padStart(2, '0')
  const ms = String(d.getMilliseconds()).padStart(3, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${ms}${sign}${hh}:${mm}`
}

let cachedDeviceId: string | null = null

// Стабильный id устройства (не синхронизируется, живёт локально).
export function getDeviceId(): string {
  if (cachedDeviceId) return cachedDeviceId
  try {
    const key = 'sport.deviceId'
    let value = localStorage.getItem(key)
    if (!value) {
      value = newId()
      localStorage.setItem(key, value)
    }
    cachedDeviceId = value
    return value
  } catch {
    cachedDeviceId = 'unknown'
    return cachedDeviceId
  }
}
