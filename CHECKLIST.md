# ResQNet: 80 points, one by one

Checked on 24 December 2026 against the code, the 210 automated tests and the live site.

- **Done**: built and tested.
- **Done, needs a real phone**: built and tested on a computer. The last proof needs a real phone, SIM card or mail account.

Live site: <https://resqnet-bd.vercel.app>. The Drill at [/drill](https://resqnet-bd.vercel.app/drill) needs no login.

## People who need help

| # | Point | Status | Where to see it |
|---|---|---|---|
| 1 | Public SOS | Done | `/sos`, no login. `/` is the home page |
| 2 | Household registration | Done | `/register`, gives an ID such as RQ4821 |
| 3 | Safe check-in | Done | `/check`: safe, water rising, help. The last answer is on `/family` |
| 4 | My SOS tracking | Done | `/my` |
| 5 | Volunteer reports | Done | `/control` with a volunteer account |
| 6 | Unique SOS ID | Done | `/my` shows e.g. SOS-266WCZ at once, also offline. The control room can search it |
| 7 | Location | Done | GPS, registered home, a tap on the map, or union |
| 8 | SOS status | Done | `/my`: not sent, submitted, under review, rescue assigned, in progress, resolved, closed. A team is named only after the control room sends it |

## Reading and scoring

| # | Point | Status | Where to see it |
|---|---|---|---|
| 9 | Gemini reads Bangla and Banglish | Done | `src/lib/server/gemini.ts` |
| 10 | Our own rules when Gemini is off | Done | `readText` in `src/core/text.ts` |
| 11 | Finding duplicates | Done | `matchScore` in `src/core/score.ts` |
| 12 | Joining duplicates | Done | Inbox: same, different, undo |
| 13 | Reliability score | Done | Incident page, with every reason |
| 14 | Priority score | Done | Incident page, with every reason |
| 15 | People at risk | Done | Line above the incident list: children, elderly, sick, severe danger |
| 16 | A person checks the AI result | Done | Confirm, no answer, false, correct |

## Control room

| # | Point | Status | Where to see it |
|---|---|---|---|
| 17 | Live dashboard | Done | `/control`, updates by itself |
| 18 | Incidents on a map | Done | `/control`, `/drill` |
| 19 | Incident details | Done | Tap an incident |
| 20 | Manual verification | Done | Low trust asks for a call first |
| 21 | Sorted by priority | Done | Incident list |
| 22 | A person approves every team | Done | "Suggestion. You decide." |
| 23 | Status updates | Done | Waiting, team sent, closed |
| 24 | Audit log | Done | Log tab |

## Teams, shelters and supplies

| # | Point | Status | Where to see it |
|---|---|---|---|
| 25 | Add rescue teams | Done | Teams and supplies: add, edit |
| 26 | Boats and vehicles | Done | Boat, truck, ambulance, on foot |
| 27 | Tasks for a team | Done | `/team` |
| 28 | Who is free | Done | Free, on task, off duty |
| 29 | Allocation | Done | `src/core/allocate.ts`, Hungarian method |
| 30 | Shelter capacity | Done | Inside, coming, free. It can never be overfilled |
| 31 | Medical supplies | Done | First aid, ORS. One box is used when a team goes to a sick person |
| 32 | Rescue finished | Done | Number rescued. People left behind stay on the list |
| 33 | Compared with first come, first served | Done | `/results` |

## Roads and silence

| # | Point | Status | Where to see it |
|---|---|---|---|
| 34 | Reporting a blocked road | Done | Control room, and one button on the boat |
| 35 | New route | Done | `src/core/roads.ts` |
| 36 | Travel time | Done | Real roads for vehicles, estimated speed for boats |
| 37 | Moving a team | Done | Suggested only when it helps much more |
| 38 | Home that cannot be reached | Done | Says why, and what vehicle or call is needed |
| 39 | Silent areas | Done | Quiet areas tab |
| 40 | Neighbourhood risk | Done | Area risk tab: a score with reasons, coloured on the map |

## Without internet

| # | Point | Status | Where to see it |
|---|---|---|---|
| 41 | Installable web app | Done, needs a real phone | Manifest and `public/sw.js` |
| 42 | SOS saved offline | Done | `src/lib/store.ts` |
| 43 | IndexedDB sync | Done | `tests/failure.test.ts`, "no internet" |
| 44 | QR from phone to phone | Done, needs two real phones | `/carry` |
| 45 | Tasks offline for the crew | Done, needs a real phone | `/team` |
| 46 | Map offline | Done | Our own drawing of Feni inside the app |
| 47 | Unique ID made offline | Done | Made on the phone, never repeated by the server |
| 48 | Sends by itself when the network returns | Done | Tested: sent once, not twice |

## SMS and messages

| # | Point | Status | Where to see it |
|---|---|---|---|
| 49 | SMS format | Done | `SOS RQ4821 6P 2C ROOF` |
| 50 | Android SMS forwarder | Done, needs a real phone and SIM | `/api/sms`, [SETUP.md](SETUP.md) |
| 51 | SMS typed in by hand | Done | Inbox: paste an SMS |
| 52 | SMS duplicates | Done | Same sender and words within 10 minutes count once |
| 53 | E-mail | Built, switched off | Needs a Google Apps Script, see [SETUP.md](SETUP.md) |
| 54 | Phone notification | Done, needs a real phone | Asked for after registering a home |
| 55 | SMS status | Done | Inbox: arrived, read, on map, team, safe. Our reply is marked sent or failed by the operator, because a web page cannot see a phone network |

## Data and safety

| # | Point | Status | Where to see it |
|---|---|---|---|
| 56 | Supabase database | Done | `supabase/migrations` |
| 57 | Login and roles | Done | Admin, operator, responder, volunteer |
| 58 | Row Level Security | Done | On every table, 27 tests |
| 59 | Private household data | Done | Seen only by the control room and the volunteer who wrote it. A responder sees only the assigned case |
| 60 | Keys stay on the server | Done | No key in the code or the browser |
| 61 | Spam limits | Done | Per phone and per network |
| 62 | Log that cannot be changed | Done | A lock in the database |

## Tests

| # | Point | Status | Where to see it |
|---|---|---|---|
| 63 | SOS to rescue | Done | `tests/engine.test.ts`, `tests/db.test.ts` |
| 64 | Duplicate SOS | Done | `tests/engine.test.ts` |
| 65 | Wrong location | Done | `tests/areas.test.ts`, `tests/engine.test.ts` |
| 66 | No internet | Done | `tests/failure.test.ts` |
| 67 | Gemini fails | Done | Down, slow, over the limit, nonsense: 11 tests |
| 68 | SMS fails | Done | Wrong key, server down, phone stopped: 6 tests |
| 69 | No team, medicine or shelter | Done | `tests/areas.test.ts` |
| 70 | 1,000 reports | Done | Live server: saved in 2.5 s, on the map in 11 s, 0 lost |
| 71 | First come, first served against ResQNet | Done | 313 against 175 minutes in severe cases (computer test) |
| 72 | Results page | Done | `/results` |
| 73 | Test evidence | Done | `/results` lists every test. Made by `npm run proof` |

## Documents

| # | Point | Status | Where to see it |
|---|---|---|---|
| 74 | Limits | Done | `/about` |
| 75 | Data sources | Done | `/about` |
| 76 | Live and Drill apart | Done | Locked in the database |
| 77 | Architecture diagram | Done | `/about`, [README](README.md) |
| 78 | Demo video | Done | With the submission files. English captions, no voice |
| 79 | Presentation | Slides done | 11 slides for 10 minutes. The team still has to practise |
| 80 | Way to real use | Done | `/about` |

## Still open

These need people and devices, not code: a responder on a real phone in airplane mode, the QR code between two phones, one notification on a phone, the SMS phone with a SIM card, and the mail account.
