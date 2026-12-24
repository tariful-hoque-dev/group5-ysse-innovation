export type Parts = { children: number; elderly: number; sick: number }
/** The smallest total that these parts allow: all of them added up. On the form everybody is counted once, so a sick child is either a child or sick. */
export const leastPeople = (p: Parts) => p.children + p.elderly + p.sick
/** The parts for a smaller total. What fits stays as it was, otherwise the largest group gets smaller first, and the sick last. */
export function fitPeople(total: number, p: Parts): Parts {
  const f = { ...p }
  while (leastPeople(f) > Math.max(0, total)) f[f.children >= f.elderly && f.children >= f.sick ? 'children' : f.elderly >= f.sick ? 'elderly' : 'sick']--
  return f
}
