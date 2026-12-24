# Phone test report

Tested on 24 December 2026, before the feature freeze. All SOS reports in these tests were sent in **Drill mode**, never to the real list. No real account was used or made: sign-in was tested against a stand-in account server.

## How it was tested

| Kind of test | What it was |
|---|---|
| Browser simulation | Real Microsoft Edge (Chromium) on Windows 10, set to an Android user agent, touch, and phone screens. Slow, broken and missing network, GPS answers and permissions were simulated |
| Automated tests | 309 tests of the engine, SMS reading and database rules (`npm test`), all passing |
| Direct requests | Calls to the server and the database to compare what the phone sent with what was stored |
| Code inspection | Where marked below |
| **Real Android phone** | **NOT TESTED.** No phone was connected. Nothing in this report is a real-device result |

**Newest: the full quality test of 24 December, 26 defects with cause, fix and retest: [docs/SQA_REPORT.md](docs/SQA_REPORT.md).**

**The round before it, with one SOS followed through all three phone screens: [docs/MOBILE_TEST_REPORT.md](docs/MOBILE_TEST_REPORT.md).** To test on your own phone: [docs/PHONE_CHECKLIST.md](docs/PHONE_CHECKLIST.md).

The ten scenarios with input, expected and real result (45 checks) are in [docs/TEST_SCENARIOS.md](docs/TEST_SCENARIOS.md).

## Result

Everything below was run on the final code on the **live site**, in Drill mode.

| | Cases |
|---|---|
| Cases run | 331 |
| PASS | 330 |
| WARNING | 1 (first visit on slow 3G takes about 8 seconds) |
| FAIL left | 0 |

| Area | Cases |
|---|---|
| SOS and backend | 41 |
| Location and permissions | 27 |
| Mobile screens, Bangla and English, 320 to 430 px | 60 |
| Mobile screens, landscape | 9 |
| Sign-in and saved data | 38 |
| PWA, speed and offline | 20 |
| Every screen, regression | 36 |
| Rescue crew, SOS photo, alerts on the home page | 38 |
| Control room on a desk screen | 36 |
| Photo store, new tables and new addresses: attacks and rights | 26 |

The rescue crew and control room cases used the real screens and the real rules with a stand-in for the account server and database, because we made no real accounts for testing. The same decisions were tested against the real database rules in the automated tests. The last 26 cases used the real database.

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

### Found while adding the newest parts

| # | Severity | Screen | What went wrong | Fix |
|---|---|---|---|---|
| 21 | Medium | Rescue team, control room | The "Street map" button sat half outside the left edge of the map | It is back in the right corner |
| 22 | Medium | Rescue team | The main buttons were 48 px high instead of the planned 64 px, too small for wet hands | 64 px |
| 23 | Low | Control room | The word for "Critical" ran into the next column | A shorter word and a wider column |

### Found in the final check against the question

Five more, the most serious in how trust is counted when water rises. They are listed in [docs/COMPLIANCE.md](docs/COMPLIANCE.md).

## Speed

| Measure | Result (simulated, 400 kbit/s, 400 ms delay, slow processor) |
|---|---|
| First visit: SOS page visible | 3 to 5.5 seconds |
| First visit: SOS button usable | About 8 seconds, 9 to 12 before the last round. **WARNING**: still slow, a lot of code has to arrive first |
| Later visits | 1 to 2 seconds, from the phone's own copy |
| Page jumping while it loads | 0.09 or less |
| Background requests in 30 quiet seconds | 0 |
| Memory over 50 page changes | 7.2 to 7.7 MB, no growth in listeners |

## Not tested

- A real Android phone: touch, on-screen keyboard, real GPS, installing to the home screen, battery.
- Scanning a QR with a camera between two phones. The same code was read from a picture file.
- A notification arriving on a phone. Only the refusal of permission was tested.
- A crew and an operator with real accounts, each on their own device, at the same time.
- A real SMS. The control room number is not active yet, and the app says so.
- Signing in with a real account in this round.
- iPhone and browsers other than Chromium.

## Known limits

- With no internet, no SMS and no boat nearby, an SOS cannot leave the phone. The app says so and never shows it as sent.
- If the phone blocks its storage and the page is closed before sending, the SOS is lost. The page warns about it.
- A photo does not travel with an SOS that is handed over by QR. It goes when the phone itself has internet.
- The photo test used picture files. A photo straight from a phone camera has not been tested.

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

### Rescue crew, SOS photo, home page alerts

| ID | Case | Result |
|---|---|---|
| R1 | A free crew sees "free" and the duty button | PASS |
| H1bn | A danger alert is at the top of the home page | PASS |
| H2bn | An ended alert is not shown, and code in a message is only text | PASS |
| H3bn | The forecast says it is a model estimate | PASS |
| R16 | A crew that says no frees the case for others | PASS |
| R2 | Off duty reaches the server | PASS |
| R3 | The page offers to come back | PASS |
| H4bn | Nothing runs off the screen | PASS |
| H5bn | No error in the console | PASS |
| R17 | The no is in the past list with its reason | PASS |
| R4 | Open cases are listed | PASS |
| P1 | There is a photo field | PASS |
| P2 | The chosen photo is shown | PASS |
| P3 | A broken file gets a clear answer and the first photo stays | PASS |
| R5 | No phone number on the open list | PASS |
| P4 | The SOS goes first, the photo after it | PASS |
| P5 | The SOS itself holds no picture data | PASS |
| P6 | With no signal the photo waits on the phone | PASS |
| R5b | A crew can report people it sees | PASS |
| R6 | An offer is stored and sends nobody | PASS |
| R7 | The crew is told to wait | PASS |
| H1en | A danger alert is at the top of the home page | PASS |
| H2en | An ended alert is not shown, and code in a message is only text | PASS |
| H3en | The forecast says it is a model estimate | PASS |
| H4en | Nothing runs off the screen | PASS |
| H5en | No error in the console | PASS |
| P7 | My SOS says the photo is still waiting | PASS |
| R8 | A new task asks yes or no first | PASS |
| P8 | It goes later by itself | PASS |
| P9 | Only the sending phone can add it | PASS |
| P10 | No error in the console | PASS |
| R9 | The photo loads only when asked | PASS |
| R10 | Four reasons are offered | PASS |
| R11 | Accept works with no signal and is kept | PASS |
| R12 | It goes by itself when the signal is back | PASS |
| R13 | Past tasks page opens | PASS |
| R14 | Nothing runs off the screen | PASS |
| R15 | No error in the console | PASS |

### Control room on a desk screen

| ID | Case | Result |
|---|---|---|
| A1 | Priority names are in the list | PASS |
| A2 | Overview opens with counted numbers | PASS |
| O1 | Priority names are in the list | PASS |
| O2 | Overview opens with counted numbers | PASS |
| A3 | Teams that did not answer are named | PASS |
| A4 | Alerts tab opens | PASS |
| O3 | Teams that did not answer are named | PASS |
| O4 | Alerts tab opens | PASS |
| A5 | A Drill alert is published | PASS |
| O5 | A Drill alert is published | PASS |
| A6 | It can be ended | PASS |
| A7 | Organisations are listed | PASS |
| O6 | It can be ended | PASS |
| O7 | Organisations are listed | PASS |
| O8 | An operator sees no button to add or check one | PASS |
| A8 | An admin adds an organisation, not yet checked | PASS |
| O9 | The map filter opens | PASS |
| A9 | The map filter opens | PASS |
| O10 | Choosing an upazila changes the map | PASS |
| O11 | Everything comes back | PASS |
| A10 | Choosing an upazila changes the map | PASS |
| A11 | Everything comes back | PASS |
| Z1 | 300 reports: near cases become groups, a press takes one apart | PASS |
| O12 | The case shows its priority and verification | PASS |
| Z2 | No error in the console | PASS |
| O13 | It can be marked as disputed, with who and when | PASS |
| A12 | The case shows its priority and verification | PASS |
| A13 | It can be marked as disputed, with who and when | PASS |
| O14 | Supplies move from the store to the team | PASS |
| O15 | The total stays the same | PASS |
| O16 | Nothing runs off the screen | PASS |
| O17 | No error in the console | PASS |
| A14 | Supplies move from the store to the team | PASS |
| A15 | The total stays the same | PASS |
| A16 | Nothing runs off the screen | PASS |
| A17 | No error in the console | PASS |

### Photo store and new addresses

| ID | Case | Result |
|---|---|---|
| S1 | The photo store is private, JPEG only, 1 MB | PASS |
| S2 | A Drill SOS is received | PASS |
| S3 | No device: refused | PASS |
| S4 | Another phone: refused | PASS |
| S5 | Unknown report: the same answer | PASS |
| S6 | Not a picture: refused | PASS |
| S7 | PNG called JPEG: refused | PASS |
| S8 | Over 900 kB: refused | PASS |
| S9 | Strange report id: refused | PASS |
| S10 | Nothing was stored by the refused tries | PASS |
| S11 | The right phone: stored | PASS |
| S12 | The report knows its photo | PASS |
| S13 | The hidden place, phone model and glued-on code are gone | PASS |
| S14 | The photo is one reason for trust | PASS |
| S15 | Sending it again is harmless | PASS |
| S16 | Looking without sign-in: refused | PASS |
| S17 | Looking with a made-up token: refused | PASS |
| S18 | The store does not open from the outside | PASS |
| S19 | The public cannot put a file there | PASS |
| S20 | The public cannot read or write the four new tables | PASS |
| S21 | The public cannot call the team board | PASS |
| S22alert | "alert" without sign-in: refused | PASS |
| S22org | "org" without sign-in: refused | PASS |
| S22issue | "issue" without sign-in: refused | PASS |
| S23 | Public facts hold no phone, name or photo | PASS |
| S24 | The forecast answers with 3 places | PASS |
