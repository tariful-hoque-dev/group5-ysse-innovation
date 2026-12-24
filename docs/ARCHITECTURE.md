# How ResQNet is built

Four parts, one backend, one database. The research behind it (the 2024 Feni flood, 999, 1090, FFWC, CPP and others) is on [/about](https://resqnet-bd.vercel.app/about) with links, and the six research questions are answered in [ANSWERS.md](../ANSWERS.md).

```mermaid
flowchart LR
  subgraph Phones and desks
    C[Citizen app<br/>/, /sos, /my, /family, /map]
    R[Rescue app<br/>/team]
    A[Control room<br/>/control]
  end
  G[SMS phone] --> API
  C -->|SOS first, photo after| API[Next.js server on Vercel<br/>checks every request]
  R --> API
  A --> API
  API --> E[Emergency Intelligence<br/>src/core]
  E --> DB[(Supabase Postgres<br/>Row Level Security)]
  API --> S[(Private photo store)]
  DB -->|live changes| A
  DB -->|live changes| R
  API -.->|text without names or phones| AI[Gemini]
  API -.->|every hour| OM[Open-Meteo forecast]
  API -.->|every half hour| GD[GDACS flood alerts]
  API -.->|one point| NO[OpenStreetMap address]
```

If Gemini, Open-Meteo or the address service is away, the dotted lines stop and everything else goes on.

## Emergency Intelligence, step by step

1. **Save** the raw report and a place in the queue, together.
2. **Read** the words: Gemini, or our own rules when it is off.
3. **Join** reports of the same event. Unsure pairs wait for a person.
4. **Reliability** from 5 to 99: source, place, separate reports, photo, checks. A photo adds only a little, because old photos are shared again.
5. **Priority** = chance that help is needed × people × severity ÷ travel time, plus waiting. Named Critical, High, Medium or Low.
6. **Suggest** team, route, shelter and what to carry, for all teams together (Hungarian method).
7. **A person approves.** The crew accepts, or says why it cannot go, and the plan is made again.

Every formula is in [ALGORITHMS.md](ALGORITHMS.md).

## The way of one SOS

```mermaid
sequenceDiagram
  participant P as Citizen's phone
  participant S as Server
  participant D as Database
  participant E as Engine
  participant O as Control room
  participant T as Rescue crew
  P->>P: make the ID, save on the phone, show "waiting"
  P->>S: SOS with the ID (again and again until answered)
  S->>D: report and queue place, together
  S-->>P: these IDs are saved
  P->>P: show "received"
  S->>E: read the words, join, score, plan
  E->>D: case, reasons, links (with version check)
  D-->>O: a new case appears
  O->>S: a person approves a team
  S->>D: task, reserved places, log, all or nothing
  D-->>T: the task appears
  T->>S: accepted, on the way, arrived, rescued (kept on the phone without network)
  P->>S: what is the state?
  S-->>P: team sent, on the way, rescued
```

## Tables

The rules inside the database and the checks on incoming data are in [DATABASE.md](DATABASE.md).

```mermaid
erDiagram
  profiles }o--o| teams : "responder of"
  organizations |o--o{ teams : owns
  organizations |o--o{ reports : sends
  households ||--|| household_keys : "opened by"
  households ||--o{ checkins : answers
  households ||--o{ push_subscriptions : "is told by"
  reports ||--o| processing_queue : "waits in"
  reports |o--o{ sms_messages : "made from"
  incidents ||--o{ incident_reports : has
  reports ||--o{ incident_reports : "linked by"
  incidents ||--o{ assignments : gets
  teams ||--o{ assignments : does
  shelters |o--o{ assignments : receives
  teams |o--o{ resources : carries
  incidents ||--o{ offers : "is offered"
  teams ||--o{ offers : makes
  incidents ||--o{ verifications : "is checked by"
```

On their own: `road_blocks`, `water_levels`, `area_status`, `public_alerts`, `audit_log`, and the helpers `app_state`, `rate_hits`, `worker_lease`. Every table with real-world facts has a `mode` (live or drill), and the database refuses to join the two.

Family members and their phone numbers are kept only on the family's own phone, so there is no table for them.

## Who may see what

| | Public | Registered family | Volunteer | Rescue team | Operator | Admin |
|---|---|---|---|---|---|---|
| Open shelters, closed ways, rivers, alerts, SOS count for a union | Yes | Yes | Yes | Yes | Yes | Yes |
| Own SOS steps | Own phone | Own phone | Own phone | Own phone | | |
| Name, phone, exact place, photo of an SOS | | | | Only of its own task | Yes | Yes |
| Open cases without private details | | | | Yes | Yes | Yes |
| Decide, send teams, publish alerts | | | | | Yes | Yes |
| Staff accounts, checking organisations | | | | | | Yes |

The database enforces this, not only the screens. No browser can write to a table.

## Two people at the same moment

Every team, case, shelter, store item and task has a version number. If two people change the same one, the second is refused and tried again on fresh data. Phones give each SOS its ID before sending, so sending twice makes one SOS.

## Growing

What we know: 1,000 reports at once were on the live map after 11 seconds, on free servers, and 3,000 went through a local Postgres with none lost. What we have not tried: more than that, or many operators at the same time.

| When this grows | What gives way first | What to do |
|---|---|---|
| Reports per minute | One worker reads them in turn | One worker per district. The queue already hands out groups safely |
| Open cases on one desk | Loading all of them on each change | One desk per upazila, and send only what changed |
| Teams and cases in one plan | Pairing time grows with the cube of the number (0.07 s for 583 cases now) | Plan each upazila on its own |
| Districts | Only Feni is drawn | New border and road files in `src/data/`; the code does not change |
| Other disasters | Water depth is part of the rules | New danger kinds and weights, tested with people who know them |
| Being trusted with lives | Free plan: no backups, one database | A paid plan with daily backups, a second database, monitoring, an independent security review |

The engine has no server code in it, so it can move to stronger servers without changes. The desk loads the last 3 days and what is still open; older log pages come one by one.

## Why these tools

The table "Why we built it this way" in the [README](../README.md) gives the choice, the other options and the reason.
