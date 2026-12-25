# Map of the 64 districts

Where: `/map`, tab "All Bangladesh", for everybody, and the tab "All Bangladesh" of the control room for people who have signed in.

## Data

| What | Source | Licence | Date |
|---|---|---|---|
| Borders of 64 districts and 8 divisions, area, number of upazilas | COD-AB Bangladesh, Bangladesh Bureau of Statistics through OCHA, https://data.humdata.org/dataset/cod-ab-bgd | CC BY 3.0 IGO | reviewed June 2025 |
| Large rivers on the picture beside the login form (`scripts/gis/scene.py`). A still picture, not used for rescue | Natural Earth 1:10m, https://www.naturalearthdata.com/ | Public domain |  |
| Flood risk of a district, 0 to 10 (river and flash floods), and its climate zone | INFORM Bangladesh sub-national risk index 2022, Government of Bangladesh with the UN, https://data.humdata.org/dataset/inform-subnational-model-of-bangladesh | CC BY | September 2022 |
| Past floods of 19 districts, each fact with its link | ACAPS, UN Bangladesh, UN Women | linked | 2022 to 2024 |
| Flood alerts now | GDACS, United Nations and European Commission, https://www.gdacs.org | public feed | asked every half hour |
| Open SOS, shelters, teams, supplies | the ResQNet database | | now |

The Bangla names are ours and were compared with OpenStreetMap.

## How the borders were checked

`scripts/gis/build_districts.py` makes `src/data/districts.json` (103 KB, 36 KB when sent) and stops when something does not fit.

| Check | Result |
|---|---|
| Districts, divisions | 64 and 8, no number or name twice |
| District belongs to its division | 64 of 64. The number of a district begins with that of its division, and the districts of each division together are the official division (0.0000% difference) |
| Second source | A point in every district was looked up in OpenStreetMap: same division 64 of 64, same district 64 of 64 (some spelled in another way) |
| Broken shapes | 0 before and 0 after the borders were made simpler |
| Coordinates | WGS 84, latitude 20.6 to 26.6, longitude 88.0 to 92.7 |
| Neighbours | 150 pairs, the same 150 as in the official file |
| Gaps and overlaps | none: neighbours share one line. Tested on a grid of points in `tests/districts.test.ts` |
| Upazilas | 495 |

**Limits.** The file is made lighter: half of all border points of a district moved less than about 100 m. Small creeks of the Sundarbans and islands under 0.8 sq km are left out, and there the line can be some kilometres from the official one. Saint Martin's Island is kept. Do not use this map for land disputes.

## Layers

| Layer | What it means | What it is not |
|---|---|---|
| Flood risk | INFORM index in five equal steps of blue. The names of the steps are ours | Not the situation now |
| Past floods | Facts with a source for 19 districts | A district without a fact is not a safe district |
| Flood alerts now | GDACS. When it cannot be reached the map says "not known" and never "no alert" | Small floods can be missing. FFWC does not let other programs read its data, so the map only links to it |
| Open SOS | Filled red: confirmed by a person. Hollow: nobody has confirmed it yet | The public sees one number for each union, never a home |
| Affected areas | Unions with at least one confirmed open SOS | |
| Where help is | Shelters and hospitals; teams, vehicles and supplies only in the control room | |

An SOS is taken from every district and counted there. Rescue teams, shelters, roads, unions and hospitals are known only in Feni. For the other 63 districts the panel, the SOS page and the status page say that ResQNet has no team there and that 999 comes first. A team is not offered when it is more than 75 km away in a straight line. If an operator adds a team in another district, it is offered for cases near it, and the time of a car is marked as an estimate.

## Tests

`npm test` (15 tests of the map) and a browser run on a simulated phone and a desktop: a tap on each of the 64 districts, search of all 64 in both languages, filter, layers, one and two finger moves, 320 px, turned phone, slow line, no answer from GDACS or from our own server.
