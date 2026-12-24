# Measured results

Run on 24 December 2026. The numbers are also on [/results](https://resqnet-bd.vercel.app/results), read from the same file.

## What is synthetic and what is real

| | Synthetic (made up) | Real |
|---|---|---|
| Reports, people, false alarms | All of them | None. No labelled reports from a flood in Bangladesh are open to us |
| Places, rivers, roads, unions of Feni | | OpenStreetMap and BBS / OCHA |
| Speeds, how often people answer the phone | Our assumptions | |
| Engine, database rules, server code | | The same code as the live site |
| 1,000 reports at once, the clicks in a browser | The reports are made up | Sent to the real live server |

**Two limits the reader should know.** We wrote both the flood maker and the rules, so they may share our mistakes. And the settings were chosen on 4 floods and tested on 20 others; after the bug fixes on 24 December the 20 were run again **without changing a setting**. The results moved by about 1 minute or 0.5 points.

## 1. Does the rescue go better?

20 floods. Same people, boats, callers and roads. Only the decision is different. Busy night: 90 reports in 3 hours, 21 teams.

| | First come, first served | Same, duplicates joined | Our priority, nearest team | **ResQNet** |
|---|---|---|---|---|
| Average wait, severe cases (min) | 313 | 252 | 232 | **176** |
| 90% of severe cases done in (min) | 507 | 427 | 484 | **359** |
| People rescued in the first 3 hours | 68 | 87 | 90 | **116** |
| Wasted trips | 29 | 23 | 46 | **19** |
| People rescued per trip | 3.0 | 3.1 | 2.6 | **3.7** |
| Time that teams were in use | 96% | 86% | 89% | 75% |

```mermaid
xychart-beta
  title "Average wait in severe cases, busy night, minutes"
  x-axis ["First come", "Duplicates joined", "Nearest team", "ResQNet"]
  y-axis "minutes" 0 --> 350
  bar [313, 252, 232, 176]
```

ResQNet was better in 20 of 20 floods. The third column shows where the gain comes from: good priorities alone give 82 minutes, planning for all teams together gives another 56. Teams were *less* busy, because fewer trips were wasted.

**Far too many calls:** 260 reports, 13 teams.

| | First come | Joined | Nearest team | **ResQNet** |
|---|---|---|---|---|
| Average wait, severe cases (min) | 446 | 421 | 412 | **335** |
| 90% of severe cases done in (min) | **545** | 536 | 569 | 555 |
| People rescued in the first 3 hours | 64 | 88 | 92 | **159** |
| People rescued per trip | 3.4 | 3.1 | 2.8 | **5.0** |

**The weak point stays:** here the last severe cases are not faster than with the old rule (555 against 545 minutes).

## 2. Duplicates

10 floods, 4,000 reports of 1,845 real events. A pair is right when both reports are about the same event.

| | Precision | Recall | F1 |
|---|---|---|---|
| Simple rule: closer than 150 m | 56.8% | 66.2% | 61.1% |
| **ResQNet** | **93.3%** | 61.4% | **74.1%** |

Recall is 96.1% when both places are known well. The rest is lost when a report names only a union; those are never joined by the machine. This is a choice: joining two families by mistake can leave one of them without a boat, while two cases for one family costs a phone call. The Inbox asked 524 questions, and 188 of those pairs were really the same.

## 3. Reliability and priority

| Question | Result |
|---|---|
| Does a real event score higher than a false alarm? | In 87.1% of pairs (50% would be guessing) |
| Were false alarms held back for a call first? | 108 of 108. So were 21.1% of the real ones |
| "Call first" as a finder of false alarms | Precision 17.6%, recall 100%, F1 30% |
| "May be misleading" label | On 98.1% of false alarms, on 5.5% of real events |
| Severe events named Critical or High | Precision 85.0%, recall 95.6%, F1 90.0% |
| Less severe events also named High | 41.9%, which is too many |

The low precision of "call first" is on purpose. One call takes about 3 minutes; a boat sent for nothing takes an hour.

## 4. Reading free text

New messages, answers written down first. Round 2 used messages the rules had never seen, and nothing was changed afterwards.

| 20 messages | Danger | Water | People | Emergencies missed |
|---|---|---|---|---|
| Gemini with our rules | 19 | 17 | 17 | 0 |
| Our rules alone | **10** | 20 | 20 | **5** |

20 messages is a small test, and after the quality test of 24 December the word rules were changed with these messages in view, so this table can not be used for them any more. Afterwards we wrote 20 **new** messages and measured once, without changing anything:

| 20 unseen messages | Danger | Emergencies missed | Of those, a person is asked to read it |
|---|---|---|---|
| Our rules alone | **5** | **11** | 11 |
| Live site, Gemini answered for half of them | 15 | 3 | 3 |

**What this means.** Without Gemini our word rules are weak, and more words do not cure that. So since 24 December a message that nobody understood is not put at the bottom as "other". It counts like people who are trapped, and the control room reads "The machine did not understand the message. Please read it yourself." The SOS button does not depend on any of this, because the danger is tapped.

Gemini is a free service and is not always there: on that day it needed up to 6 seconds for ten messages and sometimes did not answer. We wait at most 14 seconds and ask at most 8 times a minute.

## 5. Speed and arriving

| | Result | Where |
|---|---|---|
| 1,000 reports at once | Saved in 2 s, all on the map after 11 s, 0 lost | Live server |
| Reading and scoring 1,000 reports | 0.9 s | One computer |
| A plan for 583 open cases | 0.07 s | One computer |
| SOS from phones with no network, then a good one | 79 of 79 arrived | Made-up network |
| The same, 30% of requests and 30% of answers lost | 79 of 79, none twice, 1.9 tries on average | Made-up network |
| The same, 60% and 60% lost | 79 of 79, none twice, 6.1 tries on average, at most 20 | Made-up network |
| "Received" shown before it was true | 0 times | Made-up network |

## 6. What we could not measure

| Not measured | Why | How it could be |
|---|---|---|
| Lives or minutes saved in a real flood | Never used in one | A pilot in one upazila with a rescue partner |
| Precision and recall on real reports | No open labelled data from Bangladesh | Label the reports of a pilot, with permission |
| Sync between two real phones, real SMS | No second phone and no SIM phone connected | One afternoon with two phones and a SIM |
| Battery use, sunlight, wet hands | Needs phones outside | The same afternoon |
| How well crews understand the screens | No crew has tried it | Watch five volunteers use the Drill |

## Run it again

```bash
npm run evaluate -- final   # sections 1 to 3, about one minute
npm run scenarios           # the network numbers in section 5, and the ten scenarios
npm run livecheck -- https://your-site 1000   # the live server, Drill data only
```
