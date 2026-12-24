# Checked against the question, line by line

Problem 04, DisasterTech. Final check on 24 December 2026, by using the live site, its API, the database rules and new tests, not by reading the code alone.

- **COMPLETE**: built and tested. Limits are written beside it.
- **PARTIALLY COMPLETE**: some of it works, some of it does not or was never tried for real.
- **SIMULATED**: for demonstration only.
- **NOT IMPLEMENTED**: missing.

## The 8 critical challenges

| # | Challenge | Status | Screen, server, database | Tested with | What is missing |
|---|---|---|---|---|---|
| 1 | Many sources | PARTIALLY COMPLETE | `/sos`, `/carry`, "Write a report" → `/api/report`, `/api/act` → `reports`, `incident_reports` | Seven kinds of report about one event became 1 case with 6 separate sources in Postgres; three did on the live site | **SMS:** the code works, but no control room SIM phone is connected, so a real SMS cannot arrive. **999 and Facebook:** an operator types them in; in the Drill they are SIMULATED |
| 2 | Duplicates | COMPLETE | Inbox: join, separate, undo. The original reports stay | 10 made-up floods, 4,000 reports: 93.4% of joined pairs were right | It finds 61.1% of the true pairs by itself |
| 3 | Reliability | COMPLETE | A score with reasons, and a history of checks that cannot be changed | False alarm or real incident told apart in 87.2% of made-up pairs. 30 copies of one post count as 1 source | Many new phones that agree on a lie can raise the score to 77. A person still decides |
| 4 | Map | COMPLETE | `/map`, the desk map, working offline | Place on the map against the place sent; road search against a second method, 200 trips | No drawn flood border, because we found no reliable source |
| 5 | Changing priority | COMPLETE | The number, its name and its reasons | 2,000 random cases: more danger, people, trust or waiting never lowers it | 42.2% of the less severe incidents are also called High |
| 6 | Limited resources | COMPLETE | The suggestion, supplies, shelters | The pairing against every possible pairing, 1,500 times: the same total. 25 random floods: no team used twice, no shelter too full, no truck in deep water | Speeds and amounts per person are our own planning numbers |
| 7 | Conditions change | COMPLETE | Close a way, new water level, a worse report → a new plan | Routes never cross a closed place. Rising water on the live site moved the case up and showed why | Closed ways and river levels are typed in by people |
| 8 | No connection | PARTIALLY COMPLETE | Phone queue, QR, offline map and task | The network cut in a browser, on the live site. 45 reports carried by one boat arrive once each | The SMS way out needs the SIM phone. Not tried with two real phones |

## The 8 technical expectations

| Expected | Status |
|---|---|
| Multi-source incident reporting | PARTIALLY COMPLETE, see challenge 1 |
| Duplicate incident detection | COMPLETE |
| Report reliability assessment | COMPLETE |
| GIS-based incident visualization | COMPLETE |
| Emergency priority classification | COMPLETE |
| Resource allocation and coordination | COMPLETE |
| Dynamic situation monitoring | COMPLETE for what people report. There is no live road or river feed |
| Administrative and responder dashboards | PARTIALLY COMPLETE. Both work and can be tried without login at `/drill` and `/team?try=1`. The admin has used the live desk; nobody has signed in as a real responder yet |

## The 6 research questions

Answers with reasons are in [ANSWERS.md](../ANSWERS.md).

| | Question | Status | Evidence |
|---|---|---|---|
| Q1 | Real or misleading? | COMPLETE | All 108 made-up false alarms were sent to a phone check first; so were 21% of the real ones |
| Q2 | New information | COMPLETE | Tested on the live site. This check found a bug here, see below |
| Q3 | Many requests, few teams | COMPLETE | Severe cases waited 175 minutes instead of 313, in 20 of 20 made-up floods. When there are far too many calls, 90% of severe cases finish at 555 minutes, against 545 with the old rule |
| Q4 | Inexact place | COMPLETE | Above 800 m no boat is suggested; one question is asked |
| Q5 | Thousands of reports | COMPLETE | Live: 1,000 reports saved in 2 seconds, all on the map after 11. In a local Postgres: 3,000, none lost |
| Q6 | Network trouble | PARTIALLY COMPLETE | See challenge 8 |

## The 10 final instructions

| # | Asked for | Status | Where, and the limit |
|---|---|---|---|
| 1 | Problem understanding | COMPLETE | `/about`, slide 2 |
| 2 | Research | COMPLETE | `/about` with links, slides 3 and 4. We read reports and news; we did not interview flood victims |
| 3 | Architecture | COMPLETE | [ARCHITECTURE.md](ARCHITECTURE.md), slide 6 |
| 4 | Working implementation | COMPLETE | The live site. Floods in Feni only; not cyclones, earthquakes or fires |
| 5 | Intelligent component | COMPLETE | `src/core`. AI only reads text |
| 6 | Data validation | COMPLETE | `/about`, source, date and limit of each dataset |
| 7 | Testing | COMPLETE | 210 automated tests, [TEST_REPORT.md](../TEST_REPORT.md) |
| 8 | Evaluation | COMPLETE | `/results`. Measured on made-up floods, because no labelled Bangladeshi flood reports exist for us |
| 9 | Security and reliability | COMPLETE | Row Level Security, private photos, limits, locked log. No independent review, no daily backups on the free plan |
| 10 | Future scalability | COMPLETE | `/about`, slide 10 |

## How well free text is read

New messages in Bangla, Banglish and English, with the answers written down first. After the first round missing words were added, so the second round used other messages, and nothing was changed after it.

| | Messages | Water level | Kind of danger | People | Emergencies missed |
|---|---|---|---|---|---|
| Round 1, our own rules | 30 | 30 | 24 | 27 | 5 |
| Round 1, Gemini with our rules, live site | 30 | 30 | 24 | 30 | 2 |
| **Round 2, our own rules** | 20 | 20 | **10** | 20 | **5** |
| **Round 2, Gemini with our rules, live site** | 20 | 17 | **19** | 17 | **0** |

So our own rules alone are much weaker at naming the danger. They are the way out when Gemini is off or in a rush. A missed emergency is not lost: it stays on the list as "other danger", or goes to a person when no place is known. The SOS button needs no reading at all, because the danger is tapped.

## What this check found and fixed

| Severity | What went wrong | Fix |
|---|---|---|
| High | When the same phone reported much deeper water, it was read as a contradiction. Trust fell, and a family in growing danger could move **down** the list | The newest report of each source counts. Rising water never costs trust |
| High | When water rose, trucks could no longer go and only a far boat was left. The longer way could push the case **down** the list although the danger had grown. Our first live test of rising water missed this; a second one at another place found it | The list uses how near any team is. Which team can really go is decided in the plan. Deeper water never lowers the priority |
| Medium | "We do not need help" was read as "trapped" | It is read as good news |
| Medium | When Gemini called a message "other", a danger our rules had heard was thrown away | The danger is kept |
| Medium | Everyday words for drowning, a broken leg, being in a tree or water over the head were not known | Added |
| Low | In an unchecked report, more people could lower the priority a little | The children, elderly and sick are counted on their own |
| Low, waiting | A very large number of Drill reports could make a real SOS wait to be read | `0004_live_first.sql` reads real ones first. Tested, **not yet run on the live database** |

## Checks on the live site

All in Drill mode, after the fixes: 345 cases, 344 pass, 1 warning (the first visit on slow 3G takes 9 to 12 seconds). 331 are the cases in [TEST_REPORT.md](../TEST_REPORT.md); 14 are new: strange and hostile input, joining, rising water, sending twice and free text. After them only one line changed, which keeps the danger our rules hear when Gemini says "other"; the SOS, photo and free text cases were run again on that version.

The rescue crew and desk screens were run with a stand-in for the sign-in, because no test accounts exist.
