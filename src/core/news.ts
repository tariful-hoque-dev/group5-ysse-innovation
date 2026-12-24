/**
 * Flood headlines of Bangladeshi newspapers, read from the feeds the papers publish for this use.
 * We show the headline, the paper, the time and a link. Nothing is rewritten, and every item says that ResQNet has not checked it.
 */
import { DISTRICTS } from './districts'

export type Paper = { id: string; bn: string; en: string; url: string; hosts: string[] }
export const PAPERS: Paper[] = [
  { id: 'palo', bn: 'প্রথম আলো', en: 'Prothom Alo', url: 'https://www.prothomalo.com/feed', hosts: ['prothomalo.com'] },
  { id: 'jago', bn: 'জাগো নিউজ ২৪', en: 'Jago News 24', url: 'https://www.jagonews24.com/rss/rss.xml', hosts: ['jagonews24.com'] },
  { id: 'star', bn: 'দ্য ডেইলি স্টার', en: 'The Daily Star', url: 'https://www.thedailystar.net/frontpage/rss.xml', hosts: ['thedailystar.net'] },
  { id: 'tbs', bn: 'দ্য বিজনেস স্ট্যান্ডার্ড', en: 'The Business Standard', url: 'https://www.tbsnews.net/bangladesh/rss.xml', hosts: ['tbsnews.net'] },
]
export type NewsItem = { id: string; title: string; link: string; paper: string; at: string; districts: string[] }
const FLOOD = /বন্যা(?!র্ত্য)|প্লাবি|প্লাবন|পানিবন্দ|জলাবদ্ধ|জলোচ্ছ্বাস|ঘূর্ণিঝড়|পাহাড়ি ঢল|বিপৎসীমা|বিপদসীমা|\bflash[- ]?floods?\b|\bfloods?\b|\bflooding\b|\bflooded\b|\binundat|\bwaterlog|\bcyclon(e|ic)\b|\btidal surge\b/i
/** "Bonna" is also the name of a well-known singer, and of many other people. */
const PERSON = /চৌধুরী বন্যা|রেজওয়ানা|বন্যা মির্জা|বন্যা আহমেদ|flood of (messages|calls|tears|orders|remittance)|flooded with/i
const HERE = /বাংলাদেশ|দেশের|দেশে |bangladesh|সারা দেশ|উত্তরাঞ্চল|উপকূল/i
const decode = (s: string) => s.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x([0-9a-f]{1,6});/gi, (_, h: string) => point(parseInt(h, 16))).replace(/&#(\d{1,7});/g, (_, d: string) => point(Number(d))).replace(/&(lt|gt|quot|apos|nbsp|amp);/g, (_, k: string) => ({ lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', amp: '&' })[k]!).replace(/\s+/g, ' ').trim()
const point = (n: number) => { try { return String.fromCodePoint(n) } catch { return '' } }
const part = (x: string, tag: string) => { const m = x.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i')); return m ? decode(m[1]) : '' }
/** Items about a flood or a cyclone in Bangladesh, not older than a week. An item we cannot place in Bangladesh is left out. */
export function readFeed(xml: string, paper: Paper, now: number, days = 7): NewsItem[] {
  const out: NewsItem[] = []
  for (const m of xml.slice(0, 3e6).matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)) {
    const x = m[0], title = part(x, 'title').slice(0, 200), more = (part(x, 'description') || part(x, 'summary')).slice(0, 1500), link = part(x, 'link') || (x.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? '')
    const at = Date.parse(part(x, 'pubDate') || part(x, 'published') || part(x, 'updated') || part(x, 'dc:date'))
    if (!title || !FLOOD.test(title) || PERSON.test(title) || !(at <= now + 36e5) || at < now - days * 864e5) continue
    let u: URL; try { u = new URL(link) } catch { continue }
    if (u.protocol !== 'https:' || !paper.hosts.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))) continue
    const all = `${title} ${more}`, low = all.toLowerCase(), districts = DISTRICTS.filter((d) => all.includes(d.bn) || new RegExp(`\\b${d.en.toLowerCase().replace(/[^a-z' ]/g, '.')}\\b`).test(low)).map((d) => d.id).slice(0, 6)
    if (!districts.length && !HERE.test(all)) continue
    out.push({ id: `${paper.id}:${u.pathname.slice(-80)}`, title, link: u.href, paper: paper.id, at: new Date(at).toISOString(), districts })
  }
  return out
}
