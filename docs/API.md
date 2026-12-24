# API

All addresses start with `/api`. Answers are JSON: `{ "ok": true, ... }` or `{ "ok": false, "error": { "bn": "...", "en": "..." } }`. A request over a limit gets 429, a wrong field 400, no sign-in 401.

| Method and address | Who | What it does | Limits |
|---|---|---|---|
| `POST /report` | Anyone | Saves up to 30 reports in one call. Lists an ID under `received` only after the database has it. The same ID twice is one report | 20 in 10 min for a phone, 400 for a network |
| `GET /report?ids=` | Anyone with the long random ID | Steps of that SOS. No name, phone or place | 20 IDs |
| `POST /photo?report=` | Only the phone that sent the report (`x-device`) | One JPEG up to 900 kB. The file is checked, and hidden place and phone details are removed | 12 in 10 min for a phone |
| `GET /photo?report=` | Signed-in volunteers and operators | The photo, if the database lets this person see the report | |
| `GET /public?mode=` | Anyone | Open shelters, closed ways, river levels, alerts, count of open SOS for each union | |
| `GET /forecast` | Anyone | Rain and river flow for 5 days at 3 places, from Open-Meteo. 503 when it is away | Fetched once an hour |
| `GET /flood-alerts` | Anyone | Floods in Bangladesh that GDACS (UN / European Commission) reports as going on now. 503 when it is away, never an empty list | Asked every half hour |
| `POST /address` | Anyone | The address of a point, from OpenStreetMap (Nominatim). The point is rounded to about 10 m and carries no name. 503 when the service is away, and the app then shows union, upazila and district from its own map | 60 in 10 min for a network, one question a second for the whole app, kept 30 days |
| `POST /account/signup` | Anyone | Makes a user, or a volunteer who waits for approval. It can never make an operator or admin | 40 an hour for a network |
| `POST /account/profile` | Signed-in person | Changes the own profile. Role, approval and team cannot be changed here. A new number needs the password | |
| `POST /account/forgot`, `POST /account/reset` | Anyone | Asks for a code, and sets a new password with it. The answers never tell whether an account exists. Five wrong tries end the code, and it lasts 30 minutes | 10 an hour for a number |
| `POST /account/push` | Signed-in person | Notifications of this phone, on or off | |
| `GET`, `POST /volunteers` | Admin | List of accounts. Approve, refuse, stop, or make a password code | |
| `GET /near` | Signed-in person | Checked volunteers on duty who share their place, rounded to about 1 km, without phone numbers | |
| `POST /report/cancel` | The phone or account that sent the SOS | Cancels it | |
| `POST /route` | Anyone | A road route from Valhalla or OSRM around known floods and closed roads. 503 when both are away | 60 in 10 min for a network |
| `GET /news` | Anyone | Flood headlines of the last 7 days from four newspapers, with links | Fetched every 15 minutes |
| `POST /household` | Anyone | Registers a family, gives an ID | 60 an hour for a network |
| `POST /checkin` | A phone that holds the family's key | Safe, water rising or help | 40 in 10 min for a family |
| `POST /act` | Signed-in volunteers and operators | Every decision, see below | 240 a minute |
| `POST /staff` | Admin | Makes accounts, changes roles | |
| `POST /drill` | Admin | Prepares the shared Drill. Touches only Drill rows | |
| `POST /sms` | The SMS phone (`x-resqnet-key`) | Takes in one SMS | |
| `POST /process` | The database, every minute | Reads what still waits. Gives no data | |
| `GET /health` | Anyone | Which parts are on. No settings | |

## Decisions: `POST /act`

Body: `{ "mode": "live" | "drill", "action": { "type": "...", ... } }` with the header `Authorization: Bearer <sign-in token>`. The rules are in [`src/core/actions.ts`](../src/core/actions.ts), and the same file runs on a crew's phone with no signal.

| Role | Actions |
|---|---|
| Rescue team, for its own team only | `accept`, `decline` (broken, crew, unsafe, other_job), `progress`, `duty`, `offer`, `block`, `road_blocked`, `here`, `report` |
| Volunteer | `report`, `step` (the steps of asking a quiet home) |
| Operator | All but `org` |
| Admin | All |

`offer` never sends a team. Only `approve`, pressed by an operator or admin, does.

## Straight from the database

Signed-in people read through two functions, with their own rights: `load_world(mode)` and `team_board()`. The second gives a crew the open cases with no name, phone, words or exact place.
