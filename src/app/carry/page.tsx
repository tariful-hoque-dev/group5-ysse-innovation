'use client'
import QRCode from 'qrcode'
import { useCallback, useEffect, useRef, useState } from 'react'
import { packQr, PER_CODE, unpackQr } from '@/core/qr'
import { useAgo, useLang } from '@/lib/lang'
import { deviceId, mark, onOutbox, outbox, saveOut, sendNow, type Outgoing } from '@/lib/store'
import { Icon } from '@/ui/icons'
import { Note, Shell, useOnline } from '@/ui/kit'

function Show({ list }: { list: Outgoing[] }) {
  const { t, n } = useLang(), [k, setK] = useState(0), [img, setImg] = useState(''), [ok, setOk] = useState(false)
  const waiting = list.filter((o) => !o.received_at), pages = Math.max(1, Math.ceil(waiting.length / PER_CODE)), at = Math.min(k, pages - 1)
  const part = waiting.slice(at * PER_CODE, at * PER_CODE + PER_CODE), data = part.length ? packQr(part.map((o) => o.report)) : ''
  useEffect(() => { if (data) QRCode.toDataURL(data, { errorCorrectionLevel: 'M', margin: 2, width: 720, color: { dark: '#012a18', light: '#ffffff' } }).then(setImg); else setImg('') }, [data])
  if (!waiting.length) return <p className="py-6 text-[18px]">{t('পাঠানোর মতো কোনো SOS জমা নেই। আগে SOS চাপুন, তারপর এখানে আসুন।', 'There is no saved SOS to hand over. Press SOS first, then come back here.')}</p>
  return (
    <div>
      <p className="mb-3 text-[18px]">{t('এই কোডটি নৌকার ফোন দিয়ে স্ক্যান করান।', 'Let the boat’s phone scan this code.')}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {img && <img src={img} alt={t('আপনার SOS-এর QR কোড', 'QR code of your SOS')} className="mx-auto w-full max-w-[440px] border-[6px] border-deep" />}
      <p className="tnum mt-2 text-center text-soft">{t(`${n(waiting.length)}টি SOS`, `${waiting.length} SOS`)}{pages > 1 && ` · ${n(at + 1)}/${n(pages)}`}</p>
      {pages > 1 && <button className="btn mt-3 w-full" onClick={() => { setK((at + 1) % pages); setOk(false) }}>{t('পরের কোড', 'Next code')}</button>}
      {ok ? <div className="mt-4"><Note tone="good">{t('নৌকার ফোনে দেওয়া হয়েছে। কন্ট্রোল রুম এখনো পায়নি; ওই ফোন নেটওয়ার্ক পেলে পাবে।', 'Handed to the boat. The control room does not have it yet; it will when that phone finds a network.')}</Note></div>
        : <button className="btn btn-main mt-4 w-full" onClick={async () => { const now = new Date().toISOString(); for (const o of part) await mark(o.id, { handed_at: now }); setOk(true) }}><Icon name="check" />{t('নৌকার ফোনে “পাওয়া গেছে” দেখাচ্ছে', 'The boat’s phone says “Got it”')}</button>}
    </div>
  )
}
function Scan({ onDone }: { onDone: () => void }) {
  const { t, n } = useLang(), video = useRef<HTMLVideoElement>(null), [state, set] = useState<'off' | 'on' | 'denied'>('off'), [got, setGot] = useState(0), last = useRef('')
  const take = useCallback(async (s: string) => {
    if (s === last.current) return false
    const rs = unpackQr(s, deviceId())
    if (!rs) return false
    last.current = s
    const have = new Set((await outbox()).map((o) => o.id)), now = new Date().toISOString()
    for (const r of rs) if (!have.has(r.id)) await saveOut({ id: r.id, report: r, own: false, saved_at: now, handed_at: null, sms_opened_at: null, received_at: null, error: null })
    setGot((g) => g + rs.length); navigator.vibrate?.(120); void sendNow(); onDone()
    return true
  }, [onDone])
  useEffect(() => {
    if (state !== 'on') return
    let stream: MediaStream | null = null, stop = false
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!
    void (async () => {
      const jsQR = (await import('jsqr')).default
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }) } catch { set('denied'); return }
      if (stop || !video.current) { stream.getTracks().forEach((x) => x.stop()); return }
      video.current.srcObject = stream; await video.current.play().catch(() => {})
      const tick = () => {
        const v = video.current
        if (stop || !v) return
        if (v.videoWidth) {
          const k = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight)); c.width = v.videoWidth * k; c.height = v.videoHeight * k
          g.drawImage(v, 0, 0, c.width, c.height)
          const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' })
          if (r?.data) void take(r.data)
        }
        setTimeout(tick, 160)
      }
      tick()
    })()
    return () => { stop = true; stream?.getTracks().forEach((x) => x.stop()) }
  }, [state, take])
  async function fromPhoto(f: File) {
    const jsQR = (await import('jsqr')).default, b = await createImageBitmap(f), c = document.createElement('canvas'), k = Math.min(1, 1400 / Math.max(b.width, b.height))
    c.width = b.width * k; c.height = b.height * k
    const g = c.getContext('2d')!; g.drawImage(b, 0, 0, c.width, c.height)
    const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
    if (!r || !(await take(r.data))) alert(t('ছবিতে ResQNet কোড পাওয়া যায়নি', 'No ResQNet code was found in the picture'))
  }
  return (
    <div>
      <p className="mb-3 text-[18px]">{t('আটকে পড়া মানুষের ফোনের কোডের দিকে ক্যামেরা ধরুন।', 'Point the camera at the code on the stranded person’s phone.')}</p>
      {state === 'on' && <video ref={video} muted playsInline className="aspect-square w-full max-w-[440px] border-[6px] border-deep bg-black object-cover" />}
      {state !== 'on' && <button className="btn btn-main min-h-[64px] w-full text-[20px]" onClick={() => set('on')}><Icon name="qr" />{t('ক্যামেরা চালু করুন', 'Turn on the camera')}</button>}
      {state === 'denied' && <div className="mt-3"><Note tone="bad">{t('ক্যামেরা চালু হয়নি। অনুমতি দিন, অথবা কোডের ছবি তুলে দিন।', 'The camera did not start. Allow it, or take a photo of the code.')}</Note></div>}
      <label className="btn mt-3 w-full"><Icon name="plus" />{t('কোডের ছবি দিন', 'Use a photo of the code')}<input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void fromPhoto(f); e.target.value = '' }} /></label>
      {got > 0 && <div className="mt-4 rounded bg-deep px-4 py-5 text-center text-white" role="status"><Icon name="check" size={44} className="mx-auto" /><p className="text-[26px] font-extrabold">{t('পাওয়া গেছে', 'Got it')}</p><p>{t(`${n(got)}টি SOS এই ফোনে আছে`, `${got} SOS on this phone`)}</p></div>}
    </div>
  )
}
export default function Carry() {
  const { t, n } = useLang(), ago = useAgo(), online = useOnline(), [tab, setTab] = useState<'show' | 'scan'>('show'), [list, setList] = useState<Outgoing[]>([]), [busy, setBusy] = useState(false)
  const load = useCallback(() => void outbox().then(setList).catch(() => {}), [])
  useEffect(() => { load(); return onOutbox(load) }, [load])
  const carried = list.filter((o) => !o.own), wait = carried.filter((o) => !o.received_at)
  return (
    <Shell>
      <h1 className="mt-2 text-[34px] font-extrabold text-deep">{t('সিগন্যাল নেই? QR দিয়ে দিন', 'No signal? Hand it over by QR')}</h1>
      <p className="mt-1 mb-5 text-[18px] text-soft">{t('নৌকা কাছে এলে আপনার SOS তাদের ফোনে তুলে দিন। দুই ফোনেই ইন্টারনেট লাগে না।', 'When a boat is near, pass your SOS to its phone. Neither phone needs internet.')}</p>
      <div role="tablist" className="mb-5 grid grid-cols-2 border-[1.5px] border-deep">
        {([['show', t('আমার SOS দেব', 'Give my SOS')], ['scan', t('আমি নৌকায় আছি', 'I am on a boat')]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-[52px] px-2 font-bold ${tab === k ? 'bg-deep text-white' : 'text-deep'}`}>{l}</button>
        ))}
      </div>
      {tab === 'show' ? <Show list={list.filter((o) => o.own)} /> : <Scan onDone={load} />}
      {carried.length > 0 && (
        <section className="mt-8 border-t-2 border-deep pt-4">
          <h2 className="text-[22px] font-bold">{t('এই ফোন যা বহন করছে', 'What this phone carries')}</h2>
          <p className="mt-1">{t(`${n(wait.length)}টি এখনো পাঠানো বাকি, ${n(carried.length - wait.length)}টি কন্ট্রোল রুম পেয়েছে।`, `${wait.length} still to send, ${carried.length - wait.length} received by the control room.`)}</p>
          <ul className="mt-3">{carried.slice(0, 12).map((o) => <li key={o.id} className="flex items-center gap-3 border-t border-line py-2"><Icon name={o.received_at ? 'check' : 'clock'} className={o.received_at ? 'text-leafdark' : 'text-soft'} /><span className="flex-1">{o.report.household_code ?? t('আইডি ছাড়া', 'No ID')} · {n(o.report.people ?? '?')} {t('জন', 'people')}</span><span className="text-[15px] text-soft">{o.received_at ? t('পৌঁছেছে', 'Received') : ago(o.saved_at)}</span></li>)}</ul>
          {wait.length > 0 && <button className="btn btn-main mt-4 w-full" disabled={busy || !online} onClick={async () => { setBusy(true); await sendNow(); setBusy(false) }}><Icon name="wifi" />{online ? t('এখনই পাঠান', 'Send now') : t('ইন্টারনেটের অপেক্ষায়', 'Waiting for internet')}</button>}
        </section>
      )}
    </Shell>
  )
}
