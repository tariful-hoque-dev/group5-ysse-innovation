# Every point of the question, with proof

Problem 04, DisasterTech. "Drill" means https://resqnet-bd.vercel.app/drill, which needs no login.

## The 8 critical challenges

| # | Challenge | What we did | See it |
|---|---|---|---|
| 1 | Many sources | App (with a photo), SMS, QR, operator (calls, social posts), organisations, volunteers and rescue crews all become one kind of report | Drill: press "Next report". Code: `src/core/pipeline.ts` |
| 2 | Duplicates | Distance 40%, time 15%, danger 15%, words 15%, people 15%. Sure: joined. Unsure: a person is asked | Drill > Inbox. 93.3% of joined pairs right, 61.4% of true pairs found by themselves |
| 3 | Reliability | A score from 5 to 99 with reasons: registered ID, separate sources, GPS, river level, copied text, contradictions | Open any incident. Tests: "reliability and priority stay separate" |
| 4 | Map | 48 areas of Feni, roads and rivers inside the app. A circle shows how unsure a place is | Drill map, also offline |
| 5 | Changing priority | Chance × people × severity ÷ travel time, plus waiting. Scored again on every change and every 5 minutes | The numbers under "Priority" |
| 6 | Limited resources | Hungarian method pairs all teams at once: water depth, seats, first aid, free places in shelters | Drill: the suggestion with reasons |
| 7 | Conditions change | A blocked way or a worse report makes a new plan. A better use of a moving team is offered, not forced | Drill > Teams & supplies. Tests: "a blocked road changes the plan" |
| 8 | No connection | SMS, then QR phone to phone, then a queue on the phone. The responder page works offline | `/carry`, `/team?try=1` in airplane mode. Checked in a browser with the network cut: every page opens, the boat map draws, an SOS is saved on the phone. A rescue phone that was offline for 2 hours and closed, with its sign-in run out, still finished its task and sent every update in order |

## The 8 technical expectations

| Expected | Where it is |
|---|---|
| Multi-source incident reporting | `/sos`, SMS, `/carry` (QR), and "Write a report" for operators and volunteers |
| Duplicate incident detection | `src/core/pipeline.ts`; Drill > Inbox shows the pairs a person must decide |
| Report reliability assessment | `src/core/score.ts`; "Reliability" with its reasons in every incident |
| GIS-based incident visualization | The map, with areas, rivers, roads, routes and a circle for an unsure place |
| Emergency priority classification | `src/core/score.ts`; the list is ordered by priority, with the reasons |
| Resource allocation and coordination | `src/core/allocate.ts`; teams, seats, first aid and shelter places |
| Dynamic situation monitoring | Changes reach the control room by realtime; blocked ways, river levels and quiet areas |
| Administrative and responder dashboards | `/control` (login), `/team` (login), and both without login at `/drill` and `/team?try=1` |

## The 6 research questions

**1. How to tell a real emergency from a misleading report?** We do not pretend to know. We estimate it from things that can be checked, show the reasons, and ask for a phone call when the score is below 45. A copied post is not new evidence. A low score never cancels an SOS. One unchecked post saying "200 people" counts as 20 until somebody confirms.

**2. How should priority change with new information?** The score is always calculated again from all the reports of the incident, never adjusted by hand. If water rises from waist to chest, the case moves up at once. If a call confirms it, trust goes up and so does priority.

**3. How to optimise under limited resources?** We look for the best total for all teams together, not the nearest team for the first case. In 20 made-up floods, severe cases waited 176 minutes instead of 313 with first come, first served.

**4. What if the location is not exact?** Every location carries a radius. GPS is about 40 m, a union name about 2 km. Above 800 m the system does not send a boat blindly. It asks one question: "Where exactly?" Two vague reports are never joined by a machine alone.

**5. What about thousands of reports at once?** Reports are saved first, in a queue, and read in batches of 100 by one worker at a time. In a rush our own rules read everything, without waiting for Gemini. If reading fails three times, a person sees it. The engine reads 1,000 reports in about a second on our computer. The live server result is on `/results`.

**6. How to stay useful with no network?** The app, the map and the task are stored on the phone. Actions are saved with a time and sent later. The same engine makes a new route on the boat's own phone.

## The 10 final instructions

| # | Asked for | Where |
|---|---|---|
| 1 | Problem understanding | `/about`, "How big the problem is" and "Why help comes late"; slide 2 |
| 2 | Research | `/about`, every source was opened and read on 24 Dec 2026; slides 3 and 4 |
| 3 | Architecture | README, diagram and "Why we built it this way"; slide 7 |
| 4 | Working product | The live link and the Drill |
| 5 | Real intelligent part | `src/core`: matching, scoring, optimising, routing. AI only reads text |
| 6 | Data validation | `/about`, source, date, licence and limit of each dataset. Every input is checked in `src/lib/clean.ts` |
| 7 | Tests | `npm test`: 224 tests with normal, unusual and failing cases, listed on `/results`; ten scenarios with input, expected and real result in [docs/TEST_SCENARIOS.md](docs/TEST_SCENARIOS.md) |
| 8 | Measured results | `/results`, with the weak points; `npm run evaluate -- final` |
| 9 | Security | Row Level Security on every table, server-only writes, locked log, rate limits; `tests/db.test.ts` |
| 10 | Future | `/about`, "The way to real use"; slide 11 |

## What is simulated

In the Drill: all people, phones, teams, 999 calls and Facebook posts. The floods in the evaluation. Nothing else.

## What we disclose

Frameworks, libraries, APIs and data are listed in the README and on `/about`. AI coding tools were used to build it. The numbers come from our own tests, which anyone can run again.
