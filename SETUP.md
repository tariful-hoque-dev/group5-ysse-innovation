# Setting up ResQNet

Everything here uses free plans. Keys go only in `.env.local` and in Vercel, never in Git.

## 1. Database (Supabase)

Run `supabase/migrations/0001_schema.sql`, `0002_schedule.sql`, `0003_ecosystem.sql`, `0004_live_first.sql` and `0005_accounts.sql`, in that order, in the SQL editor. In the second file, change the address to your own site. The third makes the private photo store `sos-photos` too. Always run a new file before you deploy the code that needs it.

## 2. Keys

Copy `.env.example` to `.env.local` and fill it in. Put the same values in Vercel > Settings > Environment Variables, then deploy again.

| Name | Where it comes from | Without it |
|---|---|---|
| `SUPABASE_SECRET_KEY` | Supabase > API Keys > Secret | Nothing can be saved |
| `GEMINI_API_KEY` | Google AI Studio, no billing | Our own rules read the text |
| `VAPID_*` | `npx web-push generate-vapid-keys` | No app notifications |
| `SMS_WEBHOOK_KEY` | Any long random value | The SMS phone cannot connect |
| `NEXT_PUBLIC_SOS_NUMBER` | Number of the SMS phone | The SMS button is replaced by Call 999 |
| `MAIL_WEBHOOK_*` | `scripts/apps-script/Code.gs` | No e-mail |

## 3. First admin

Supabase > Authentication > Users > Add user (with "Auto confirm"). Then in the SQL editor:

```sql
insert into profiles (user_id, name, role)
select id, 'Your name', 'admin' from auth.users where email = 'you@example.com';
```

Sign in at `/login`. The admin makes all other accounts under "Staff". Then set up teams, shelters and supplies under "Teams & supplies".

In Supabase > Authentication > Sign In / Providers, turn off "Allow new users to sign up". People asking for help never need an account.

## 4. SMS phone

One Android phone with a SIM stays in the control room, on a charger, with internet.

1. Install an open-source SMS forwarder, for example "Incoming SMS to URL forwarder" from F-Droid.
2. Allow SMS, and turn battery saving off for the app.
3. Add a rule: sender `*`, address `https://YOUR-SITE/api/sms`.
4. Add the header `{"x-resqnet-key": "the SMS_WEBHOOK_KEY value"}`.
5. Body: `{"from": "%from%", "text": "%text%", "sentStamp": %sentStamp%}`.
6. Send `DRILL SOS FULGAZI 3P WAIST` from another phone. It must appear in the Drill inbox.

The phone should be used for nothing else, because every SMS it gets is forwarded. If it is quiet for 15 minutes, the control room shows a warning, and an operator can paste an SMS by hand.

## 5. Copies of the data

The free plan has no daily backups. Before a real operation, make a copy with `npx supabase db dump --db-url "..." -f copy.sql --data-only`, keep it somewhere safe, and delete it when it is no longer needed: it holds names and phone numbers.

## 6. Check

Open `/about`. "What is on right now" shows which parts work.
