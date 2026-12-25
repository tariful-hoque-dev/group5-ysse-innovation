<p align="center"><img src="public/logo.webp" alt="ResQNet" height="120"></p>

<h3 align="center">One network for flood rescue in Bangladesh: every SOS on one map, the most urgent first, even when the internet is gone.</h3>

<h3 align="center">Live: <a href="https://resqnet-bd.vercel.app">resqnet-bd.vercel.app</a></h3>

<p align="center">
<a href="https://resqnet-bd.vercel.app/drill">Run the Drill (no login)</a> ·
<a href="https://resqnet-bd.vercel.app/results">Test results</a> ·
<a href="https://resqnet-bd.vercel.app/about">Limits and sources</a> ·
<a href="#documents">All documents</a>
</p>

<p align="center"><a href="https://resqnet-bd.vercel.app/drill"><img src="docs/images/control-room.webp" alt="Control room in the Drill: cases sorted by priority, a map of Feni, and a suggested boat that a person approves" width="900"></a></p>
<p align="center"><sub>The control room in the Drill. The map of Feni is real, the people are made up.</sub></p>

Built by Group 5 for YSSE INNOVATION 1.0, Problem 04 (DisasterTech). It covers all 43 unions and 5 municipalities of Feni.

> In danger, call **999**. ResQNet is not connected to any government rescue team yet.

## Try it now

| Open | What you can do there |
|---|---|
| [Home](https://resqnet-bd.vercel.app) | See the app as people in Feni see it. "English" is at the top |
| [Drill](https://resqnet-bd.vercel.app/drill) | Be the control room for a made-up flood. Press "Start the Drill", open the top case, send a boat |
| [SOS in the Drill](https://resqnet-bd.vercel.app/sos?mode=drill) | Send a practice SOS and follow it |
| [Rescue team practice](https://resqnet-bd.vercel.app/team?try=1) | Be the crew on the boat. It keeps working in airplane mode |
| [Map of the 64 districts](https://resqnet-bd.vercel.app/map?view=bd) | Every district can be tapped, searched and filtered |
| [Map in the Drill](https://resqnet-bd.vercel.app/map?mode=drill) | Shelters, hospitals and closed roads |
| [Test results](https://resqnet-bd.vercel.app/results) | The numbers below, and how they were measured |
| <img src="docs/images/qr.png" alt="QR code of the live site" width="110"> | Scan to open the live site on a phone |

**Please practise only in the Drill.** An SOS sent without `?mode=drill` goes to the real list.

<table>
<tr>
<td><img src="docs/images/home-bn.webp" alt="Home page in Bangla with the SOS button and 999" width="210"></td>
<td><img src="docs/images/sos.webp" alt="SOS form: what is wrong, where is the water" width="210"></td>
<td><img src="docs/images/map.webp" alt="Map of Feni with shelters and hospitals" width="210"></td>
<td><img src="docs/images/team.webp" alt="Rescue team page with one task and the route" width="210"></td>
</tr>
<tr>
<td align="center">Home, Bangla first</td>
<td align="center">SOS</td>
<td align="center">Map</td>
<td align="center">Rescue team</td>
</tr>
</table>

## Three kinds of accounts

An SOS never needs an account. An account adds the rest.

| Account | How it starts | What it opens |
|---|---|---|
| **User** | Signs up with a mobile number | SOS with name and number, my SOS list on every phone, volunteers nearby, way to a hospital or shelter, profile |
| **Volunteer** | Signs up, then waits. An admin phones the number and approves | Incoming SOS, cases nearby, my task, navigation, on or off duty, sharing a place (to about 1 km) only when the volunteer says so |
| **Admin or operator** | Made only by an admin, never by sign-up | Dashboard, all SOS, map, incidents, flood monitoring, services, teams. Only an admin sees users and approves volunteers |

The server and the database check the role each time. The menu only follows it.

## What it does

| Step | What happens |
|---|---|
| **Ask for help** | Tap where the water is on your body, then SOS. Add a photo if you like: it goes after the SOS, so it never holds it up. No login. Bangla and English. |
| **No internet** | Send an SMS such as `SOS RQ4821 6P 2C ROOF`. With no signal, a boat's phone scans your QR code and carries the SOS until it finds internet. |
| **One incident, not five** | Reports of the same event are joined by distance, time, danger, words and number of people. When it is not sure, it asks a person. |
| **Who first** | Priority = chance that help is needed × people × severity ÷ travel time, more for long waits. Every score shows its reasons and a name: Critical, High, Medium or Low. |
| **Who goes** | A suggestion of team, route and shelter that fits water depth, boat size, first aid and free places. **A person approves every team.** |
| **On the boat** | The crew accepts, or says why it cannot go and the plan is made again. One big button at a time. The responder page keeps working with no internet and sends its updates later. |
| **Blocked way** | One tap, and the plan is made again for everybody it touches. |
| **Silence** | Asks registered homes "Are you safe?" and shows areas that are unusually quiet. Silence alone never sends a boat. |
| **Where to look first** | Every area gets a risk score with its reasons: people waiting, children, elderly and sick, the river, and quiet homes. |
| **What to carry** | Water, food, ORS, first aid and life jackets for each case, and what the store lacks for one day. |
| **The way to safety** | A real road route to a hospital, fire station, police station or shelter, on foot or by car, with the steps. It goes around flooded areas and closed roads that the control room knows. It never says that a way is safe. |
| **Floods with a source** | The control room marks a flooded area with its source. It is red only after a person has checked it. Newspaper headlines are shown beside it, marked as not checked. |
| **Alerts for everybody** | The control room publishes a warning with its source and end time. It shows on the home page. |
| **Every SMS followed** | Arrived, read, on the map, team, safe. The reply is written for the operator and says only what is true. |

## Screens

| Screen | Address | What is on it |
|---|---|---|
| Welcome, log in, sign up | `/`, `/login`, `/signup`, `/reset` | Shown first on a new phone, with the SOS button always there. A forgotten password is set again with a code that an admin reads out by phone |
| Home | `/` | Alerts, your place, SOS button, 999, flood status, closed roads, nearest hospitals and open shelters, family status |
| SOS | `/sos` | Danger, water level, people, place by GPS or marked on the map, with its address, contact, photo |
| My SOS | `/my` | SOS number, status and every step |
| Map | `/map` | 4,134 hospitals, clinics, fire stations, police stations and shelters of all Bangladesh from OpenStreetMap and REACH, with search, filters, details and layers. A tab for Feni with closed roads, river levels and open SOS for each union. Another tab shows all 64 districts and 8 divisions with their official borders: search, filter, flood risk, past floods, flood alerts now and open SOS as separate layers ([how it was made and checked](docs/GIS_MAP.md)) |
| Way to safety | `/navigate` | From where, to where, distance, time, steps, warning. The last way stays on the phone |
| Floods | `/floods` | Checked alerts, headlines of four newspapers, past floods with their sources |
| Volunteers | `/volunteers` | Checked volunteers on duty nearby, without phone numbers |
| Numbers and advice | `/numbers`, `/info` | Official emergency numbers with their source, and what to do in a flood. Both open without internet |
| Family | `/family` | Family ID, QR for a second phone, members kept on the phone, emergency contacts |
| Notifications | `/alerts` | SOS steps, warnings, family check-in |
| Profile | `/profile` | Name, number, contact person, area, password. Language, location and notifications are in `/settings` |
| Rescue team | `/team` | Home, incoming SOS, cases nearby, accept or refuse, one task, the route, open cases, past tasks, on or off duty, works offline |
| Control room | `/control`, `/drill` | Dashboard, all SOS, users, volunteers, cases, map with filters, flood monitoring, services, inbox, teams, organisations, supplies, alerts, log. The Drill needs no login |

Add `?mode=drill` to a citizen page to use it with made-up data.

## How it works

```mermaid
flowchart TD
  A[App] --> I
  S[SMS phone] --> I
  Q[QR carried by a boat] --> I
  O[Operator: calls, social posts] --> I
  I[Intake: check and save the raw report first] --> K[(Queue in Postgres)]
  K --> E[Read the text: Gemini, or our own rules]
  E --> D[Join duplicates]
  D --> R[Reliability score]
  R --> P[Priority score]
  P --> M[Best plan: Hungarian method + road and boat routes]
  M --> H{A person approves}
  H --> T[Responder page, works offline]
  T -->|on the way, arrived, blocked, done| P
  H --> L[(Log that cannot be changed)]
```

The engine in [`src/core`](src/core) is plain TypeScript with no server code in it. The same files run on the server, on a boat's phone with no internet, in the Drill, and in the tests.

## Why we built it this way

| We chose | We also considered | Reason |
|---|---|---|
| Save the raw report first, read it later | Read it while the sender waits | A slow AI or a crash can never lose an SOS |
| A queue table in Postgres, woken by `pg_cron` | Kafka, RabbitMQ | One free service instead of two, and reports and queue are saved together |
| AI only turns text into fields | AI decides priority | A decision about life must be explainable and repeatable |
| Our own rules when the AI is off | Wait for the AI | The system must work when the AI does not |
| The Hungarian method for all teams at once | Nearest team to the top case | The nearest team is sometimes the only one that can reach somebody else |
| A person approves | Fully automatic sending | A wrong boat costs lives, and somebody must be responsible |
| A web app with a service worker | An Android app | Opens from a link, nothing to install during a flood |
| QR from phone to phone | Bluetooth mesh, LoRa | Works on phones people already own. LoRa needs new hardware |
| Our own drawing of Feni inside the app | Only online map tiles | The map must open with no internet |

## Tested, with numbers

20 made-up floods that the rules had never seen, four ways of working, same boats, callers and speeds. Busy night: 90 reports in 3 hours.

| | First come, first served | Same, duplicates joined | Our priority, but the nearest team | ResQNet |
|---|---|---|---|---|
| Average wait in severe cases | 313 min | 252 min | 232 min | **176 min** |
| People rescued in the first 3 hours | 68 | 87 | 90 | **116** |
| Wasted trips | 29 | 23 | 46 | **19** |

ResQNet was better in 20 of 20 floods. These are computer tests, not results from a real rescue. Boat speeds and call answers are our assumptions. **Where it is weak:** with far too many calls, 90% of severe cases finish at 555 minutes, slightly later than the 545 of the old rule, and about 39% of matching pairs are not joined by themselves.

**On the live server**, 24 December 2026: 1,000 made-up reports sent at once were saved in about 2 seconds, all were on the map after 11 seconds, and none was lost. One SOS from a phone appeared on the control room screen in 1.3 seconds. In a rush like this our own rules read the text, because the free Gemini is too slow for it.

```bash
npm install
npm test                      # 425 tests: engine, SMS reading, accounts and roles, database rules, and what happens when Gemini, SMS or the internet fails
npm run scenarios             # the ten scenarios, writes docs/TEST_SCENARIOS.md
npm run evaluate -- final     # makes the table above again, about one minute
npm run livecheck -- https://your-site 1000   # the live server test, Drill data only
npm run dev                   # http://localhost:3210/drill needs no keys
```

How good are the scores? In 10 made-up floods all 108 false alarms were sent to a phone check first, and 95.6% of severe incidents were named Critical or High. So were 41.9% of the less severe ones. Reports that were joined were right 93.3% of the time. We have no real labelled data. More on [Test results](https://resqnet-bd.vercel.app/results).

Full setup with database, SMS phone and e-mail: [SETUP.md](SETUP.md).

## Safety and privacy

- Every table has Row Level Security. The browser can never write to a table; it asks the server.
- Responders see only the case they were sent to. The public never sees names, phone numbers or places.
- Names and phone numbers are removed before any text goes to Gemini.
- Photos are in a private store. Only the phone that sent the SOS can add one, only staff on that case can see it, and hidden place and phone details are removed.
- The log of decisions has a database lock: rows cannot be edited or deleted, not even by an admin in the app.
- Drill data and real data can never mix, and phone numbers in the Drill cannot be dialled.

## What it cannot do yet

An SOS is taken from all 64 districts, but the prepared rescue teams, the road map inside the app and the unions are only those of Feni, the pilot district. Volunteers can sign up from every district. The list of hospitals and stations covers the country but is not complete: about one in three fire stations is in it. A mobile number is not checked by SMS, so an admin phones a volunteer before the approval. Elsewhere the app says so and tells people to call 999 first. It is for floods only. No control room SIM phone is connected yet, so a real SMS cannot arrive. It has not been tested with a real rescue team, has no agreement with 999, and has not been tested over satellite. River levels are typed in by an operator. The rain and river forecast is an estimate by a computer model. In the Drill, calls to 999 and Facebook posts are simulated. The full list is on the [Limits and sources](https://resqnet-bd.vercel.app/about) page.

## Team

| Wing | Member | GitHub |
|---|---|---|
| 1. Web Development & CMS | Choity Dhar | [choitydhar143](https://github.com/choitydhar143) |
| 2. Software & App Engineering | Tasfia Islam Raisha | [tash-9](https://github.com/tash-9) |
| 3. Systems Automation & DataOps | Sagor Das | [DasSagor](https://github.com/DasSagor) |
| 4. AI Integration & Cybersecurity | Tariful Hoque (Team Lead) | [tariful-hoque-dev](https://github.com/tariful-hoque-dev) |
| 5. Tech Research & Innovation | Zakia Sultana Fabiha | [ZakiaFabiha-15](https://github.com/ZakiaFabiha-15) |

Instructor: Chowdhury Jameul Azim, Junior Associate.

## Documents

| About | Read |
|---|---|
| The question | [Checked against the question](docs/COMPLIANCE.md) · [Every point, with proof](ANSWERS.md) · [The 18 points and their status](docs/STATUS_18.md) · [80-point checklist](CHECKLIST.md) |
| How it is built | [The four parts](docs/PILLARS.md) · [Architecture](docs/ARCHITECTURE.md) · [Algorithms with formulas](docs/ALGORITHMS.md) · [Database](docs/DATABASE.md) · [API](docs/API.md) |
| Tests | [Measured results](docs/EVALUATION.md) · [Ten test scenarios](docs/TEST_SCENARIOS.md) · **[Quality test, 30 defects](docs/SQA_REPORT.md)** · [Phone test report](TEST_REPORT.md) · [Newest mobile round](docs/MOBILE_TEST_REPORT.md) · [Test it on your own phone](docs/PHONE_CHECKLIST.md) |
| Safety and setup | [Security and reliability](docs/SECURITY.md) · [Setup guide](SETUP.md) · [License](LICENSE) |

## Credits

Data: OpenStreetMap contributors (ODbL), BBS / OCHA through geoBoundaries (CC BY 3.0 IGO), district borders from BBS / OCHA COD-AB (CC BY 3.0 IGO), large rivers on the login picture from Natural Earth (public domain), flood risk from INFORM Bangladesh 2022 (CC BY), flood alerts from GDACS, cyclone shelters from REACH through HDX, addresses by Nominatim (OpenStreetMap), routes by Valhalla (FOSSGIS) and OSRM, flood picture from NASA GIBS, headlines from the public feeds of Prothom Alo, Jago News 24, The Daily Star and The Business Standard, forecast by Open-Meteo (CC BY 4.0, free for non-commercial use). Built with Next.js, React, Tailwind CSS, Supabase, Leaflet, Gemini API, qrcode, jsQR, web-push and the Roboto and Noto Sans Bengali fonts. AI coding tools were used while building.
