# The ten test scenarios

This file is written by `npm run scenarios`. Nothing in the column "What happened" was typed by hand. Last run: 2026-12-24 01:13 UTC.

**45 of 45 checks pass, 0 fail.**

**How it runs.** The real route handlers (`/api/report`, `/api/act`, `/api/staff`, `/api/drill`), the real worker, the real engine and a real Postgres in memory with our migrations. The network test also uses the real store of the phone. **What is a stand-in:** the account server (a test token stands for each role) and the network. All people and numbers are made up. No real alert was sent and nobody was called.

**What it does not show.** It is not a test with real phones, a real SIM card or a real crew. What was tried on the live site is in [TEST_REPORT.md](../TEST_REPORT.md).

## S1. Normal emergency

| ID | Objective | Input | Expected | What happened | Result |
|---|---|---|---|---|---|
| S1.1 | The SOS is stored before the phone hears "received" | 5 people, 2 children, water at the roof, GPS, phone number | HTTP 200, the ID under "received", 1 row in the database | HTTP 200, received true, 1 row | **PASS** |
| S1.2 | The engine makes a case with a place, a priority and reasons | The same SOS | A case in Fulgazi, named Critical or High, with reasons for both scores | FUL-001, fulgazi, priority 54 (high), reliability 53, 5 + 2 reasons | **PASS** |
| S1.3 | The control room gets a suggestion with reasons | 1 boat with 8 seats, 1 shelter with 60 places | Boat 1 to Fulgazi School, with reasons, nothing sent yet | Boat 1 to Fulgazi School: Arrives in about 6 minutes; Room for 8, needed for 5. Tasks: 0 | **PASS** |
| S1.4 | Admin sends, crew works, and the family sees every step | Approve, accept, on the way, arrived, 5 rescued | The crew sees 1 task; the family sees open, approved, on_way, arrived, done/rescued | Crew sees 1 task; family saw open, approved, on_way, arrived, done/rescued | **PASS** |
| S1.5 | The books agree at the end | The finished task | Shelter 5 inside and 0 reserved, boat free, case rescued with 5 people | Shelter 5 inside, 0 reserved; boat free; case rescued with 5 | **PASS** |

## S2. Duplicate SOS

| ID | Objective | Input | Expected | What happened | Result |
|---|---|---|---|---|---|
| S2.1 | Four people report the same house | 4 phones within 75 m, 6 people, water at the chest; one carried by a boat | 1 case, 4 reports kept, 4 separate sources | 1 case, 4 reports kept, 4 sources, reliability 77 | **PASS** |
| S2.2 | Each join has a number behind it | The same reports | 3 joins, each at 67% or more | Match 93%, 93%, 93% | **PASS** |
| S2.3 | A different emergency close by stays separate, and the reason is shown | 2 people, 1 sick, water at the knee, about 300 m away | 2 cases, with the reasons | 2 cases. 41% match: 290 m apart; 0 minutes apart; Different danger: sick or injured and trapped; People: 2 and 6 | **PASS** |
| S2.4 | The same words from two places are two emergencies | The same sentence from Fulgazi and Sonagazi | Two different cases | FUL-003 and SON-004 | **PASS** |
| S2.5 | One post copied five times is one source | The same Facebook text typed in 5 times | 1 case, 1 source, marked as copied | 1 case, 1 source, The same text was copied | **PASS** |

## S3. Conflicting reports

| ID | Objective | Input | Expected | What happened | Result |
|---|---|---|---|---|---|
| S3.1 | Two neighbours disagree about the water | First "roof", then another phone says "ankle", same house | 1 case, marked Conflicting, with the reason | 1 case, "conflicting", The reports contradict each other (-12) | **PASS** |
| S3.2 | Until somebody checks, the plan is made for the worse of the two | The same case | Water stays at the roof, the case stays Critical or High | Water level 5 then 5, priority 19 then 20 (high) | **PASS** |
| S3.3 | A phone call settles it | The operator calls, sets "knee" and presses Confirmed | Water at the knee, Verified, the check is written down | Water level 2, "verified", 1 check by operator | **PASS** |
| S3.4 | When the difference is too big, a person is asked | 3 people, then 20 people from the same spot | Not joined by the machine; the Inbox asks | Report is "review", 65% match | **PASS** |
| S3.5 | A rumour is not treated as a fact | One Facebook post: "200 people drowning in Sonagazi" | May be misleading, call first, counted as 20, no team suggested, not deleted | "misleading", Call to verify first; People, counted as 20 until somebody confirms; case open | **PASS** |

## S4. Inaccurate location

| ID | Objective | Input | Expected | What happened | Result |
|---|---|---|---|---|---|
| S4.1 | Only the union is known | No GPS, "Munshirhat" chosen from the list | A wide circle on the map, no boat, one question to ask | Circle 2236 m, 0 suggestions, "Location is vague, ask one question" | **PASS** |
| S4.2 | The operator corrects the place by hand | A tap on the map during the call | The circle shrinks and a boat is suggested | Circle 80 m, 1 suggestion, 4 min | **PASS** |
| S4.3 | GPS outside the area is not believed | A point in Paris, union Lemua chosen | The union is used instead | Union lemua, source union | **PASS** |
| S4.4 | No place at all | "I do not know where I am, please help" | Not lost: a case without a place that asks for a call, and no boat | Case FNI-003: "Location unknown, call first" | **PASS** |
| S4.5 | Two vague reports are never joined by the machine | A second report that names only Lemua | A separate case | FEN-002 and FEN-004 | **PASS** |

## S5. Several emergencies at once

| ID | Objective | Input | Expected | What happened | Result |
|---|---|---|---|---|---|
| S5.1 | Six different emergencies arrive in the same second | House collapsing, 6 people, 3 children; Drowning, 4 people; Sick person, 3 people; Trapped, 8 people, water at the waist; Trapped, 2 people, water at the knee; No food, 5 people, water at the ankle | 6 cases; collapsing house and drowning first, hunger and knee-deep water last | House collapsing, 6 people, 3 children: 72 (critical); Drowning, 4 people: 52 (high); Trapped, 8 people, water at the waist: 48 (high); Sick person, 3 people: 36 (high); Trapped, 2 people, water at the knee: 10 (low); No food, 5 people, water at the ankle: 9 (low) | **PASS** |
| S5.2 | Six boats are free | 6 boats, one with first aid | One boat for each case that a boat can reach, and first aid goes to the sick person | 5 suggestions, 5 different boats; the sick person gets Boat 6 (Arrives in about 11 minutes; Room for 10, needed for 3; Carries medical supplies); No team can reach it: not enough water for a boat | **PASS** |

## S6. Not enough teams

| ID | Objective | Input | Expected | What happened | Result |
|---|---|---|---|---|---|
| S6.1 | Six cases, two boats | The six cases above, Boat A and Boat B with 8 seats each | 2 suggestions for danger to life, 4 cases wait and each one says why | Goes: House collapsing, 6 people, 3 children and Drowning, 4 people. Waits: Sick person, 3 people (The free teams are needed more elsewhere. You can still choose one yourself); Trapped, 8 people, water at the waist (The free teams are needed more elsewhere. You can still choose one yourself); Trapped, 2 people, water at the knee (The free teams are needed more elsewhere. You can still choose one yourself); No food, 5 people, water at the ankle (No team can reach it: not enough water for a boat) | **PASS** |
| S6.2 | Both boats are away | The two suggestions approved | No third team is invented; the rest stay on the list | 0 suggestions, 4 waiting: Every suitable team is busy; No team can reach it: not enough water for a boat | **PASS** |
| S6.3 | One boat comes back | Boat A finishes | It is suggested at once for the next best case | Next: Trapped, 8 people, water at the waist, arrives in about 12 minutes | **PASS** |
| S6.4 | One boat is too small | 14 people, boats with 6 and 10 seats | Both boats go, and together they take all 14 | Small takes 6, Large takes 8 | **PASS** |
| S6.5 | The nearest boat is not always sent, and the reason is written | A sick person; the nearer boat has no first aid | The boat with first aid, and why | Has first aid: Arrives in about 11 minutes; Room for 8, needed for 3; Carries medical supplies; Near, no first aid is closer (3 min), but it has no medical supplies | **PASS** |

## S7. Conditions change

| ID | Objective | Input | Expected | What happened | Result |
|---|---|---|---|---|---|
| S7.1 | The water rises | The same phone: knee, later roof | Priority goes up, trust does not fall, the change is explained | Priority 24 then 32, reliability 53 then 53, "Water knee to roof" | **PASS** |
| S7.2 | The way is blocked while the boat is moving | The crew presses "Blocked" halfway | A new way around, or the boat is released and the case is open again | Task on_way (new_route), 22 min before, 31 min now, 1 closed way on every map | **PASS** |
| S7.3 | A much worse case appears while the only boat is under way | 2 people at the knee; then 7 people drowning nearby | The system offers to move the boat and does not move it by itself | Going to FUL-002 would help about 17.1 times more; the task is still "approved" for the first case | **PASS** |
| S7.4 | The operator agrees | Press "Move" | The boat goes to the worse case, the first case is open again | First case open, worse case assigned | **PASS** |

## S8. Network failure

| ID | Objective | Input | Expected | What happened | Result |
|---|---|---|---|---|---|
| S8.1 | No network, then a good one | 40 phones, 79 SOS written with no network | All arrive, each once, and no phone says "received" too early | 79 of 79 arrived, 79 rows, 0 answers lost after saving, 0 false "received"; on average 1 tries, at most 1 | **PASS** |
| S8.2 | A bad network: 30% of requests and 30% of answers are lost | 40 phones, 79 SOS written with no network | All arrive, each once, and no phone says "received" too early | 79 of 79 arrived, 79 rows, 15 answers lost after saving, 0 false "received"; on average 1.9 tries, at most 7 | **PASS** |
| S8.3 | A bad network: 60% of requests and 60% of answers are lost | 40 phones, 79 SOS written with no network | All arrive, each once, and no phone says "received" too early | 79 of 79 arrived, 79 rows, 72 answers lost after saving, 0 false "received"; on average 6.1 tries, at most 20 | **PASS** |

## S9. Who may do what

| ID | Objective | Input | Expected | What happened | Result |
|---|---|---|---|---|---|
| S9.1 | Nobody without a valid sign-in can decide | Approve with no token, then with a made-up one | HTTP 401 twice, no task | HTTP 401 and 401, 0 tasks | **PASS** |
| S9.2 | Crew and volunteers cannot do the work of the control room | Approve by a crew and a volunteer; "False" by a crew | Refused three times | HTTP 409, 409, 409: "Your role does not allow this" | **PASS** |
| S9.3 | A crew cannot touch the task of another crew | Boat 2 tries to finish the task of Boat 1 | Refused, the task does not change | HTTP 409: "This task belongs to another team", task approved | **PASS** |
| S9.4 | Only an admin makes accounts, resets the Drill or trusts an organisation | The same requests by an operator, a crew and a volunteer | HTTP 403 or refused | Accounts 403, 403, 403; Drill 403; organisation 409 | **PASS** |
| S9.5 | The database itself hides private data | The same question to the database by an operator, the crew and a volunteer | Operator 2 cases, crew only its own, volunteer none | Cases and reports: operator 2/2, crew 1/1, volunteer 0/0 | **PASS** |
| S9.6 | The public sees no private data, and no browser can write | Read reports without sign-in; write a table as admin; ask for the SOS status | Refused, refused, and a status without name or phone | "permission denied for table reports"; "permission denied for table incidents"; status holds a name or phone: false | **PASS** |

## S10. Data integrity

| ID | Objective | Input | Expected | What happened | Result |
|---|---|---|---|---|---|
| S10.1 | The same SOS sent ten times | 6 times in a row, 4 times at once | 1 report, 1 case, 1 link | 1 report, 1 case, 1 link | **PASS** |
| S10.2 | Two operators press "Send" at the same moment | The same boat and case, twice | One task, 4 places reserved, the second is told why | HTTP 200 and 409, 1 task, 4 reserved. "That team is no longer free" | **PASS** |
| S10.3 | Steps in the wrong order or twice | "On the way" after "Arrived"; "Done" twice; cancel after the end | The task never goes back, and 4 people are counted once | After "on the way": arrived; at the end done; cancel HTTP 409, refuse HTTP 409; rescued 4, shelter 4 | **PASS** |
| S10.4 | Everybody sees the same end | The finished task on the three screens | Control room, crew and family agree | Control room: rescued, 4; crew: done, 4; family: rescued, done | **PASS** |
| S10.5 | Every decision is written down and cannot be removed | Try to delete the log with the highest rights | Refused, the entries are still there | "audit log cannot be changed", 19 entries | **PASS** |

## Not run

| ID | Objective | Why | Result |
|---|---|---|---|
| B1 | A real SMS from a real SIM card | No SIM phone is connected to the control room | **BLOCKED** |
| B2 | QR between two real phones with no network | No second phone was at hand | **BLOCKED** |
| B3 | A real crew account on the live site | No responder account exists yet; the same steps pass above | **BLOCKED** |
