import { CONFIG } from '@/core/config'
import { db } from '@/lib/server/db'
import { json } from '@/lib/server/http'
export const dynamic = 'force-dynamic'
/** Says only whether each part works, never what a setting contains. */
export async function GET() {
  const has = (k: string) => !!process.env[k]
  let database = false, sms = false
  if (has('NEXT_PUBLIC_SUPABASE_URL') && has('SUPABASE_SECRET_KEY')) try {
    const { data, error } = await db().from('app_state').select('value').eq('key', 'forwarder').maybeSingle(), at = (data?.value as { at?: string } | null)?.at
    database = !error; sms = !!at && Date.now() - Date.parse(at) < CONFIG.forwarderQuietMinutes * 60e3
  } catch { /* shown as off */ }
  return json({ database, gemini: has('GEMINI_API_KEY'), sms, push: has('VAPID_PRIVATE_KEY') && has('NEXT_PUBLIC_VAPID_PUBLIC_KEY'), mail: has('MAIL_WEBHOOK_URL'), number: has('NEXT_PUBLIC_SOS_NUMBER') })
}
