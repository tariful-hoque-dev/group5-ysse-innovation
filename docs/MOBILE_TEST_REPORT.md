# Mobile test report

24 December 2026. This round adds to [TEST_REPORT.md](../TEST_REPORT.md), it does not replace it.

## A. Device

| | |
|---|---|
| **Real Android phone** | **NOT TESTED.** No phone was connected to the computer. Use [PHONE_CHECKLIST.md](PHONE_CHECKLIST.md) |
| Android emulator | Not used, none is installed |
| What was used | Microsoft Edge (Chromium) on Windows 10, set to Android 13 / Samsung A14 identity, touch, 2x screen |
| Screens | 280, 320, 360, 375, 390, 412, 430 px wide, and 740 x 360 and 844 x 390 sideways |
| GPS, permissions, network | Simulated by the browser |

Two places were tested:

- **Live site**, Drill mode only. No live SOS, no real person, no emergency service.
- **Private copy** on one computer: the same code, our real migrations in a real Postgres, real row level security, and made-up accounts for each role. Here Live mode could be used safely. The account server is a stand-in, and realtime is missing, so screens update by asking every 15 to 20 seconds.

## B. Results

| Group | Where | Cases | PASS |
|---|---|---|---|
| All earlier phone tests, run again on the final code | Live | 345 | 344, and 1 WARNING: the first visit on slow 3G is still slow |
| New: what a real phone does to a page | Live | 18 | 18 |
| New: one SOS through citizen, control room and crew, three phone screens | Private copy | 22 | 22 |
| New: sign-in, rights, registration, control room on a phone | Private copy | 30 | 30 |
| New: app update while a page is open | Private copy | 5 | 5 |
| Automated tests of the engine and server | Computer | 316 | 316 |

FAIL left: 0. BLOCKED and NOT TESTED: see section D.

Some cases failed once and passed when run again on the same code. They are counted as PASS. The reasons:

- Five test programs ran at the same time, and a page or a form was not ready in time (L21, R11, one page load).
- A random test place landed beside reports of an earlier test run, so a case had 7 sources instead of 3 (A2).
- Gemini read "kothay achi jani na" (I do not know where I am) as "trapped" once in 13 tries (A10). That makes a case with no place and low reliability, so no boat can be sent and a person must look. Nothing is lost, but it shows that Gemini does not always answer the same.

### One SOS through all three screens

| ID | Feature | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|
| C01 | Staff sign-in | Operator and crew type e-mail and password on a phone | Operator reaches /control, crew /team | Both did | PASS | private copy |
| C02 | SOS | Pick danger, water, 5 people, GPS, phone, text, photo. Press Send | "The control room has your SOS" only after the database has it | Row found, message shown after 0.2 s on this computer | PASS | private copy, table `reports` |
| C03 | SOS data | Compare the row with the form | All fields equal | People 5, chest, drowning, 23.128, 91.437, 18 m, phone and text equal | PASS | private copy, table `reports` |
| C04 | Emergency Intelligence | Wait for the engine | One case with priority, reliability and reasons | FUL-001, priority 59, reliability 59 | PASS | private copy, table `incidents` |
| C05 | Photo | Look for the photo | It arrives after the SOS | Stored, linked to the report | PASS | private copy |
| C06 | Control room | Leave /control open on the phone | The case appears without a refresh | Appeared after 17 s by the fallback question. On the live site realtime takes about 1.3 s (measured earlier) | PASS | private copy |
| C07 | Case page | Tap the case | People, water, phone and text | All shown | PASS | private copy |
| C08 | Control room screen | Measure the page width | Not wider than 390 px | Not wider | PASS | private copy |
| C09 | Sending a team | Tap Send | Task saved for the team | QA boat A, status approved | PASS | private copy, table `assignments` |
| C10 | Rescue app | Leave /team open | The task appears without a refresh | It did | PASS | private copy |
| C11 | Privacy | Look at the other crew’s phone | Nothing about the case | Nothing | PASS | private copy |
| C12 | Citizen status | Open My SOS | Name of the team | QA boat A | PASS | private copy |
| C13 | Crew step 1 | Accept, then "We are leaving" | Status on_way | on_way | PASS | private copy |
| C14 | Status back to the citizen | Look at My SOS | "on the way" | Shown | PASS | private copy |
| C15 | Crew step 2 | "We have arrived" | Status arrived | arrived | PASS | private copy |
| C16 | Status back to the citizen | Look at My SOS | "The team has arrived" | Shown | PASS | private copy |
| C17 | Crew step 3 | Count people, "They are safe at the shelter" | Status done, people counted | done, 5 rescued | PASS | private copy |
| C18 | End | Look at My SOS | "Resolved" | Shown | PASS | private copy |
| C19 | Log | Read the log | Each step with a name | QA operator and QA crew | PASS | private copy, table `audit_log` |

C20 (three cases): no script error on any of the three screens.

### What a real phone does to a page

| ID | Feature | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|
| D01 | Form | Fill the SOS form | It holds the values | It did | PASS | live, Drill |
| D02 | Turning the phone | Fill, turn to landscape | Nothing lost | Nothing lost | PASS | live, Drill |
| D03 | Page closed by Android | Fill, reload the page | Form is filled again | Filled. **Failed before the fix** | PASS | live, Drill |
| D03b | Start empty | Press "Start empty" | Form is empty, phone number stays | As expected | PASS | live, Drill |
| D04 | Back button | Fill, open Map, go back | Form is still filled | Filled. **Failed before the fix** | PASS | live, Drill |
| D05 | After sending | Send, open SOS again | Empty form | Empty | PASS | live, Drill |
| D06 | Map | Drag with one finger | The map moves | Moved exactly 90, 120 px | PASS | live, Drill |
| D07 | Map | Same | The page does not scroll | It did not | PASS | live, Drill |
| D08 | Map | Pinch with two fingers | The map zooms, the page does not | Page scale stayed 1 | PASS | live, Drill |
| D09 | Map | Compare positions | Zoom buttons and credit above the menu | Above | PASS | live, Drill |
| D10 | My place | Press "Where I am" | Blue mark in view | In the middle | PASS | live, Drill |
| D11 | Accuracy | GPS with 240 m accuracy | The map says how exact it is | "within about 240 m". **Failed before the fix** | PASS | live, Drill |
| D12 | Marker | Tap a hospital | Its card opens | Feni General Hospital | PASS | live, Drill |
| D13 | Map | Read the errors | None | None | PASS | live, Drill |
| D14-bn | Big text, Bangla | 14 pages at 280 px wide | Nothing cut or outside | Nothing. **One title was cut before the fix** | PASS | live, Drill |
| D14-en | Big text, English | Same | Same | Same as above | PASS | live, Drill |
| D15 | Scrolling | Drag starting on the small map in the SOS form | The page scrolls | Scrolled 165 px | PASS | live, Drill |
| D16 | Window | Open and close "About this map" | Opens and closes | It did | PASS | live, Drill |

### Sign-in, registration and rights

| ID | Feature | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|
| E01 | Sign-in | Wrong password | Stays, clear message | As expected | PASS | private copy |
| E02 | Sign-in | Right password | Own page | /team | PASS | private copy |
| E03 | Session | Refresh | Still signed in | Yes | PASS | private copy |
| E04 | Protected page | Crew opens /control | Taken to /team | Taken | PASS | private copy |
| E05 | Sign-out | Sign out, open /team | Closed | Closed | PASS | private copy |
| E06 | Sign-out | Look in the phone’s storage | No sign-in left | None | PASS | private copy |
| E07 | Switched-off account | Sign in | Refused | Refused | PASS | private copy |
| E08 | Protected page | /control without sign-in | Sign-in page | Sign-in page | PASS | private copy |
| E09 | Volunteer | Sign in | Only the writing page | Only that | PASS | private copy |
| H01 | Registration | Fill and send | Stored | Stored | PASS | private copy, table `households` |
| H02 | Registration | Look at the page | Family ID | Shown | PASS | private copy |
| H03 | Registration | Open SOS later | It knows the home | It does | PASS | private copy |
| G01 | Rights in the database | Read `reports` as four people | Only the operator | Public 403, crew 0 rows, volunteer 0, operator all | PASS | private copy |
| G02 | Secret tables | Read three tables as operator | Refused | 403, 403, 403 | PASS | private copy |
| G03 | Sending a team | As nobody, forged token, crew, volunteer | Refused | 401, 401, 409, 409, nothing saved | PASS | private copy |
| G04 | Roles | Crew and operator give the admin role | Refused | 403, 403 | PASS | private copy |
| G05 | Roles | Crew writes its own role into the database | Refused | 403 | PASS | private copy |
| G06 | Photo | Open without sign-in | Refused | 401 | PASS | private copy |
| G07 | Privacy | Read the status address | No phone, text or place | None | PASS | private copy |
| G08 | Privacy | Read the public map data | Only a number for each union | Only that | PASS | private copy |
| G09 | Session | Use an expired sign-in | 401 | 401 | PASS | private copy |
| G10 | Coordinates | Send 999, text, 0/0, London, half a place | Never stored as a place | All stored as "no place" | PASS | private copy |
| G11 | Upload | Send a script as a photo | Refused | 415 | PASS | private copy |

Control room on a phone, all 10 tabs, Bangla and English at 320, 360 and 412 px: 6 of 6 PASS, no script error. **The header was cut before the fix.**

### App update

| ID | Feature | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|
| U01 | App update | Phone keeps a page open, a new version is put on the server | Typed text stays | Stayed | PASS | private copy |
| U02 | App update | Move through all five tabs of the old page | All open | All open | PASS | private copy |
| U03 | App update | Open again | New version | New version | PASS | private copy |
| U04 | App update | Use it | Works | Works | PASS | private copy |
| U05 | App update | No internet | Opens | Opens | PASS | private copy |

### Speed

Lighthouse 13.9.1, mobile, simulated slow 4G, slow processor, live site after the fixes. One run each.

| Page | Performance | Accessibility | Best practices | First text | Main content |
|---|---|---|---|---|---|
| / | 99 | 100 | 100 | 0.9 s | 0.9 s |
| /sos | 98 | 100 | 100 | 0.9 s | 0.9 s |
| /map | 86 | 100 | 100 | 0.9 s | 4.0 s |
| /drill | 100 | 100 | 100 | 0.9 s | 0.9 s |

The search score is about 60 because we ask search engines not to list the site. That is on purpose.

| First visit to SOS on slow 3G (400 kbit/s), slow processor, middle of three | Before | After |
|---|---|---|
| First text | 5.4 s | 3.9 s |
| SOS button works | 9.7 s | 8.2 s |

The second visit opens from the phone's own copy.

## C. Bugs found and fixed in this round

| # | Severity | What went wrong | Cause | Fix | Retest |
|---|---|---|---|---|---|
| 1 | High | A half-written SOS was lost when the page was reloaded, or after looking at the map. Android may close a page while the camera is open | The form lived only in the page | It is kept on the phone for 2 hours, the GPS place for 10 minutes, and removed when the SOS is made. The page says that it came back and offers "Start empty" | D03, D03b, D04, D05 PASS |
| 2 | Medium | After sign-in the control room header was cut on a phone: "Dril" | Too much in one row | Smaller header on phones | 6 of 6 PASS |
| 3 | Medium | The map showed my place without saying how exact it is | The accuracy was thrown away | A circle and a line of text | D11 PASS |
| 4 | Medium | A script error when a page with a map was left in the middle of a zoom | The map library finished its work on a removed map | The work is stopped first | 25 errors before, 0 after, in the same stress test |
| 5 | Low | The list of unions had no name for a screen reader | Label missing | Name added | Lighthouse accessibility of SOS 95 → 100 |
| 6 | Low | "Notifications" was cut at 280 px | The bell took the space on its own page | No bell there | D14 PASS |
| 7 | Low | Fonts and a hidden logo delayed the SOS button on a slow line | They were loaded before the code | They come after it | 9.7 → 8.2 s |

One of our own speed changes made the first text of the map page slower (0.9 → 2.2 s). It was measured, and taken out again.

## D. Remaining issues

| What | Status |
|---|---|
| Any test on a real Android phone: touch, keyboard, camera, real GPS, battery | NOT TESTED |
| QR between two phones with the camera | NOT TESTED |
| A notification arriving on a phone | NOT TESTED |
| Installing to the home screen of a phone | NOT TESTED. The browser finds nothing against it |
| Crew and operator with real accounts on the live site | NOT TESTED. Tested on the private copy |
| A real SMS | BLOCKED. No SIM phone is connected |
| GPS inside Feni | BLOCKED for a tester outside Feni: the app takes the place, names the district and says that ResQNet has no team there |
| A photo chosen before Android closes the page | Must be chosen again. The other answers come back |
| Map page on slow 4G | Its main content takes about 4 s |
| Staff sign-in has no second factor | Known limit, see [SECURITY.md](SECURITY.md) |

## E. Mobile readiness

Our own judgement. No number is above 9 because no real phone was used.

| Part | Score | Why not more |
|---|---|---|
| Mobile UI | 8.5 | Real fonts, keyboard and notch not seen |
| SOS | 9 | No real phone, no SMS |
| GPS | 7.5 | Every answer was simulated |
| Sign-in | 8 | Real accounts not tried, no second factor |
| Backend | 9 | The full chain ran on a private copy, not with real accounts on the live site |
| Maps | 8.5 | About 4 s on slow 4G |
| Offline | 8.5 | QR between two real phones not tried |
| Speed | 8 | First visit on slow 3G takes 8 s |
| Security | 7 | No second factor, no backups, no outside check |
| **Overall** | **8** | The real phone test decides the rest |

## F. Checklist for a real phone

[PHONE_CHECKLIST.md](PHONE_CHECKLIST.md): about 30 minutes, one phone is enough for most of it.
