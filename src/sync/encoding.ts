// Кодирование UTF-8 ↔ base64 без btoa/atob на кириллице (btoa ломается на не-ASCII).
// TextEncoder → байты → бинарная строка → btoa; обратно через atob → байты → TextDecoder.
export function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary)
}

export function decodeBase64(base64: string): string {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}
