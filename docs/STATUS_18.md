# The 18 points, checked against the code

24 December 2026. A point is **COMPLETE** only when it is built, connected to the real backend and tested. "Tested" here means automated tests and a simulated phone or desk browser. What still needs people, phones or agreements is marked **NEEDS REAL-WORLD VALIDATION**.

| # | Point | Status | What exists | What is missing |
|---|---|---|---|---|
| 1 | Citizen app: SOS | COMPLETE | `/sos`: danger, water level, people, words, GPS or a tap on the map or union, optional photo. One press is one SOS. "Received" only after the database has it. Number and steps on `/my` | A test on a real phone |
| 2 | Rescue app | COMPLETE | `/team`: accept or say why not, leave, arrive, count people, on or off duty, open cases without private details, past tasks, report people seen on the way. Works with no signal | Use by a real crew |
| 3 | Admin dashboard | COMPLETE | `/control`: overview counted from the records, cases, teams, organisations, staff accounts, alerts, log with older pages | |
| 4 | Emergency Intelligence | COMPLETE | `src/core`: one engine for the server, the phone, the Drill and the tests | |
| 5 | Many sources | PARTIALLY COMPLETE | App, SMS, QR, calls, Facebook posts typed in, volunteers and crews, organisations, and a live forecast from Open-Meteo. Each report keeps its source, time and place | 999, FFWC and Facebook have no open connection for us. River levels are typed in |
| 6 | Duplicates | COMPLETE | Distance, time, danger, words and people. Settings in `src/core/config.ts`. Unsure pairs go to a person; joins can be undone; the original reports stay | Finds 61.4% of pairs alone |
| 7 | Reliability | COMPLETE | Score with reasons. Verified, not verified, disputed, false. Every check is kept with name, time and note, and cannot be changed later | |
| 8 | Priority | COMPLETE | Critical, High, Medium, Low with reasons. Danger to life is never below High. Counted again on every change | |
| 9 | Resources | COMPLETE | Boats, trucks, ambulances, people on foot, shelters, water, food, ORS, first aid, life jackets. The best plan for all teams together, what to carry, what the store lacks. A person approves | Amounts per person are our planning numbers |
| 10 | Map monitoring | COMPLETE | Cases by priority, groups when crowded, filters by priority, danger, upazila and verification, teams, shelters, rivers, closed ways | No drawn flood border, because we have no reliable source |
| 11 | Works offline | COMPLETE | Queue on the phone, sent by itself later, never twice, honest status | |
| 12 | Map shows real data | COMPLETE | All markers come from the database; private places need a sign-in | |
| 13 | Roads and changing conditions | PARTIALLY COMPLETE | Crews and operators close and open ways, and the plan changes at once. River levels with source and time | No live road or river feed. FFWC access needs permission |
| 14 | Offline sync tested | NEEDS REAL-WORLD VALIDATION | Cut, slow and returning networks, refused and lost answers, two crews at once: all pass in simulation | Two real phones on a weak network |
| 15 | Research and architecture | COMPLETE | [ARCHITECTURE.md](ARCHITECTURE.md), [ALGORITHMS.md](ALGORITHMS.md), [DATABASE.md](DATABASE.md), [API.md](API.md), [ANSWERS.md](../ANSWERS.md), `/about` | |
| 16 | Checked data, open sources | COMPLETE | Every field, place, time and photo is checked. Sources, dates and limits are on `/about` | |
| 17 | Tests and measurements | COMPLETE | [TEST_SCENARIOS.md](TEST_SCENARIOS.md), [TEST_REPORT.md](../TEST_REPORT.md), [EVALUATION.md](EVALUATION.md), `/results` | No real labelled flood reports exist for us, so all measurements use made-up floods |
| 18 | Security, privacy, growth | NEEDS REAL-WORLD VALIDATION | Row Level Security on every table, private photo store, limits on requests, locked log | An independent security review, daily backups (not on the free plan), stronger servers |

## What outside services would need

| Service | What is needed | What works until then |
|---|---|---|
| 999 | An agreement | A call button on every page; an operator types in what is heard |
| FFWC river data | Written permission | An operator types in the level with its source |
| SMS from any phone | A SIM and an Android phone in the control room ([SETUP.md](../SETUP.md)) | An operator pastes the SMS |
| Satellite SMS | A Banglalink SIM and a place with no tower | Not tested, and `/about` says so |
