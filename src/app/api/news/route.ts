import { PAPERS, readFeed, type NewsItem } from '@/core/news'
import { json, refuse, route } from '@/lib/server/http'

/** Flood headlines from the feeds of four newspapers. One question every quarter of an hour serves everybody. "No news" is said only when at least one paper answered. */
export const GET = route(async () => {
  const now = Date.now(), got = await Promise.all(PAPERS.map(async (p) => {
    try {
      const r = await fetch(p.url, { next: { revalidate: 900 }, headers: { 'user-agent': 'Mozilla/5.0 (compatible; news-reader/1.0)', accept: 'application/rss+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(9000) })
      return r.ok ? readFeed(await r.text(), p, now) : null
    } catch { return null }
  }))
  const ok = got.map((x, k) => (x ? PAPERS[k].id : '')).filter(Boolean)
  if (!ok.length) return refuse(503, 'পত্রিকার খবর এখন আনা যায়নি', 'The newspapers could not be reached now')
  const seen = new Set<string>(), items = (got.flat().filter(Boolean) as NewsItem[]).filter((x) => !seen.has(x.id) && seen.add(x.id)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40)
  return json({ ok: true, items, papers: ok, checked_at: new Date(now).toISOString() })
})
