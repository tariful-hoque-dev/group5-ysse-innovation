import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

/**
 * A real Postgres in memory with our real migrations, behind the few calls of the Supabase client that our routes use.
 * So the real route handlers can be tested from the phone to the database without touching the live project.
 */
export const USERS = {
  admin: '00000000-0000-4000-8000-000000000001', operator: '00000000-0000-4000-8000-000000000002', crew: '00000000-0000-4000-8000-000000000003',
  other: '00000000-0000-4000-8000-000000000004', volunteer: '00000000-0000-4000-8000-000000000005',
} as const
export type Who = keyof typeof USERS

export async function newDatabase() {
  const db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users (id uuid primary key); create publication supabase_realtime;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$; grant usage on schema auth to anon, authenticated;
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[])`)
  for (const f of ['0001_schema', '0003_ecosystem', '0004_live_first']) await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))
  for (const id of Object.values(USERS)) await db.query('insert into auth.users values ($1)', [id])
  return db
}

type Out = { data: unknown; error: { message: string; code?: string } | null }
const safe = async (f: () => Promise<unknown>): Promise<Out> => {
  try { return { data: await f(), error: null } } catch (e) { return { data: null, error: { message: (e as Error).message, code: (e as { code?: string }).code } } }
}

export function client(db: PGlite) {
  const from = (t: string) => {
    const where: string[] = [], args: unknown[] = []
    let cols = '*', tail = ''
    const run = () => safe(async () => (await db.query('select ' + cols + ' from ' + t + (where.length ? ' where ' + where.join(' and ') : '') + tail, args)).rows)
    const write = (sql: (where: string) => [string, unknown[]]) => {
      let back = ''
      const x = {
        eq(c: string, v: unknown) { args.push(v); where.push(c + ' = $' + args.length); return x },
        select(c = '*') { back = ' returning ' + c; return x },
        then<T>(ok: (o: Out) => T) { return safe(async () => { const [text, more] = sql(' where ' + where.join(' and ')); return (await db.query(text + back, [...args, ...more])).rows }).then(ok) },
      }
      return x
    }
    const q = {
      // "teams(name, kind)" is the Supabase way to ask for the row a foreign key points at.
      select(s = '*') {
        cols = s.replace(/(\w+)s\(([^)]*)\)/g, (_, one: string, c: string) => '(select to_jsonb(x) from (select ' + c + ' from ' + one + 's where id = ' + t + '.' + one + '_id) x) as ' + one + 's')
        return q
      },
      eq(c: string, v: unknown) { args.push(v); where.push(c + ' = $' + args.length); return q },
      neq(c: string, v: unknown) { args.push(v); where.push(c + ' <> $' + args.length); return q },
      in(c: string, v: unknown[]) { args.push(v.map(String)); where.push(c + '::text = any($' + args.length + ')'); return q },
      is(c: string, v: null) { where.push(c + ' is ' + v); return q },
      not(c: string, _: 'is', v: null) { where.push(c + ' is not ' + v); return q },
      gt(c: string, v: unknown) { args.push(v); where.push(c + ' > $' + args.length); return q },
      limit(n: number) { tail += ' limit ' + n; return q },
      // Writing answers with an error object, never with an exception, exactly like the real client.
      update(v: object) { return write((w) => { const k = Object.keys(v); return ['update ' + t + ' set ' + k.map((c, i) => c + ' = $' + (args.length + i + 1)).join(', ') + w, Object.values(v)] }) },
      delete() { return write((w) => ['delete from ' + t + w, []]) },
      insert(v: object) { const k = Object.keys(v); return safe(async () => { await db.query('insert into ' + t + ' (' + k.join(', ') + ') values (' + k.map((_, i) => '$' + (i + 1)).join(', ') + ')', Object.values(v)); return null }) },
      order(c: string, o?: { ascending: boolean }) { tail += ' order by ' + c + (o?.ascending === false ? ' desc' : ''); return q },
      async maybeSingle() { const r = await run(); return { ...r, data: (r.data as unknown[] | null)?.[0] ?? null } },
      upsert(v: object | object[], o: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
        const rows = [v].flat(), c = Object.keys(rows[0]).join(', '), key = o.onConflict ? '(' + o.onConflict + ')' : ''
        return safe(async () => { await db.query('insert into ' + t + ' (' + c + ') select ' + c + ' from jsonb_populate_recordset(null::' + t + ', $1) on conflict ' + key + ' do nothing', [JSON.stringify(rows)]); return null })
      },
      then<T>(ok: (o: Out) => T) { return run().then(ok) },
    }
    return q
  }
  return {
    from,
    rpc: (name: string, args: Record<string, unknown> = {}) => safe(async () => {
      const k = Object.keys(args), list = k.map((x, i) => x + ' => $' + (i + 1)).join(', ')
      const values = k.map((x) => { const v = args[x]; return v && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v })
      const r = (await db.query<Record<string, unknown>>('select * from ' + name + '(' + list + ')', values)).rows
      return r.length === 1 && name in r[0] ? r[0][name] : r
    }),
    auth: { getUser: async (token: string) => ({ data: { user: token.startsWith('test-') && token.slice(5) in USERS ? { id: USERS[token.slice(5) as Who] } : null } }) },
  }
}
