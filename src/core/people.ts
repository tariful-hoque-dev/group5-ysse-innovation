export type Parts = { children: number; elderly: number; sick: number }
/** The smallest total that these parts allow. A sick person can also be a child or an elderly person, so the sick are not added. */
export const leastPeople = (p: Parts) => Math.max(p.children + p.elderly, p.sick)
/** The parts for a smaller total. What fits stays as it was. When children and elderly people are too many together, the larger group gets smaller first. */
export function fitPeople(total: number, p: Parts): Parts {
  const f = { ...p, sick: Math.min(p.sick, total) }
  while (f.children + f.elderly > total) f[f.children >= f.elderly ? 'children' : 'elderly']--
  return f
}
