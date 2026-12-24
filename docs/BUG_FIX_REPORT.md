# Four fixes, 24 December 2026

| # | Fix | Status |
|---|---|---|
| 1 | Flood map of Bangladesh | COMPLETE |
| 2 | "Kormi" and "Staff" are now স্বেচ্ছাসেবী and Volunteer | COMPLETE |
| 3 | Counters for people and for supplies | COMPLETE |
| 4 | Place on the map with its address | COMPLETE. Road and house numbers appear only where OpenStreetMap has them |

## 1. Flood map

(Replaced on the same evening by the map of all 64 districts, see [GIS_MAP.md](GIS_MAP.md).) `/map`, tab "All Bangladesh", and the Overview of the control room. 17 district towns, among them Feni, Chattogram, Sylhet and Dhaka. Each mark has the kind of flood, the rivers, one known flood with its year, and a link to the source. The map says that this is general risk from past floods and not a warning about now, and links to the Flood Forecasting and Warning Centre. Open SOS are named for Feni only, because ResQNet works there. The circles show a neighbourhood of the town and not a measured flood area.

## 2. The word

Changed in menus, headings, buttons, sign-in, profile and descriptions, in both languages. A test reads every page file and fails when the old word returns. Database fields, addresses and role names are unchanged. `rescue team` stays for the crew of a boat.

## 3. Counters

The cause: with 2 children and 2 elderly in a total of 4, minus on the total did nothing and gave no reason, so it looked broken. Now the page says why and which number to change first. Plus and minus look the same, are 44 px, and stop at the lowest and highest value.

Changed on 25 December: a reason was not enough, people still read the grey minus as broken. Minus on the total now always works. When the children, elderly or sick no longer fit the new total, they go down with it and the page says which ones. A total that is being typed is used only when the typing is done, so the 1 of 12 changes nothing. The total is at least the children, elderly and sick added up: 2 + 2 + 1 = 5. Healthy adults are added with plus on the total. Everybody is counted once.

Supplies in the control room: a new count is saved with one press. "Give to a team" stops at the amount in the store, and the server checks it again.

## 4. Place and address

GPS, or a mark on the map that can be tapped, dragged and confirmed. A tap from far away first brings the map closer, because a finger covers kilometres there. Under the map: road, road number, house, village, ward, union, upazila, district, division, postcode, latitude and longitude. What the map does not have is shown as "Not on the map". The address line can be corrected by hand. The point and the address reach the control room, the rescue team and "My SOS". Open cases that other crews can see do not show the address.

Union, upazila and district come from our own official map. For one test point in Fulgazi, OpenStreetMap named the wrong upazila.

If location is refused, slow or switched off, or the address service is away, the reason is shown and the SOS can still be sent.

## Services, database, keys

- Nominatim (OpenStreetMap), free and without a key, called through our own server: one question a second for the whole app, answers kept 30 days.
- Street tiles of OpenStreetMap, as before.
- No change to the database, and no new key or setting.

## Tests

- `npm test`: 329 of 329. 13 are new, in `tests/place.test.ts`.
- In a simulated phone, 360 px wide: 30 of 30 checks for the map, the word, the counters and the place.
- Control room and rescue team on a private copy with made-up people: 16 of 16 checks.
- Accessibility of all pages, phone and desktop: 30 of 30.

## Limits

- Many villages have no road names or house numbers in OpenStreetMap.
- The free address service has no promise about being available.
- With no internet the road name does not come. The union, upazila and district do.
- Not tested on real iPhones.
