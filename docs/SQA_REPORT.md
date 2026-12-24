# Quality test of 24 December 2026

The whole app was tested once more before the final: pages, server, database rules, engine, speed, access and security. This page is the short version.

**Result: ready with limitations.** No critical and no high defect is open. People tried the app on their own phones earlier today and the faults they reported were repaired, but the full checklist on a real phone was not done yet. SMS is not active, and the app was never used in a real rescue.

| | |
|---|---|
| Test cases designed | 921 |
| Executed | 909: 593 on pages, server and database, 316 automated (`npm test`) |
| Passed | 908 |
| Failed | 1 (BUG-27, low) |
| Blocked | 3 |
| Not tested | 9 |
| Passed of the executed cases | 99.9% |
| Defects found in this round | 30: 7 high, 12 medium, 11 low |
| Defects open | 1 low |

Everything ran in **Drill mode**, or on a copy of the app on our own computer with the real database rules. No SOS was sent to the real list. All people, places and messages are made up. Phones were simulated in Edge and Chrome.

## Defects

Each one was confirmed on the old code by a test, a measurement or by reading it, then repaired, then tested again. The tests are in [`tests/sqa.test.ts`](../tests/sqa.test.ts): on the code before the repairs 65 of its first 72 tests failed, now all pass.

| ID | Severity | What went wrong | Cause | Repair |
|---|---|---|---|---|
| BUG-01 | High | The phone says the rescue is complete while people still wait. State "done". The server also answered with the finished task as if it were the current one. The four people who were left behind read that the rescue is over. | The state was taken from the last task, not from the case. | The end is shown only when the case itself is closed as rescued. A running task always comes before a finished one. |
| BUG-02 | High | A database fault is shown as "there are none". Public facts: HTTP 200 with empty lists, so a phone would replace its saved shelters by nothing. Photo: 404, and the phone threw the photo away. Family: "this ID is not open on this phone" (403). Staff: "sign in again" (401). | The error part of the database answer was not read. "No rows" and "no answer" looked the same. | One function reads every answer and stops with an error when the database reports one. Used at all nine places. |
| BUG-03 | High | The boat goes to the registered house although the GPS shows another place. The place of the case was the empty house. This happened up to a distance of 3 km. | The registered home was trusted more than the phone inside a circle of 3 km. | The phone is believed as soon as it is more than 300 m away from the home, plus the uncertainty of both places. A rough point near the house still means the house. |
| BUG-04 | Medium | Decisions about a closed case are accepted. All were accepted. The same SMS became two reports. Offers of crews for a closed case stayed open. | Four actions did not look at the state of the case or the SMS. | One shared check for all of them. Offers end when the case closes. A case without a place cannot get a team. |
| BUG-05 | Medium | Impossible values from a signed-in person are accepted. 7 were answered with 200, 9 with 500 (a server fault) and 9 with 409 and a text that did not fit. Only signed-in staff could send them. | The body was trusted after the sign-in. | A new check reads every field of every decision before anything else happens (`src/lib/action.ts`). |
| BUG-06 | Medium | A shelter closes while a boat is on its way, and nobody is told. Nothing changed. The crew kept the closed shelter as its goal, and the places stayed reserved. | Closing a shelter only stopped new plans, not the tasks that were already running. | Running tasks move to the next open shelter with room. The reserved places are given back. The crew and the desk see a message. |
| BUG-07 | Medium | 3 children and 2 elderly people are counted as 3 people. 3 people were stored, so a boat with too few seats could be chosen. | The three numbers were never compared with each other. | The total grows with its parts, on the form, on the server and in the engine. A number that a person heard on the phone still counts first. |
| BUG-08 | Medium | "No, we need help" makes an SOS that the phone cannot follow. The server wrote a report of its own. The phone did not know its number and could not show its state. With an SOS from the phone there were two reports for one cry for help. | The answer was handled only on the server. | The phone writes a normal SOS, keeps it and sends it like any other. The server links the answer to it. |
| BUG-09 | Medium | A question to many families puts all IDs into one address. One request with 250 IDs in its address. An address that long can be refused, and then nobody is asked. | No limit on the number of IDs in one request. | Parts of 100. |
| BUG-10 | Medium | A stranger can lock a family out. HTTP 429 for the family. | Wrong tries were counted for the ID alone. | Tries are counted for the ID and the caller together. |
| BUG-11 | Medium | The phone does not see that a case was opened again. The phone never asked again and stayed on "done". | A finished SOS was taken off the list of questions at once. | A finished SOS is still asked about for two days. |
| BUG-12 | Low | Two numbers are read wrongly. 0 people, and an SOS. | Four digits did not fit the pattern, and 505 looked like the letters SOS. | Large numbers are cut to the limit. An amount of money is not an SOS. |
| BUG-13 | Medium | Names and phone numbers stay on the phone after signing out. The last task with name, phone number and place was still there. | Signing out only removed the session. | Signing out also removes the stored tasks, the board and the profile. |
| BUG-14 | Low | A registration that fails half way leaves a family without a key. The family was stored without its key, so nobody could ever open it. | Two writes with no way back. | The first write is taken back when the second one fails. |
| BUG-15 | Low | Changing a person who does not exist is answered with "done". HTTP 200. | The number of changed rows was not checked. | No changed row is an error. |
| BUG-16 | Low | The Drill starts again from the beginning when the database is slow. The Drill went back to step 0. | A missing answer was read as "not started yet". | A missing answer is an error. |
| BUG-17 | Low | Groups of choices do not listen to the arrow keys. Nothing happened. | The groups were announced as radio buttons but behaved like plain buttons. | One shared key handler for all groups. |
| BUG-18 | Low | Calling a team back needs only one press. The team was called back at once. The same for "Unavailable". | No question before a step that is hard to undo. | Both ask first. "Open again" cannot be pressed twice while it works. |
| BUG-20 | Medium | Correcting one fact wipes out what the first reports said. The number of people, children and sick people fell back to our guess. | Reports older than three days are not loaded, so the case was counted again from nothing. | What is already known stays when the first reports are not loaded. |
| BUG-21 | High | One emoji at the text limit stops a whole batch of SOS. HTTP 500. None of the SOS in the same request was stored. The phone did not claim that they arrived, but it tried the same thing again and again. | The text was cut in the middle of the emoji. The database refuses half a character, and also the zero character. | Half characters and zero characters are taken out before saving. |
| BUG-22 | Medium | "Do not assume a team is on the way" stays after a team was sent. The old sentence stayed until the page was opened again. | The first message after sending had no end. | It gives way to the steps as soon as a team is chosen. |
| BUG-23 | Low | Wide tables cannot be moved with the keyboard. axe-core: "scrollable region must have keyboard access". | The box around the table could not take the focus. | It can take the focus and has a name. |
| BUG-24 | Medium | After the internet returns, the SOS can wait another 20 seconds. The browser says "online" a moment before the line really works. The first try failed, and the next one came after 20 seconds. Found because one live test failed twice. | Only one try at the moment of the "online" sign. | Tries at once and after 2, 5 and 10 seconds. The SOS keeps its number, so no copy can appear. |
| BUG-25 | High | A message that nobody understood goes to the bottom of the list. The case was named "other danger", the second lowest kind, and nobody was asked. On the live site Gemini did not answer for all 20 messages in two of three runs that afternoon, and 5 emergencies among them were not recognised. | Two causes. "Not understood" and "not serious" were stored as the same thing. And we waited only 8 seconds for Gemini and then left it alone for a full minute, although it needed up to 6 seconds for 10 messages in our own check. | A message that nobody understood counts like people who are trapped, is at least Medium, and asks for a person. We wait 14 seconds, and after a slow answer only 15 seconds pass until the next try. The word rules know more words. |
| BUG-26 | Low | The page jumps while it loads. Layout shift 0.196 in four of four visits. The card "Flood status" became taller when its data came, and the cards below it moved. | The waiting boxes were lower than what came after them. | The waiting boxes have the final height. |
| BUG-27 **open** | Low | The database itself accepts a shelter with more people than places. Accepted. The app refuses the same thing with HTTP 409, so no user can cause it. | There is a check in the app, but no rule in the table. | A small change of the database is needed. We do not change the database one night before the final for a fault that no user can reach. |
| BUG-28 | Low | The waiting time looks wrong beside the age of the report. The report was "12 minutes ago", but the reasons said "Waiting time so far: 0 minutes". | The reasons keep the numbers of the moment of counting, so that anybody can calculate the score again. A case is counted again only when that moves it by 3 points or more. The words did not say so. | The line now says "Minutes waited when this was last counted". The calculation is the same as before. |
| BUG-29 | High | With many cases the screens stand still and an update takes a minute. The task needed 15 seconds to reach the crew. One update was answered with HTTP 500 after 15 seconds, another one ran into the limit of 25 seconds. The control room showed an older state and did not say so. Nothing was lost: the phone kept each update and sent it again. | Both pages asked for the whole picture again before the last answer had come. With a slow answer several questions ran at once, and that made the database slower still. The control room also threw away every answer that was not the newest question. | Each page asks one question at a time and then once more if something changed. A slow database gets longer pauses. After 20 seconds the page says that there is no connection. The crew page asks only for Live or only for the Drill, not for both. |
| BUG-30 | Low | After the rescue the page says "The team arrives" instead of "has arrived". The step was right while the team was there, and went back to "The team arrives" when the case was closed. | The text was chosen only by the state "arrived", not by the state "finished". | Both states now use the same text. |
| BUG-31 | High | The app does not open in airplane mode if the line was cut too early. Only the pages that were ready before the cut were saved, and the rest was never saved later. In place of the SOS page the home page came up again and again. Found by the team on real phones. | All pages were saved in one go at the first visit, and nothing continued that work. A page that was not on the phone was answered with the home page. Our older tests always waited until everything was saved, so they did not see it. | Saving goes on at the next opening, when the line returns, and every 15 seconds. The home page says how many of the 14 pages are saved, and when the app works without internet. A missing page says so and shows 999. |

BUG-19 is not in the list. We suspected that two operators who decide at the same moment could disturb each other, but it could not be shown, not even on the old code.

## Not tested, or blocked

| | What | Needs | State |
|---|---|---|---|
| MAN-01 | All 28 steps of the phone checklist | A real Android phone with Chrome | NOT TESTED |
| MAN-02 | Home, SOS, Map and My SOS on an iPhone | A real iPhone with Safari | NOT TESTED |
| MAN-03 | The same pages in Firefox | Firefox on a computer or phone | NOT TESTED |
| MAN-04 | QR from phone to phone | Two phones, one in airplane mode | NOT TESTED |
| MAN-05 | GPS outside and inside a house | A real phone in Feni, or the Drill elsewhere | NOT TESTED |
| MAN-06 | A notification while the browser is closed | A phone where notifications are allowed | NOT TESTED |
| MAN-07 | SOS with a screen reader | TalkBack on Android | NOT TESTED |
| MAN-09 | Battery and mobile data over several hours | A phone with a crew account | NOT TESTED |
| MAN-10 | Bringing back a lost database | A backup. The free plan makes none | NOT TESTED |
| BLK-01 | SOS by SMS through a SIM card | A SIM phone in the control room. None is connected | BLOCKED |
| BLK-02 | Safety question by e-mail | A mail service. None is set up | BLOCKED |
| BLK-03 | A real SOS first during a rush of Drill reports, on the live database | A change of the live database | BLOCKED |

Speed, load and the measured quality of the engine are in [EVALUATION.md](EVALUATION.md). Access rules and known gaps are in [SECURITY.md](SECURITY.md). To test on your own phone: [PHONE_CHECKLIST.md](PHONE_CHECKLIST.md).
