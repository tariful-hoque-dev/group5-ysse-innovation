# Security, speed and reliability

Checked on 24 December 2026 by our own team with tests and by reading the code. **There was no independent security review**, and this is not a promise that nothing can go wrong.

## Security

| Risk | What protects | How it was tested | Status |
|---|---|---|---|
| Somebody decides without an account | Every decision needs a valid sign-in, checked on the server | No token and a made-up token: 401 (S9.1) | PASS |
| A crew or volunteer acts as the control room | The role is read from the database, never from the browser | 409 or 403, nothing changed (S9.2, S9.4) | PASS |
| A crew touches another crew's task | The task must belong to the caller's team | Refused (S9.3) | PASS |
| Somebody makes themselves an admin or a volunteer | Sign-up runs on the server and can only make a user or a waiting volunteer. Role and approval are changed by an admin only | Automated tests with a real Postgres, and in a browser | PASS |
| Somebody guesses a password code | Only a fingerprint is kept, 30 minutes, five tries, limits per number and network | Automated tests | PASS |
| The place of a volunteer leaks | Shown only while on duty and only with the volunteer's yes, rounded to about 1 km, no phone number | Automated tests | PASS |
| Reading private data with the public key | Row Level Security on every table | Anonymous: no access. Crew: only its own case. Volunteer: none (S9.5, S9.6) | PASS |
| Writing to the database from a browser | No browser role may write, not even an admin's | Permission denied (S9.6) | PASS |
| Reading other people's SOS by guessing IDs | IDs are random UUIDs; the answer holds no name, phone or place | S9.6 | PASS |
| Hidden code in a message (XSS) | React prints text as text; a strict Content Security Policy blocks other sites | Code in SOS text and alerts stayed text | PASS |
| SQL injection | No SQL is built from input | Hostile text saved as plain text | PASS |
| Dangerous files | Only real JPEG, at most 900 kB, rewritten without hidden data, private store | Wrong type, too large, broken, somebody else's SOS: refused | PASS |
| Flooding with reports | 20 SOS per phone and 400 per network in 10 minutes, counted in the database | 429 after the limit, and the phone keeps the SOS for later | PASS |
| False SMS to our address | A secret key, compared in constant time | Wrong key: 401 | PASS |
| Secrets in the code | Only in the server settings | Searched the files and the history of the public repository | PASS |
| Known holes in packages | `npm audit` | 0 found | PASS |
| Names and phones sent to Google | Removed before text goes to Gemini | Automated test | PASS |
| Changing the past | Checks and the log cannot be edited, enforced by triggers | S10.5 | PASS |

**Gaps we know**

| Gap | Weight | What to do |
|---|---|---|
| No second factor for staff accounts | High before real use | Turn on Supabase MFA for admins and operators |
| A mobile number is not checked by SMS, because no SMS service is connected | Medium | An admin phones every volunteer before the approval |
| Public sign-up is still on in Supabase Auth. A new account has no role, sees nothing and can do nothing | Low | Turn it off in the Supabase dashboard |
| The Content Security Policy allows inline scripts, which Next.js needs without a nonce | Medium | Add a nonce |
| Limits use the network address; a whole village behind one address shares 400 per 10 minutes | Medium | Raise it during a flood |
| Organised false reports from many phones | Medium | A person still approves every team |
| No independent test | High before real use | A review by an outside team |

## Speed

| | Result |
|---|---|
| 1,000 reports at once, live | Saved in 2 s, on the map after 11 s, none lost |
| SOS from a phone to the desk, live | 1.3 s |
| First visit on slow 3G and a slow phone | SOS page visible after 4 to 5 s, **usable after 7 to 12 s: WARNING** |
| Later visits | 1 to 2 s, from the phone |
| 194 cases on the desk map | Scrolls normally, grouped pins |

## Reliability: what happens when something breaks

| What breaks | What happens | Tested |
|---|---|---|
| The phone has no network | SOS is kept and sent later, or carried by QR. It says "waiting", never "received" | S8, and in a browser with the network cut |
| The answer gets lost after saving | Sent again with the same ID, saved once | S8.2, S8.3 |
| Gemini is slow, off or answers nonsense | Our own rules read the text. The case is made anyway | Automated |
| The server stops in the middle of reading | The report is already saved. The next worker takes it after 45 seconds | Automated |
| A report cannot be read three times | A person gets it in the Inbox | Automated |
| Two operators decide at once | One wins, the other is told why | S10.2 |
| The SMS phone goes silent | The desk warns after 15 minutes, and an operator can paste the SMS | Pasting: automated. The warning: built, not tried with a real phone |
| Notifications or e-mail fail | Shown as failed or unknown; nothing else stops | Refusing permission: in a browser. A real notification: not tested |
| The forecast service is away | The home page says it cannot be fetched; nothing else needs it | Built, no test of its own |
| **Supabase itself is down** | **New SOS stay on the phones and the desk cannot work.** There is no second database | Not solved |
| **The database is lost** | **No daily backups on the free plan** | Not solved |

## Is it ready for real emergencies?

No. It is a complete product that works, with known gaps: no backups, no second database, no second factor, no outside review, no agreement with a rescue service, and no real use by a crew. The path to real use is on the "Limits and sources" page.
