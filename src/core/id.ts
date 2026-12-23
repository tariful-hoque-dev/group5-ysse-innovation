/** randomUUID needs https; a phone on a local Wi-Fi point may not have it. */
export function newId(): string {
  const c = crypto as { randomUUID?: () => string }
  if (c.randomUUID) return c.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64
  b[8] = (b[8] & 63) | 128
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
/** Stable short key for texts, so the same words give the same key. */
export function textHash(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (const c of s) {
    const x = c.codePointAt(0)!
    a = Math.imul(a ^ x, 2654435761)
    b = Math.imul(b ^ x, 1597334677)
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}
