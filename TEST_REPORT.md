# Phone test report

Tested on 24 December 2026, before the feature freeze. All SOS reports in these tests were sent in **Drill mode**, never to the real list. No real account was used or made: sign-in was tested against a stand-in account server.

## How it was tested

| Kind of test | What it was |
|---|---|
| Browser simulation | Real Microsoft Edge (Chromium) on Windows 10, set to an Android user agent, touch, and phone screens. Slow, broken and missing network, GPS answers and permissions were simulated |
| Automated tests | 143 tests of the engine, SMS reading and database rules (`npm test`), all passing |
| Direct requests | Calls to the server and the database to compare what the phone sent with what was stored |
| Code inspection | Where marked below |
| **Real Android phone** | **NOT TESTED.** No phone was connected. Nothing in this report is a real-device result |

## Result

| | Cases |
|---|---|
| Cases run on the final code | 231 |
| PASS | 230 |
| WARNING | 1 |
| FAIL left | 0 |
| Also repeated on the live site | 203, with the same warning |

| Area | Cases | Repeated on the live site |
|---|---|---|
| SOS and backend | 41 | 41 |
| Location and permissions | 27 | 27 |
| Mobile screens, Bangla, 320 to 430 px | 30 | 30 |
| Mobile screens, English, 320 to 430 px | 30 | 30 |
| Mobile screens, landscape | 9 | 9 |
| Sign-in and saved data | 38 | 14 |
| PWA, speed and offline | 20 | 16 |
| Every screen, regression | 36 | 36 |

## Bugs found and fixed

| # | Severity | Screen | What went wrong | Cause | Fix | Retest |
|---|---|---|---|---|---|---|
| 1 | Critical | SOS | Quick presses made up to 12 SOS from one person | The button was free again before the next page opened | One press is one SOS; the lock stays until the status page is open | S30 PASS |
| 2 | Critical | SOS | If the phone blocks or fills its storage, the SOS vanished with no message | Saving failed before sending, and nobody was told | It is sent from memory, and the page says not to close it until it is sent | S32, L25, L26 PASS |
| 3 | Critical | SOS | If the location question was left unanswered, "Sending" stayed for ever | The browser's time limit starts only after an answer | Our own time limit, then the union or ID is used | S31 PASS |
| 4 | High | SOS | First visit, then the network lost: after the SOS the browser's error page opened | The status page was not on the phone yet | The status and QR pages are fetched as soon as the SOS page opens | L24, L20 PASS |
| 5 | High | Are you safe? | "We need help" refused by the server showed only an error, and no SOS was made | The refusal ended the action | It goes on as an ordinary SOS with its own status page | L27 PASS |
| 6 | High | SOS | A rough GPS point (4 km) replaced the union the person had chosen | Any GPS point was trusted | A chosen union or registered home wins over a point rougher than 1 km; above 5 km it is not used | L10, L11 PASS |
| 7 | Medium | My SOS | The server's reason for a refusal was never shown | It was saved but not displayed | The reason is shown | S27 PASS |
| 8 | Medium | SOS, Map, Home | Refused, switched off, too slow: all said "GPS did not work" | One message for all | A separate reason with what to do | L02, L03, L04, L15 PASS |
| 9 | Medium | SOS, Register | A rough place looked exact | Accuracy was not judged | Marked as rough, with the union list beside it | L09 PASS |
| 10 | Medium | Family | A long name made the page 404 px wide on phones up to 390 px | The grid column grew with the name | The column is held to the screen | 320 to 390, case 1 PASS |
| 11 | Medium | SOS, Map | Sideways: the SOS bar hid most of the form, and the "where am I" button sat under the menu | Bars made for a tall screen | On a very low screen the bar scrolls with the page and the map buttons stand in a row | 740x360, cases 1 and 4 PASS |
| 12 | Medium | Sign-in | A lost connection was reported as "try later" or "this account has no role" | Network errors were read as answers | It says the connection was lost | A7, A12 PASS |
| 13 | Medium | Sign-out | Signing out could fail with no internet (found in the code) | It waited for the server | It always clears this phone | A15, A16 PASS |
| 14 | Medium | Register, Family | With no storage, a finished registration said "no internet" and the ID was lost; a family member was dropped silently (found in the code) | A failed save was treated as a failed request | The ID is shown; Family says it is not saved | R31, R32 PASS |
| 15 | Medium | My SOS | One hanging status request could stop all later ones (found in the code) | No time limit | 15 second limit | R33 PASS |
| 16 | Medium | SOS | On a slow first visit the SOS button looked ready but did nothing | The page is visible before its code has arrived | The button stays grey until it works. The 999 link always works | Code inspection |
| 17 | Low | QR | A broken picture file caused a script error | The error was not caught | Clear message | L19 PASS |
| 18 | Low | Family | A family QR link was ignored when Family was already open | It was read only once | It is read every time | R15 PASS |
| 19 | Low | Team, About | Three small touch targets | Height under 40 px | At least 44 px | 320 to 430, case 3 PASS |
| 20 | Low | Wrong address | An English "404" page with no way back | No page of our own | A Bangla page with SOS and Home, and a crash page with 999 | R30, W07 PASS. The crash page itself: NOT TESTED |

## Speed

| Measure | Result (simulated, 400 kbit/s, 400 ms delay, slow processor) |
|---|---|
| First visit: SOS page visible | 3 to 5.5 seconds |
| First visit: SOS button usable | 9 to 12 seconds. **WARNING**: slow, about 400 kB has to arrive first |
| Later visits | 1 to 2 seconds, from the phone's own copy |
| Page jumping while it loads | 0.09 or less |
| Background requests in 30 quiet seconds | 0 |
| Memory over 50 page changes | 7.2 to 7.7 MB, no growth in listeners |

## Not tested

- A real Android phone: touch, on-screen keyboard, real GPS, installing to the home screen, battery.
- Scanning a QR with a camera between two phones. The same code was read from a picture file.
- A notification arriving on a phone. Only the refusal of permission was tested.
- A real SMS. The control room number is not active yet, and the app says so.
- Signing in with a real account in this round.
- iPhone and browsers other than Chromium.

## Known limits

- With no internet, no SMS and no boat nearby, an SOS cannot leave the phone. The app says so and never shows it as sent.
- If the phone blocks its storage and the page is closed before sending, the SOS is lost. The page warns about it.
- The app has no photo upload, so there was none to test.

## Every case

### SOS and backend

| Case | What was checked | Computer | Live site |
|---|---|---|---|
| A01 | Broken JSON gives 400 | PASS | PASS |
| A02 | Empty list gives 400 | PASS | PASS |
| A03 | Too large gives 400 | PASS | PASS |
| A04 | Bad values are cleaned, not trusted | PASS | PASS |
| A05 | The same report twice is one row | PASS | PASS |
| A06 | Status answer holds only my own report and no private field | PASS | PASS |
| S01 | Emergency type reaches the database | PASS | PASS |
| S02 | Water level | PASS | PASS |
| S03 | People | PASS | PASS |
| S04 | Children | PASS | PASS |
| S05 | Elderly | PASS | PASS |
| S06 | Sick or injured | PASS | PASS |
| S07 | Phone number stored | PASS | PASS |
| S08 | GPS place is shown before sending | PASS | PASS |
| S09 | Coordinates are exact | PASS | PASS |
| S10 | Extra text stored as written | PASS | PASS |
| S12 | Success only after the server confirmed | PASS | PASS |
| S13 | One row in the Drill data, never Live | PASS | PASS |
| S14 | Unique SOS number shown | PASS | PASS |
| S15 | Status is honest, no team is claimed | PASS | PASS |
| S16 | History shows the SOS with its case number | PASS | PASS |
| S17 | History shows the same numbers as the database | PASS | PASS |
| S18 | No place: asks for it, sends nothing | PASS | PASS |
| S19 | Wrong phone number: warned, but the SOS still goes | PASS | PASS |
| S20 | Union only, no GPS: stored | PASS | PASS |
| S21 | Slow server: does not claim success while waiting | PASS | PASS |
| S22 | Slow server: turns to received by itself, one report | PASS | PASS |
| S23 | Server error: says not sent, keeps it | PASS | PASS |
| S24 | Refresh right after sending keeps the SOS, no second one | PASS | PASS |
| S25 | Backend turned the report into a case | PASS | PASS |
| S26 | No script error in the whole flow | PASS | PASS |
| S27 | Refused by the server: the reason is shown | PASS | PASS |
| S28 | Retry works after the error | PASS | PASS |
| S29 | Line cut after the server saved it: no false claim, resend makes no copy | PASS | PASS |
| S30 | Many quick presses make one SOS | PASS | PASS |
| S31 | Location question left unanswered: the SOS still goes | PASS | PASS |
| S32 | Phone storage blocked (private tab, full phone): the SOS still goes | PASS | PASS |
| T01 | Status "open" is shown as the server says | PASS | PASS |
| T02 | Status "assigned" is shown as the server says | PASS | PASS |
| T03 | Status "false" is shown as the server says | PASS | PASS |
| T04 | Status "rescued" is shown as the server says | PASS | PASS |

### Location and permissions

| Case | What was checked | Computer | Live site |
|---|---|---|---|
| L01 | Permission given: place, union and accuracy | PASS | PASS |
| L02 | Permission denied: says so and how to allow it | PASS | PASS |
| L03 | Location switched off or not available: says so | PASS | PASS |
| L04 | GPS too slow: says so, offers another try | PASS | PASS |
| L05 | After a refusal: the list of unions and another try are there | PASS | PASS |
| L06 | Preview map shows the marker in the middle | PASS | PASS |
| L07 | Permission taken away later: the map still works and explains | PASS | PASS |
| L08 | No script error with permissions changing | PASS | PASS |
| L09 | Approximate location (2.6 km): the person is told it is rough | PASS | PASS |
| L10 | Very rough location (14 km): not used as if it were exact | PASS | PASS |
| L11 | A chosen union is not replaced by a rough GPS point 4 km wide | PASS | PASS |
| L12 | Outside Feni: says so, points to 999 | PASS | PASS |
| L13 | Question left open on Map and Home: pages still work | PASS | PASS |
| L14 | Home: refusal is explained | PASS | PASS |
| L15 | Map: refusal is explained as a permission | PASS | PASS |
| L16 | Camera refused: explained, photo of the code still possible | PASS | PASS |
| L17 | No crash | PASS | PASS |
| L18 | A picture without a code is refused clearly | PASS | PASS |
| L19 | A broken picture file does not crash the page | PASS | PASS |
| L20 | QR from an offline phone reaches the database through a second phone, once | PASS | PASS |
| L21 | First phone comes back online: marked received, still one row | PASS | PASS |
| L22 | Notification answer "denied": explained, page still works | PASS | PASS |
| L23 | Notification answer "default": explained, page still works | PASS | PASS |
| L24 | First visit, network lost at once: the status page still opens | PASS | PASS |
| L25 | No storage and no internet: warns not to close the page, does not say saved | PASS | PASS |
| L26 | It is sent when internet returns | PASS | PASS |
| L27 | "We need help" refused by the server becomes an ordinary SOS | PASS | PASS |

### Mobile screens, Bangla, 320 to 430 px

| Case | What was checked | Computer | Live site |
|---|---|---|---|
| 320 bn-1 | 320x568 bn: nothing wider than the screen | PASS | PASS |
| 320 bn-2 | 320x568 bn: no cut text | PASS | PASS |
| 320 bn-3 | 320x568 bn: touch targets | PASS | PASS |
| 320 bn-4 | 320x568 bn: menu and bars cover no button or field | PASS | PASS |
| 320 bn-5 | 320x568 bn: no script error | PASS | PASS |
| 360 bn-1 | 360x780 bn: nothing wider than the screen | PASS | PASS |
| 360 bn-2 | 360x780 bn: no cut text | PASS | PASS |
| 360 bn-3 | 360x780 bn: touch targets | PASS | PASS |
| 360 bn-4 | 360x780 bn: menu and bars cover no button or field | PASS | PASS |
| 360 bn-5 | 360x780 bn: no script error | PASS | PASS |
| 375 bn-1 | 375x780 bn: nothing wider than the screen | PASS | PASS |
| 375 bn-2 | 375x780 bn: no cut text | PASS | PASS |
| 375 bn-3 | 375x780 bn: touch targets | PASS | PASS |
| 375 bn-4 | 375x780 bn: menu and bars cover no button or field | PASS | PASS |
| 375 bn-5 | 375x780 bn: no script error | PASS | PASS |
| 390 bn-1 | 390x780 bn: nothing wider than the screen | PASS | PASS |
| 390 bn-2 | 390x780 bn: no cut text | PASS | PASS |
| 390 bn-3 | 390x780 bn: touch targets | PASS | PASS |
| 390 bn-4 | 390x780 bn: menu and bars cover no button or field | PASS | PASS |
| 390 bn-5 | 390x780 bn: no script error | PASS | PASS |
| 412 bn-1 | 412x780 bn: nothing wider than the screen | PASS | PASS |
| 412 bn-2 | 412x780 bn: no cut text | PASS | PASS |
| 412 bn-3 | 412x780 bn: touch targets | PASS | PASS |
| 412 bn-4 | 412x780 bn: menu and bars cover no button or field | PASS | PASS |
| 412 bn-5 | 412x780 bn: no script error | PASS | PASS |
| 430 bn-1 | 430x780 bn: nothing wider than the screen | PASS | PASS |
| 430 bn-2 | 430x780 bn: no cut text | PASS | PASS |
| 430 bn-3 | 430x780 bn: touch targets | PASS | PASS |
| 430 bn-4 | 430x780 bn: menu and bars cover no button or field | PASS | PASS |
| 430 bn-5 | 430x780 bn: no script error | PASS | PASS |

### Mobile screens, English, 320 to 430 px

| Case | What was checked | Computer | Live site |
|---|---|---|---|
| 320 en-1 | 320x568 en: nothing wider than the screen | PASS | PASS |
| 320 en-2 | 320x568 en: no cut text | PASS | PASS |
| 320 en-3 | 320x568 en: touch targets | PASS | PASS |
| 320 en-4 | 320x568 en: menu and bars cover no button or field | PASS | PASS |
| 320 en-5 | 320x568 en: no script error | PASS | PASS |
| 360 en-1 | 360x780 en: nothing wider than the screen | PASS | PASS |
| 360 en-2 | 360x780 en: no cut text | PASS | PASS |
| 360 en-3 | 360x780 en: touch targets | PASS | PASS |
| 360 en-4 | 360x780 en: menu and bars cover no button or field | PASS | PASS |
| 360 en-5 | 360x780 en: no script error | PASS | PASS |
| 375 en-1 | 375x780 en: nothing wider than the screen | PASS | PASS |
| 375 en-2 | 375x780 en: no cut text | PASS | PASS |
| 375 en-3 | 375x780 en: touch targets | PASS | PASS |
| 375 en-4 | 375x780 en: menu and bars cover no button or field | PASS | PASS |
| 375 en-5 | 375x780 en: no script error | PASS | PASS |
| 390 en-1 | 390x780 en: nothing wider than the screen | PASS | PASS |
| 390 en-2 | 390x780 en: no cut text | PASS | PASS |
| 390 en-3 | 390x780 en: touch targets | PASS | PASS |
| 390 en-4 | 390x780 en: menu and bars cover no button or field | PASS | PASS |
| 390 en-5 | 390x780 en: no script error | PASS | PASS |
| 412 en-1 | 412x780 en: nothing wider than the screen | PASS | PASS |
| 412 en-2 | 412x780 en: no cut text | PASS | PASS |
| 412 en-3 | 412x780 en: touch targets | PASS | PASS |
| 412 en-4 | 412x780 en: menu and bars cover no button or field | PASS | PASS |
| 412 en-5 | 412x780 en: no script error | PASS | PASS |
| 430 en-1 | 430x780 en: nothing wider than the screen | PASS | PASS |
| 430 en-2 | 430x780 en: no cut text | PASS | PASS |
| 430 en-3 | 430x780 en: touch targets | PASS | PASS |
| 430 en-4 | 430x780 en: menu and bars cover no button or field | PASS | PASS |
| 430 en-5 | 430x780 en: no script error | PASS | PASS |

### Mobile screens, landscape

| Case | What was checked | Computer | Live site |
|---|---|---|---|
| 740x360 bn-1 | 740x360 bn: nothing wider than the screen | PASS | PASS |
| 740x360 bn-2 | 740x360 bn: no cut text | PASS | PASS |
| 740x360 bn-3 | 740x360 bn: touch targets | PASS | PASS |
| 740x360 bn-4 | 740x360 bn: menu and bars cover no button or field | PASS | PASS |
| 740x360 bn-5 | 740x360 bn: no script error | PASS | PASS |
| 844x390 en-1 | 844x390 en: nothing wider than the screen | PASS | PASS |
| 844x390 en-2 | 844x390 en: no cut text | PASS | PASS |
| 844x390 en-3 | 844x390 en: touch targets | PASS | PASS |
| 844x390 en-5 | 844x390 en: no script error | PASS | PASS |

### Sign-in and saved data

| Case | What was checked | Computer | Live site |
|---|---|---|---|
| A1 | Right login opens the team page | PASS | not run |
| A10 | A wrong e-mail form is stopped | PASS | not run |
| A11 | Account switched off by the admin: refused and signed out | PASS | not run |
| A12 | Network lost in the middle of a login: no false "no role" | PASS | not run |
| A13 | /team without a login shows only the sign-in | PASS | PASS |
| A14 | /control without a login shows only the sign-in | PASS | PASS |
| A15 | Signing out works even without a network | PASS | not run |
| A16 | After signing out the task page is closed | PASS | not run |
| A17 | Session ended by the server: asks to sign in again | PASS | not run |
| A18 | Session runs out with no network: the team keeps its task page | PASS | not run |
| A19/act | /api/act: no token and a forged token are refused | PASS | PASS |
| A19/drill | /api/drill: no token and a forged token are refused | PASS | PASS |
| A19/staff | /api/staff: no token and a forged token are refused | PASS | PASS |
| A2 | Still signed in after a refresh | PASS | not run |
| A20 | SMS address refuses a wrong key | PASS | PASS |
| A21 | A household ID without its secret key cannot answer | PASS | PASS |
| A22 | With the public key alone no table can be read (13 tables, real database) | PASS | PASS |
| A23 | load_world gives nothing to an unsigned caller | PASS | PASS |
| A24 | Our tests wrote nothing into Live in the last 2 hours | PASS | PASS |
| A25 | Family member is added | PASS | PASS |
| A26 | Family member is there after a refresh | PASS | PASS |
| A27 | and after the app was closed and opened again | PASS | PASS |
| A28 | Another phone sees none of it | PASS | PASS |
| A29 | Registration without a name is refused with a reason | PASS | not run |
| A3 | Session is still on the phone after the page was closed | PASS | not run |
| A30 | Wrong phone number is refused, nothing typed is lost | PASS | not run |
| A31 | Registration gives a household ID | PASS | not run |
| A32 | It is in the database, as Drill | PASS | not run |
| A33 | "We are safe" reaches the database | PASS | not run |
| A33a | The page thanks only after the server answered | PASS | not run |
| A4 | operator goes to the control room | PASS | not run |
| A4b | operator: page works on a phone, no error | PASS | not run |
| A5 | volunteer goes to the control room | PASS | not run |
| A5b | volunteer: page works on a phone, no error | PASS | not run |
| A6 | Wrong password: clear message | PASS | not run |
| A7 | No internet while signing in: says so | PASS | not run |
| A8 | Too many tries: asks to wait | PASS | not run |
| A9 | Empty fields: nothing is sent | PASS | not run |

### PWA, speed and offline

| Case | What was checked | Computer | Live site |
|---|---|---|---|
| W01 | Manifest: name, short name, start page, standalone, colours | PASS | PASS |
| W02 | Icons 192 and 512 load in their stated size, with a maskable one | PASS | PASS |
| W03 | Theme colour is set, page is a secure context | PASS | PASS |
| W04 | Browser finds no reason against installing | PASS | PASS |
| W05 | Service worker takes over after the first visit, 14 pages kept | PASS | PASS |
| W06 | All 14 pages open with no internet | PASS | PASS |
| W07 | Unknown address offline shows the app, not the browser error | PASS | PASS |
| W08 | No script error while offline | PASS | PASS |
| W09 | SOS offline: says it is only on this phone | PASS | PASS |
| W10 | It survives a refresh with no internet | PASS | PASS |
| W11 | Nothing reached the server while offline | PASS | PASS |
| W12 | Internet returns: sent by itself, one row in the database | PASS | PASS |
| W13 | Line going on and off six times: no copies, no error | PASS | PASS |
| W14 | Quiet page: few background requests in 30 s | PASS | not run |
| W15 | Hidden page: no background requests | PASS | not run |
| W16 | Memory stays level over 50 page changes | PASS | not run |
| W17 | No console error over 65 page changes | PASS | not run |
| W18 | First visit on slow 3G (400 kbit/s) and a slow phone: SOS page usable | WARNING | WARNING |
| W19 | Page does not jump while loading | PASS | PASS |
| W20 | Second visit on the same slow line: usable from the phone’s own copy | PASS | PASS |

### Every screen, regression

| Case | What was checked | Computer | Live site |
|---|---|---|---|
| R01/carry | Home button opens /carry | PASS | PASS |
| R01/check | Home button opens /check | PASS | PASS |
| R01/map | Home button opens /map | PASS | PASS |
| R01/my | Home button opens /my | PASS | PASS |
| R02 | Home: shelters tab | PASS | PASS |
| R03 | Language switch changes the page | PASS | PASS |
| R04 | Language is kept on other pages | PASS | PASS |
| R05 | 999 is a real phone link | PASS | PASS |
| R06 | Map: a filter hides and shows its markers | PASS | PASS |
| R07 | Map: a marker opens its card | PASS | PASS |
| R08 | Map: information sheet opens | PASS | PASS |
| R09 | Sheet closes with the back/escape key | PASS | PASS |
| R10 | Map: no script error | PASS | PASS |
| R11 | Add form with little height left (400 px, as with a keyboard): every field can be reached | PASS | PASS |
| R12 | Odd phone number is pointed out | PASS | PASS |
| R13 | Family member can be edited | PASS | PASS |
| R14 | Delete asks first, "Cancel" keeps, "Delete" removes | PASS | PASS |
| R15 | A damaged family QR link is refused | PASS | PASS |
| R16 | Family: no script error | PASS | PASS |
| R17 | Phone number from Profile is filled in on the SOS page | PASS | PASS |
| R18 | Privacy sheet opens | PASS | PASS |
| R19 | Notifications page: empty state or list, filters work | PASS | PASS |
| R20 | Test results page | PASS | PASS |
| R21 | About page | PASS | PASS |
| R22 | Rescue team (practice): leaving, arrived, counting people | PASS | PASS |
| R23 | Next step after picking people up | PASS | PASS |
| R24 | Team: no script error | PASS | PASS |
| R25 | Drill control room opens on a phone | PASS | PASS |
| R26 | Drill control room: not wider than the phone | PASS | PASS |
| R27 | Drill control room on a laptop screen | PASS | PASS |
| R28 | Phone back button walks back page by page | PASS | PASS |
| R29 | Drill mode is kept while moving around | PASS | PASS |
| R30 | Wrong address: friendly page with SOS and Home | PASS | PASS |
| R31 | Registration on a phone that cannot save still shows the household ID | PASS | PASS |
| R32 | Family member on a phone that cannot save: says it is not saved | PASS | PASS |
| R33 | A status request that never answers does not stop later ones | PASS | PASS |
