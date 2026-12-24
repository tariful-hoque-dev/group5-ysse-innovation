# Checked against the question, line by line

Problem 04, DisasterTech. 24 December 2026. Checked by using the live site, its API, the database rules and tests, not by reading the code alone.

| Status | Meaning |
|---|---|
| **COMPLETE** | Built and tested. Limits are written beside it |
| **PARTIALLY COMPLETE** | Some of it works, some does not |
| **SIMULATED** | For demonstration only |
| **NOT IMPLEMENTED** | Missing |
| **NOT VERIFIED** | Built, but never tried for real |

| | COMPLETE | PARTIALLY COMPLETE | NOT IMPLEMENTED |
|---|---|---|---|
| 8 challenges | 6 | 2 | 0 |
| 8 technical expectations | 7 | 1 | 0 |
| 6 research questions | 5 | 1 | 0 |
| 10 final instructions | 10 | 0 | 0 |

IDs like S2.1 are in [TEST_SCENARIOS.md](TEST_SCENARIOS.md), formulas in [ALGORITHMS.md](ALGORITHMS.md), numbers in [EVALUATION.md](EVALUATION.md).

# A. What the question asks for

## The 8 critical challenges

| # | Official requirement | In ResQNet | Status | Evidence | Gap that is left | What would fix it |
|---|---|---|---|---|---|---|
| 1 | Many sources | App, QR, SMS, calls, posts, volunteers, crews and organisations all become one kind of report | PARTIALLY COMPLETE | Seven kinds about one event became 1 case with 6 separate sources; three did on the live site | **SMS: NOT VERIFIED**, no SIM phone is connected. **999 and Facebook** are typed in by an operator; in the Drill they are **SIMULATED** | A SIM and an Android phone in the control room; an agreement with 999 |
| 2 | Duplicates | Match from distance, time, danger, words and people; join, separate, undo; reasons also when kept apart | COMPLETE | S2. Precision 93.3%, F1 74.1% against 61.1% for distance alone | Finds 61.4% of the pairs by itself | Ask for the place in the first call |
| 3 | Reliability | Score with reasons; Verified, Not verified, Conflicting, May be misleading, False; history of checks | COMPLETE | S3. Right in 87.1% of made-up pairs. 30 copies count as 1 source | Many new phones that agree on a lie can reach 77 | A person decides; later, learn from pilot data |
| 4 | Map | Cases, teams, shelters, closed ways, rivers, areas, circles for unsure places, offline | COMPLETE | S4. Place on the map against the place sent; road search against a second method, 200 trips | No flood border on the map | A reliable source for it |
| 5 | Changing priority | Number, name, reasons, and what changed it | COMPLETE | S5.1, S7.1. 2,000 random cases | 41.9% of the less severe cases are also called High | Tune the names with rescue teams |
| 6 | Limited resources | Teams, seats, first aid, stock, shelter places, access by road or water; why this team and not the closer one | COMPLETE | S5.2, S6. The pairing against every possible pairing, 1,500 times | Best only under our formula. Speeds are our assumption | Measure real speeds in a pilot |
| 7 | Conditions change | Closed way, new water level, worse report → a new plan | COMPLETE | S7 | Closed ways and rivers are typed in by people | Permission to use FFWC data |
| 8 | No connection | Phone queue, QR, offline map and task, honest status | PARTIALLY COMPLETE | S8: 60% loss, all 79 arrive once. 45 SOS carried by one boat | **NOT VERIFIED** between two real phones; SMS needs the SIM | One afternoon with two phones and a SIM |

## The 8 technical expectations

| Official requirement | In ResQNet | Status | Evidence | Gap and fix |
|---|---|---|---|---|
| Multi-source incident reporting | `/sos`, `/carry`, `/api/sms`, "Write a report" | PARTIALLY COMPLETE | S1, S2 | As challenge 1 |
| Duplicate incident detection | `src/core/score.ts`, Inbox | COMPLETE | S2 | As challenge 2 |
| Report reliability assessment | `src/core/score.ts`, `explain.ts` | COMPLETE | S3 | As challenge 3 |
| GIS-based incident visualization | `/map`, `/control` | COMPLETE | S4, browser cases | As challenge 4 |
| Emergency priority classification | Critical, High, Medium, Low | COMPLETE | S5 | As challenge 5 |
| Resource allocation and coordination | `src/core/allocate.ts` | COMPLETE | S6 | As challenge 6 |
| Dynamic situation monitoring | Realtime desk, area risk, silent areas | COMPLETE | S7. 1.3 s from phone to desk, live | No live road or river feed |
| Administrative and responder dashboards | `/control`, `/team`; both without login at `/drill` and `/team?try=1` | COMPLETE | S9, S10.4. On 24 December a rescue account made by the admin signed in on the live site and finished two Drill rescues, see [SQA_REPORT.md](SQA_REPORT.md) | No real rescue team has used it |

## The 6 research questions

Answers with reasons are in [ANSWERS.md](../ANSWERS.md).

| | Official question | In ResQNet | Status | Evidence | Gap |
|---|---|---|---|---|---|
| Q1 | Real or misleading? | Signs that can be checked, then a call | COMPLETE | 108 of 108 made-up false alarms were held for a call | So were 21.1% of the real ones |
| Q2 | New information | Counted again from all reports, never by hand | COMPLETE | S3, S7.1 | Rivers are typed in |
| Q3 | Many requests, few teams | Best total for all teams together | COMPLETE | Severe cases waited 176 minutes instead of 313, in 20 of 20 floods | With far too many calls, 90% of severe cases finish at 555 minutes, against 545 with the old rule |
| Q4 | Inexact place | A circle; above 800 m one question instead of a boat | COMPLETE | S4 | Needs somebody to answer the phone |
| Q5 | Thousands of reports | Save first, read in groups of 100 | COMPLETE | Live: 1,000 saved in 2 s, on the map after 11 s. Local: 3,000, none lost | More than that was not tried |
| Q6 | Network trouble | Queue, SMS, QR, offline engine | PARTIALLY COMPLETE | S8 | As challenge 8 |

## The 10 final instructions

| # | Official deliverable | Where | Status | Limit |
|---|---|---|---|---|
| 1 | Problem understanding | `/about`, slide 2 | COMPLETE | |
| 2 | Research | `/about` with links, slides 3 and 4 | COMPLETE | Reports and news; we did not interview flood victims |
| 3 | Architecture | [ARCHITECTURE.md](ARCHITECTURE.md), [DATABASE.md](DATABASE.md), slide 7 | COMPLETE | |
| 4 | Working implementation | The live site, [PILLARS.md](PILLARS.md) | COMPLETE | SOS from the whole country, rescue only in Feni; floods, not cyclones, earthquakes or fires |
| 5 | Intelligent component | `src/core`, [ALGORITHMS.md](ALGORITHMS.md) | COMPLETE | Rules and optimisation, not trained machine learning. AI only reads text |
| 6 | Data validation | `/about`, [DATABASE.md](DATABASE.md) | COMPLETE | |
| 7 | Testing | [TEST_SCENARIOS.md](TEST_SCENARIOS.md), 425 automated tests, [TEST_REPORT.md](../TEST_REPORT.md) | COMPLETE | No real phones |
| 8 | Evaluation | `/results`, [EVALUATION.md](EVALUATION.md) | COMPLETE | Made-up floods only |
| 9 | Security and reliability | [SECURITY.md](SECURITY.md) | COMPLETE | No independent review, no daily backups |
| 10 | Future scalability | `/about`, [ARCHITECTURE.md](ARCHITECTURE.md), slide 11 | COMPLETE | A plan, not a test |

## Rules of the competition

| Rule | Status | Note |
|---|---|---|
| Bangladesh context, realistic | COMPLETE | Real map of Feni, Bangla first, 999 on every public page |
| Data, libraries, APIs and AI tools are named | COMPLETE | `/about` and the README |
| Simulated parts are marked | COMPLETE | "Drill" and "made-up number" on the screen, and the README |
| No secrets in the public code | COMPLETE | Files and history searched |
| Live link and PowerPoint handed in before 25 December, 11:00 | Still to do | By the team lead |

# B. What we added beyond the question

Family list and registration, "We are safe" check, silent areas, area risk, organisations, public alerts, photos, five-day forecast, supplies per trip, the Drill. The question does not ask for these by name. They are described in [STATUS_18.md](STATUS_18.md).

# C. Ideas for later, not built

Official links with 999 and FFWC, a paid SMS gateway, other districts and other disasters, learning from real reports, a second database, a second factor for staff, satellite SMS (Banglalink, not tested).

# D. How it was checked

## How well free text is read

New messages in Bangla, Banglish and English, with the answers written down first. After the first round missing words were added, so the second round used other messages, and nothing was changed after it.

| | Messages | Water level | Kind of danger | People | Emergencies missed |
|---|---|---|---|---|---|
| Round 1, our own rules | 30 | 30 | 24 | 27 | 5 |
| Round 1, Gemini with our rules, live site | 30 | 30 | 24 | 30 | 2 |
| **Round 2, our own rules** | 20 | 20 | **10** | 20 | **5** |
| **Round 2, Gemini with our rules, live site** | 20 | 17 | **19** | 17 | **0** |

So our own rules alone are much weaker at naming the danger. They are the way out when Gemini is off or in a rush. Since the quality test of 24 December ([SQA_REPORT.md](SQA_REPORT.md), BUG-25) a message that nobody understood counts like people who are trapped, and a person is asked to read it. Measured again on 20 new messages, see [EVALUATION.md](EVALUATION.md), section 4. The SOS button needs no reading at all, because the danger is tapped.

## What this check found and fixed

| Severity | What went wrong | Fix |
|---|---|---|
| High | When the same phone reported much deeper water, it was read as a contradiction. Trust fell, and a family in growing danger could move **down** the list | The newest report of each source counts. Rising water never costs trust |
| High | When water rose, trucks could no longer go and only a far boat was left. The longer way could push the case **down** the list although the danger had grown. Our first live test of rising water missed this; a second one at another place found it | The list uses how near any team is. Which team can really go is decided in the plan. Deeper water never lowers the priority |
| Medium | "We do not need help" was read as "trapped" | It is read as good news |
| Medium | When Gemini called a message "other", a danger our rules had heard was thrown away | The danger is kept |
| Medium | Everyday words for drowning, a broken leg, being in a tree or water over the head were not known | Added |
| Low | In an unchecked report, more people could lower the priority a little | The children, elderly and sick are counted on their own |
| High | When two people disagreed about the water, the newest report won. A later "ankle" from a neighbour could lower a family whose first report said "roof" | The worse report counts until somebody has checked (S3.2) |
| Medium | A call for food alone was named "other danger" | It is named "No food or water" |
| Medium | Two different Facebook posts typed in by one operator counted as one source | They count as two; calls typed in by one operator still count as one |
| Low | In "Other cases nearby", a vague place was shown as "may be the same" | It says that only a call can tell |
| Low, waiting | A very large number of Drill reports could make a real SOS wait to be read | `0004_live_first.sql` reads real ones first. Tested, **not yet run on the live database** |

## Checks on the live site

All in Drill mode, after the fixes: 345 cases, 344 pass, 1 warning (the first visit on slow 3G takes 7 to 12 seconds). 331 are the cases in [TEST_REPORT.md](../TEST_REPORT.md); 14 are new: strange and hostile input, joining, rising water, sending twice and free text. The last four fixes in the table above came later and were tested with the automated tests and the ten scenarios. After the 345 cases only one line changed, which keeps the danger our rules hear when Gemini says "other"; the SOS, photo and free text cases were run again on that version.

The rescue crew and desk screens were run with a stand-in for the sign-in, because no test accounts exist.
