# Test ResQNet on your own Android phone

About 40 minutes, 36 steps. Everything happens in the **Drill**, only sections 8 and 9 use the real pages.

**Do not send an SOS from /sos without "?mode=drill". That is the real list. Do not call 999.**

If a step fails: take a picture of the screen, write down the step number and the time.

## Before you start

One Android phone with Chrome. Use only the addresses below: they are the Drill, so nothing reaches the real list.

| # | Do this | You should see | PASS / FAIL |
|---|---|---|---|
| 1 | Settings → About phone. In Chrome open chrome://version | Write down: phone model, Android version, Chrome version, screen size | |
| 2 | Open resqnet-bd.vercel.app. If the welcome page opens, choose "Continue without an account". Press "English" at the top | Page opens, text is English | |

## 1. Screens and touch

| # | Do this | You should see | PASS / FAIL |
|---|---|---|---|
| 3 | Open Home, Map, SOS, Family, Profile | Nothing cut, no sideways scrolling, every button easy to press | |
| 4 | On each page turn the phone sideways and back | Page still fits | |
| 5 | On Map: drag, pinch with two fingers, tap a hospital | Map moves and zooms, a card opens | |
| 6 | On Map open the layers button at the top right, then use the phone’s back button | The window closes and you stay on the map | |

## 2. GPS

Address: /sos?mode=drill. The line "This is a Drill" must be on top.

| # | Do this | You should see | PASS / FAIL |
|---|---|---|---|
| 7 | Press "Use where I am now", choose Allow | In Feni: your union and "Within about … m". Anywhere else in Bangladesh: "Your location is found", the name of your district and "Call 999 first" | |
| 8 | Turn Location off on the phone. Press again | It says to check Location. You can still choose a union | |
| 9 | Chrome: sign beside the address → Permissions → block Location. Reload, press again | It says Location is not allowed and how to allow it | |
| 10 | Allow it again, turn Location on. Open Map, press "Where I am" | A blue mark at your place, and how exact it is | |

## 3. SOS in the Drill

Address: /sos?mode=drill

| # | Do this | You should see | PASS / FAIL |
|---|---|---|---|
| 11 | Choose nothing and press "Send SOS request" (Location blocked) | It asks for a place. Nothing is sent | |
| 12 | Choose Sick or injured, 4 people, union Munshirhat. Write a phone number and a sentence | The keyboard does not hide the field you type in | |
| 13 | Press "Take or choose a photo" and take a real photo | You come back and the answers are still there. The photo is shown | |
| 14 | Open Map, then press the phone’s back button | The answers are still there. The photo may have to be chosen again | |
| 15 | Press "Send SOS request" twice, quickly | "The control room has your SOS", one SOS number, only one SOS in My SOS | |

## 4. No internet

| # | Do this | You should see | PASS / FAIL |
|---|---|---|---|
| 16 | With internet, open Home and wait until it says "The app is saved on this phone". Turn on airplane mode. Open SOS, Map, My SOS | All open. A black line says there is no internet | |
| 17 | Open /sos?mode=drill, choose a union, press Send | "The SOS is saved on this phone". It must NOT say the control room has it | |
| 18 | Close Chrome completely, open it again, go to /my | The SOS is still there | |
| 19 | Turn airplane mode off and wait up to 30 seconds | It changes to received by itself. Still only one | |

## 5. As an app

| # | Do this | You should see | PASS / FAIL |
|---|---|---|---|
| 20 | Profile → "Add to the home screen" (or Chrome menu → Install app) | ResQNet icon on the home screen | |
| 21 | Turn on airplane mode, open the icon | It opens without the browser bar | |

## 6. Two phones

Phone A has no internet and one waiting Drill SOS. Phone B has internet.

| # | Do this | You should see | PASS / FAIL |
|---|---|---|---|
| 22 | A: /carry → "Give my SOS". B: /carry → "I am on a boat" → "Turn on the camera" | B reads the code and says "Got it" | |
| 23 | Give A internet again | A shows the SOS as received. Only one case, no copy | |

## 7. Rescue crew

| # | Do this | You should see | PASS / FAIL |
|---|---|---|---|
| 24 | Open /team?try=1, turn on airplane mode. Press each step to the end | Every button works with no internet | |
| 25 | Sign in at /control on the laptop with your own account, switch to Drill. Press "More", open "Volunteers" and make one rescue account. The app shows its password once, so copy it. Then choose a Drill team in the list | The account is in the list with a Drill team | |
| 26 | Phone B: sign in at /login with it. Phone A: send a Drill SOS. Laptop: press Send for that team | The task appears on B. A shows the name of the team | |
| 27 | B: accept, leaving, arrived, safe at the shelter | A follows each step. At the end it says "Resolved" | |
| 28 | B: refresh the page, then sign out and open /team | Still signed in after the refresh. Closed after signing out | |

## 8. Accounts and the three panels

Use your own phone number, and tell the team lead first. Delete or switch off the test account afterwards.

| # | Do this | You should see | PASS / FAIL |
|---|---|---|---|
| 29 | Open /login | A green band with the map on top, the form under it, nothing cut. The globe at the top changes the language | |
| 30 | Press "Log in" with empty boxes, then with a wrong password | A clear message in your language each time. You stay on the page | |
| 31 | "Make a new account", fill the form as a User | Home page opens and your name is in Profile | |
| 32 | On another phone: sign up as a Volunteer | It says that an admin will phone you. No SOS and no names are shown | |
| 33 | The admin: Control room, open the volunteers list and approve the request | The volunteer phone changes to approved, and "On duty" can be switched on | |

## 9. Map, floods and the way by road

| # | Do this | You should see | PASS / FAIL |
|---|---|---|---|
| 34 | Map: choose another district, for example Sylhet | Hospitals, police and fire stations of that district | |
| 35 | Tap a hospital, then ask for the way | A line on the road, distance and time, and a warning that flooded roads are not known | |
| 36 | Open Floods | News with source and date, or a clear line that there is no warning now | |

## The three that matter most

1. Step 13: the photo with the real camera.
2. The four steps with no internet.
3. The QR code between two phones.
