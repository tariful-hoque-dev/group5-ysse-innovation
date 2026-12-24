# The four parts, checked one by one

24 December 2026. Each line was compared with the code and with a test, not with the plan. IDs like S1.4 are in [TEST_SCENARIOS.md](TEST_SCENARIOS.md); IDs like S30 and R16 without a dot are browser cases in [TEST_REPORT.md](../TEST_REPORT.md).

**Works** means built, connected to the real server and database, and tested. **Works in the lab** means the code passes its tests, but the real thing around it (a SIM, a second phone, a crew) was missing.

## 1. Citizen app

| Function | Screen and code | Evidence | Verdict |
|---|---|---|---|
| Send an SOS without login: danger, water, people, words, place | `/sos` → `/api/report` | S1.1, 41 browser cases on the live site | Works |
| "Received" only after the database has it | `src/lib/store.ts` | S1.1, S8: 0 false "received" in 237 SOS | Works |
| Follow the case: received, team sent, on the way, arrived, rescued | `/my` | S1.4 | Works |
| No GPS: union, map tap, registered ID | `/sos` | S4, 27 browser cases | Works |
| No network: keep and send later | Queue on the phone | S8, 20 browser cases | Works |
| No network at all: QR to a boat | `/carry` | 45 SOS carried, each arrived once. Not between two real phones | Works in the lab |
| Only a signal: SMS | `/api/sms` | Reading, wrong key, sending twice. **No SIM phone is connected** | Works in the lab |
| Photo of the situation | `/api/photo` | Attack and rights tests | Works |
| Shelters, closed ways, alerts, forecast, map offline | `/`, `/map`, `/alerts` | Browser cases | Works |
| Family list and register before a flood | `/family`, `/register` | Browser cases | Works |

## 2. Rescue app

| Function | Screen and code | Evidence | Verdict |
|---|---|---|---|
| See the task: place, people, route, what to carry | `/team` | S1.4, R-cases | Works |
| Accept, or say why not | `/api/act` | S1.4, R16 | Works |
| On the way, arrived, rescued, partly rescued | `/api/act` | S1.4, S10.3 | Works |
| "The way is closed" → a new way or a released team | Router on the server and on the phone | S7.2 | Works |
| Work with no network, updates sent in order later | `/team` | Browser: 2 hours offline, app closed, sign-in expired | Works |
| See open cases without private details, and offer to take one | `team_board()` | S9.5, S10.4 | Works |
| Only the own task and its private data | Row Level Security | S9.3, S9.5 | Works |
| **Used by a real crew with a real account** | | **Nobody has done it** | NOT VERIFIED |

## 3. Admin dashboard

| Function | Screen and code | Evidence | Verdict |
|---|---|---|---|
| All cases by priority, on a list and a map, with filters | `/control` | S5.1, 36 desk cases | Works |
| Overview counted from the records | Overview tab | Automated and desk cases | Works |
| Inbox: join or keep apart, unclear reports, SMS without a place | Inbox tab | S2, S3.4 | Works |
| Check a case, correct it by hand, mark it false | Case panel | S3.3, S4.2 | Works |
| Approve, choose another team, move a team, cancel | Case panel | S1.4, S7.4, S10.2 | Works |
| Teams, stock, shelters, closed ways, river levels | Teams & supplies | S6, S7, desk cases | Works |
| Organisations, alerts, staff accounts | Own tabs, admin only | S9.4, desk cases | Works. No responder account has been made on the live site yet |
| Log of every decision | Log tab | S10.5 | Works |
| A new SOS appears by itself | Realtime | 1.3 seconds on the live site | Works |

## 4. Emergency Intelligence

The question here is whether it helps somebody **decide**, not only see that there is a flood.

| Decision | What the engine gives | Evidence | Verdict |
|---|---|---|---|
| Is this a new emergency? | Match with reasons, also for cases kept apart | S2, F1 74.1% against 61.1% for distance alone | Works; it misses pairs with a vague place |
| Can I believe it? | Reliability with reasons; Verified, Not verified, Conflicting, May be misleading, False | S3, 87.1% | Works; it is an estimate |
| Who is first? | Priority with reasons, changing with new information | S5.1, S7.1, 2,000 random cases | Works; it calls too many cases High |
| Who goes? | Team, way, shelter, what to carry, why not the closer team | S5.2, S6, 20 of 20 floods | Works; best only under our formula |
| Who waits, and why? | One reason for every case without a team | S6.1, S6.2 | Works |
| Has it changed? | A better use of a moving team, as an offer | S7.3 | Works |
| Which area next? | Area score, silent areas | Automated tests | Works; weights are our own |

**What it is not:** it does not predict floods, does not learn from data, and does not send anybody by itself. Gemini only reads text.

## One backend

The three screens and the engine use the same database and the same rules. S10.4 asks all three about one finished task and gets the same answer.
