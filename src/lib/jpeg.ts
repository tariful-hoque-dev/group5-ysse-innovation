/**
 * Checks that the bytes really are a JPEG and takes out everything that is not the picture:
 * place, phone model and other hidden notes. Returns null when it is not a proper JPEG.
 */
export function cleanJpeg(b: Uint8Array): Uint8Array | null {
  if (b.length < 200 || b[0] !== 0xff || b[1] !== 0xd8) return null
  const keep: Uint8Array[] = [b.subarray(0, 2)]
  let k = 2, frame = false
  while (k + 4 <= b.length) {
    if (b[k] !== 0xff) return null
    const m = b[k + 1]
    if (m === 0xff) { k++; continue }
    const len = (b[k + 2] << 8) | b[k + 3], end = k + 2 + len
    if (len < 2 || end > b.length) return null
    if (m === 0xda) {
      if (!frame) return null
      // The picture itself. Anything glued on after its end is cut off.
      let e = b.length - 2
      while (e > end && !(b[e] === 0xff && b[e + 1] === 0xd9)) e--
      if (e <= end) return null
      for (let j = end; j < e; j++) if (b[j] === 0xff && b[j + 1] === 0xd9) { e = j; break }
      keep.push(b.subarray(k, e + 2))
      const out = new Uint8Array(keep.reduce((s, x) => s + x.length, 0))
      let at = 0
      for (const x of keep) { out.set(x, at); at += x.length }
      return out
    }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      const h = (b[k + 5] << 8) | b[k + 6], w = (b[k + 7] << 8) | b[k + 8]
      if (!h || !w || h > 6000 || w > 6000) return null
      frame = true
    }
    // 0xE0 to 0xEF and 0xFE hold notes, never the picture.
    if (!((m >= 0xe0 && m <= 0xef) || m === 0xfe)) keep.push(b.subarray(k, end))
    k = end
  }
  return null
}
