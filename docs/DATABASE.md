# Database design

PostgreSQL on Supabase, 25 tables. The changes are numbered files in `supabase/migrations/`. The drawing of the relations is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Main tables

| Table | One row is | Important rules in the database itself |
|---|---|---|
| `reports` | One message, exactly as it came | The ID comes from the phone, so sending twice cannot make two rows. Text at most 2,000 letters |
| `processing_queue` | A report that waits to be read | Saved together with the report. 3 tries, then a person gets it |
| `incidents` | One real event | Water 0 to 5, a fixed list of states, a code that is unique per mode, a version number |
| `incident_reports` | "This report belongs to that event" | One active link per report. Undoing keeps the old row with name and time |
| `verifications` | One check by a person | Cannot be edited |
| `teams`, `resources`, `shelters` | A crew, a stock item, a shelter | Seats above 0, amounts never below 0, a version number |
| `assignments` | One team sent to one event | One active task per team, enforced by a unique index |
| `offers` | "We can take this", said by a crew | Only an offer; the control room decides |
| `road_blocks`, `water_levels` | A closed way, a river reading | Who said it and when; a reading older than 12 hours is not used |
| `households`, `household_keys`, `checkins` | A registered family, its secret key as a fingerprint, its answers | Deleting a family deletes its key and answers |
| `organizations`, `public_alerts` | A partner, a warning on the home page | Alerts have an end time |
| `profiles` | A staff account: name, role, team | Roles: admin, operator, responder, volunteer |
| `audit_log` | One decision | Can only grow: a trigger refuses every change and delete |

Helpers: `sms_messages`, `push_subscriptions`, `area_status`, `app_state`, `rate_hits`, `worker_lease`.

## Rules that hold everywhere

- **Live and Drill never mix.** Every row with real-world facts has a `mode`. Triggers refuse to change it or to link rows of different modes.
- **No browser can write.** Browsers hold only the right to read, and Row Level Security decides which rows. All writing goes through `commit_patch()`, which only the server may call.
- **All or nothing.** One decision changes several tables in one transaction.
- **No lost update.** `commit_patch()` compares version numbers. If somebody else was faster, nothing is written and the server decides again on fresh data.
- **One worker at a time.** `claim_queue()` gives reports to one worker for 45 seconds. If it dies, the next one takes over.

## Functions

| Function | Who may call it | What it does |
|---|---|---|
| `load_world(mode)` | Signed-in staff and the server | Everything a desk needs, cut to what the caller may see |
| `commit_patch(patch)` | Server only | Writes a decision, with the version check |
| `claim_queue`, `release_worker`, `fail_queue` | Server only | The reading queue |
| `hit_limit(key, max, seconds)` | Server only | Counts requests, for limits |
| `team_board()` | Signed-in crew | Open cases without private details, and own past tasks |
| `reset_drill()` | Server only, asked by an admin | Empties the Drill. It cannot touch live rows |

## Checking the data that comes in

| Data | Check |
|---|---|
| Every request | At most 20,000 letters, must be proper JSON, limits per phone and per network |
| ID | Must be a UUID |
| Numbers | Whole numbers, people at most 500, water 0 to 5. Zero people, negative numbers and words become "unknown". In the scores, children, elderly and sick never count for more than the number of people |
| Time | A phone clock in the future, or more than 7 days back, is replaced by the server's time |
| Place | Must be inside the Feni area, otherwise the union is used |
| Text | Cut to length, shown only as text, never run as code |
| Photo | Must be a real JPEG, at most 900 kB; hidden place and device details are removed |
| SMS | Needs the secret key of the forwarder; the same SMS is counted once |

A broken report is never thrown away silently. It is kept, and a person sees it in the Inbox.

## Changing the database safely

New files only add. Nothing in `0003`, `0004` or `0005` removes a table, a column or a row. `0004_live_first.sql` is tested in a local Postgres and **not yet run on the live database**. The free plan has no daily backups; make a copy with `supabase db dump` before any change.
