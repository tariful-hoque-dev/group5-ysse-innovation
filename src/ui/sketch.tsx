import { UNIONS } from '@/core/geo'

const K = Math.cos((23 * Math.PI) / 180) * 1000
/** Every union of Feni as one drawing, about 5 kB. The same frame as the real map (22.76 to 23.27 north, 91.28 to 91.54 east). */
const PATH = UNIONS.map((u) => {
  let out = '', last = ''
  for (const [lat, lng] of u.poly) { const p = `${Math.round((lng - 91.28) * K)} ${Math.round((23.27 - lat) * 1000)}`; if (p !== last) out += (out ? 'L' : 'M') + p; last = p }
  return `${out}Z`
}).join('')

/** The outline of Feni, sent with the page itself, so a slow phone shows the map while the real one is still coming. */
export function Sketch() {
  return <svg aria-hidden viewBox="0 0 239 510" className="pointer-events-none absolute inset-0 m-auto h-[92%] w-[92%]"><path d={PATH} fill="#fff" stroke="#b4bfcb" strokeWidth={1} vectorEffect="non-scaling-stroke" /></svg>
}
