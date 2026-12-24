# The algorithms, with every formula

Everything here runs in [`src/core`](../src/core), without a server, a database or an AI. All numbers live in [`src/core/config.ts`](../src/core/config.ts). The same input always gives the same result, so any decision can be worked out again by hand.

**What is AI and what is not.** Gemini turns free text into fields (people, water, danger, place words). It does not join, score, rank or plan. When it is off, our own word rules read the text. Everything below is arithmetic and search, not machine learning. The weights are our own choice, tuned on 4 made-up floods and tested on 20 others.

## 1. Duplicate detection

For a new report `r` and every open case `c` within 2.5 km (plus the uncertainty of the report) and 8 hours:

| Part | Weight | Value from 0 to 1 |
|---|---|---|
| Distance | 0.40 | 1 up to 120 m, then falling to 0 at 500 m plus the smaller of the two uncertainty circles (haversine distance) |
| Time | 0.15 | `1 - hours / 8` |
| Danger | 0.15 | same 1, different 0.35, unknown 0.5 |
| Words | 0.15 | likeness of the two texts × 1.8, at most 1; no text 0.5 |
| People | 0.15 | `smaller / larger`; unknown 0.5 |

```text
match = 0.40·distance + 0.15·time + 0.15·danger + 0.15·words + 0.15·people

same registered household ID          -> 1.00
same phone number within 2.5 km       -> 0.95   (not for a volunteer or an operator, who report for others)
exactly the same social media post    -> 0.90   (counts as one source)
distance part is 0                    -> 0      (too far apart, whatever the words say)
people differ by more than double     -> - 0.15
one of the two places is only a union -> at most 0.66, so never joined by itself
two different registered homes        -> at most 0.59, so always separate

match >= 0.67  join
match >= 0.60  make a new case and ask a person "is it the same?"
otherwise      a new case
```

Three rules keep this safe:

- An unsure pair becomes its own case at once, so nobody waits for the question to be answered.
- The original reports are never deleted. Any join can be undone.
- The desk shows "Other cases nearby" with the match and the reasons, also when two cases were kept apart.

**Example from the tests.** A family of 6 trapped, and 2 people with a sick person 290 m away: 41%. Reasons: 290 m apart, different danger, 2 people against 6. Kept separate.

## 2. Reliability, 5 to 99

A sum of points. It says how well a report is supported. It is not the chance that it is true, and it is not proof.

| Sign | Points | Sign | Points |
|---|---|---|---|
| Start | 45 | Only seen on social media | -8 |
| Registered household ID | +22 | ID is not registered | -8 |
| A second separate source | +16 | No details at all | -10 |
| A third separate source | +8 | Reports contradict each other | -12 |
| Volunteer, operator or checked organisation | +14 | River far below danger, but "water at the chest" | -12 |
| River above danger level nearby | +10 | GPS and named place do not agree | -15 |
| Phone GPS | +8 | Checked and the facts do not agree | -15 |
| A photo | +6 | The same text was copied | -18 |
| Confirmed by a call | +40 | Phone does not belong to the ID | -25 |

**One person is one source.** Reports from the same phone, household or device count once. A post shared 30 times counts once. If the same person writes again, the newest report replaces the older one, so rising water never looks like a contradiction.

**What the case is called**

```text
false        an operator marked it as false
verified     an operator confirmed it. Nothing else can make a case "verified"
conflicting  reports contradict each other (people differ more than 2.5 times, or water by 3 steps or more), or a check failed
misleading   reliability below 45, not checked yet, AND a concrete sign: copied text, places that do not agree,
             a phone that does not belong to the ID, a river that does not fit, or more than 20 people claimed
unverified   everything else
```

Below 45 and not checked: **call first**, no team is suggested. A low score never deletes or hides a case. When two people disagree a lot about the water, the case is planned for the worse one until somebody checks.

## 3. Priority, 0 to 100

```text
raw = chance × people × severity × waiting / (minutes + 20)

chance   = reliability / 100, between 0.15 and 0.99
people   = people left + 0.6·children + 0.5·elderly + 1.2·sick
           an unchecked claim counts for at most 20 people
severity = drowning 10, house collapsing 9, sick or injured 8.5, trapped 6.5, other 3, no food or water 2.5
         + water: dry -1, ankle 0, knee 0.5, waist 1.5, chest 3, roof 3.5       (at least 1 in total)
waiting  = 1 + 0.18 per hour, at most 2.1
minutes  = travel time of the nearest team on duty (60 when no team can come)

number shown = 100 × (1 - e^(-raw / 1.6))
Critical from 60, High from 40, Medium from 20, otherwise Low.
Drowning, collapsing house, sick or injured, or water at the chest is never called less than High.
```

**When nobody understood the message.** If only our word rules read a text, found no danger in it, and no other report of the case names one, the case is not treated as "other". It counts like people who are trapped (6.5), is at least Medium, and asks a person to read the message. As soon as a person has read it, their word counts.

**Example, by hand.** 9 people, 4 children, 1 elderly, drowning, water at the roof, reliability 77, nearest boat 25 minutes, just reported: people = 9 + 2.4 + 0.5 = 11.9; severity = 10 + 3.5 = 13.5; raw = 0.77 × 11.9 × 13.5 / 45 = 2.75; shown = **82, Critical**.

It is counted again on every change: a new report, a check, a closed way, a river reading, a team that moves, and every 5 minutes while people wait. The screen shows the old number, the new one and the cause.

Tested with 2,000 random cases: more danger, deeper water, more people, more trust or a longer wait never lowers it.

## 4. Resource allocation

A case is left out of the plan, with the reason on the screen, when its place is unknown, when it needs a call first, or when the place is vaguer than 800 m.

```text
value(team, case) = raw priority for the people this team can carry, with its own travel time
                    × 0.7   when somebody is sick and the team has no first aid
                    × up to 0.92 when the vehicle is much too large for the people
value = 0 when the team cannot get there

repeat while free teams and waiting people are left (each team gets one case):
    find the pairing with the highest total value (Hungarian method)
    a case with more people than seats stays on the list for the next round
for each pair: nearest open shelter with enough free places (one with medical care for the sick)
```

**Can the team get there?** Boats need water at the knee or deeper. Trucks go up to the waist, ambulances and people on foot up to the knee. Trucks and ambulances need a road within 900 m. Closed ways are avoided, or the trip is refused.

**What we may claim.** For one round, the pairing is the best possible under our value formula: checked against every possible pairing, 1,500 times. When a large case needs a second team, another round follows, and over several rounds it is a sensible rule but **not proven to be the best**. "Best" also means best for our formula, not for the real world.

**Why this team?** The screen says how long it takes, how many fit, what it carries, and when a closer team stays behind, why: no first aid, too small, or needed more elsewhere.

**When things change.** A team already on its way is only *offered* for another case when it would help at least 1.6 times more. An operator decides. A crew that says no is not asked about the same case for an hour.

## 5. Routes and places

- **Roads:** a road network of Feni from OpenStreetMap (997 junctions, 1,225 pieces), fastest way by Dijkstra's method. Speeds depend on road class. Closed ways are cut out first.
- **Boats:** a straight line × 1.35 at 9 km/h, bent around closed places. We do not know what is under the water, so the crew has the last word.
- **Places:** GPS inside the area, else a tap on the map, else the registered home, else the union with a circle as wide as the union. GPS is taken anywhere in Bangladesh. Outside Feni the case belongs to its district (official borders), names in the text are not matched with our Feni list, and with only a district name we ask for the place first.
- **Map groups:** nearby pins are drawn as one with a number when zoomed out, coloured by the worst case inside. This is only drawing; it never joins cases.

## 6. Silence and areas

```text
silence of a union = (0.15·delivered but no answer + 0.7·not delivered + 0.35·unknown) / households asked
fewer than 3 households -> "too few to say"
>= 0.45 check by phone      >= 0.60, or >= 0.45 with a high river -> urgent check
```

Silence can only ask for a check. It never sends a boat, because a flat battery is silent too.

The area score adds points with a reason for each: people in severe danger (4 each, at most 40), people waiting (1 each, at most 15), children, elderly and sick (2 each, at most 15), a high river (10), a silent area (8 or 15), a wait of over an hour (5) and unchecked claims (5). High from 50, Medium from 20.

## 7. Never losing an SOS

```text
phone:  make the ID -> save on the phone -> show "waiting" -> send -> wait for the answer
        only when the answer holds this ID -> show "received"
        no answer -> keep it, try again later with the same ID
server: check -> save report and queue place -> answer with the IDs -> read, join, score afterwards
        the ID is the key of the table, so sending ten times saves one report
```

Tested with 40 phones that lose up to 60% of their requests and 60% of the answers: [TEST_SCENARIOS.md](TEST_SCENARIOS.md), S8.

## Known weak points

- The weights are our own judgement. Rescue teams and real reports should change them.
- Many new phones that agree on the same lie can raise the reliability to about 77. A person still sends every team.
- When far too many people call, people far away or with a vague address can wait longest.
- Two different families in one spot who send very similar reports can be joined. One press separates them.
