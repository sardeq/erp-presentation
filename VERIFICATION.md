# Eight-mission Classroom Edition

The previous deployed commit was 81baeb1. Its Sales Confirm failure reproduced on non-loopback HTTP: a correct answer sent zero requests. The revised client completed all 32 missions over that same type of connection.

The local Node 22 rehearsal used the host, a 1280 by 720 projector and four independent Chrome sessions 320 to 390 pixels wide. The rendered QR decoded to the student room. All four teams practiced, completed eight missions each, and received the same ending. A wrong submission with a lost reply deducted 30 seconds once. Repeated submissions, refresh, disconnection, concurrent decisions, another team's draft, optional rescue, clear announcements, reset and a penalty-ended loss were checked. Fourteen engine and HTTP tests passed, including exact deadline, replay and restart coverage. The printable cards render as eight A4 pages.

Run npm test for engine and HTTP checks. With Playwright and Chrome available run node tests/classroom-browser.mjs for the classroom browser rehearsal. Human pacing, physical phone cameras and classroom network quality still need a timed rehearsal.

## Historical record for the original timed modes
# Classroom rehearsal record

Tested on Windows with Node 24.22.1 and headless Google Chrome 158. The private host, read-only projector and four table phones each had a separate browser context and isolated browser storage. Phone widths were 320, 360, 375 and 390 CSS pixels. The projector viewport was 1366 × 768.

| Exercise | Observed result |
|---|---|
| Full case files, six simultaneous sessions | All four tables joined and worked concurrently. Sales released SO-310 for 45 and held SO-341. Warehouse loaded 42 opening kits, two inspected replacements and one approved reserve kit. IT ran the dispatch-label job as Mira. A new Training operator acknowledged the handover, used the three saved guide lines and held PRA-118 for Quality Inspection. |
| Practice and scoring | The lobby accepted an incorrect practice pick and a correct retry without changing the score. On Warehouse, opening and closing evidence preserved three selected boxes. A double-click on an incorrect submission produced one mistake and named the held tag. Refresh preserved all three selections. Removing the held box advanced the team. |
| Controller replacement | Sales changed phones midway through preparation. The replacement resumed the same step after entering the presenter’s replacement code. The old phone’s subsequent submission received HTTP 403. An HTTP test also checked an occupied seat and a credential presented for another department. |
| Pause and server recovery | All six clocks showed the same paused time. The submission control was disabled. The Node process was stopped and restarted with its existing save. The same phones resumed from the saved room. A settled result also survived an actual server restart. |
| Scaled dispatch and immediate win | The 90-second rehearsal used a 72-second preparation window and an 18-second dispatch window. The projector and phones announced the gate. Four concurrent final workflows produced a win with time remaining. Warehouse’s single mistake placed it after the three cleared teams with zero mistakes. |
| Three cleared, one unfinished | In a 60-second core round, Sales, Warehouse and Training cleared. IT applied the permission and stopped there. The result named the missing verification from the clerk’s workflow. |
| Multiple blockers | In a 30-second core round, Sales and Warehouse cleared. IT stopped before applying access. Training completed a preparation decision after the gate opened. The result named both unfinished departments and their different remaining tasks. |
| Deadline and replay | Deterministic tests accepted a final at deadline minus 1 ms, froze the game exactly at the deadline, and rejected a later submission. A real HTTP test sent overlapping final submissions and duplicate requests for all four controllers, then compared the settled result before and after restart and replay. |
| Reset, privacy and layout | Confirmed resets produced new codes and clean rooms. Public requests for the private scenario, answer key and saved state returned 404. The room code alone could not open the host API. The projector and every tested phone decision fit their viewport widths. Screenshots of the projector and a returned Warehouse pick were inspected visually. |
| Public route | A temporary Cloudflare Quick Tunnel connected to the Windows test server. A QR decoder read the room-specific HTTPS address from an actual projector screenshot. An external request through that address returned the game page and the matching four-team room. A fresh Chromium phone then joined Sales and completed the shelf practice through the public HTTPS route. The server generated the QR locally. The test tunnel was shut down. |

## November 28 release retest

The original ZIP was extracted into a new folder and replayed before changes. The updated release was tested from another fresh extraction. All test rooms used separate save folders from the presenter's laptop preview.

| Check | Release result |
|---|---|
| Joining with interrupted Wi-Fi | A join dropped before delivery left the seat available for retry. A join committed before its acknowledgement was lost survived a refresh on the same phone. Replacing the phone through the presenter still revoked the previous controller. |
| Presenter briefing and lobby | The briefing stayed open as all four seats filled. The waiting phone removed its offline notice when connectivity returned. A mistyped reset confirmation kept the room intact and explained which code was needed. |
| Decision recovery | A phone that submitted while offline recovered its draft and zero-mistake score. After a submission reached the server but its acknowledgement was dropped, polling displayed the recorded decision once and cleared the obsolete warning. |
| Shipment and rankings | The incoming operator's task header and evidence both identify PRA-118. Wrong final actions at each desk were rejected, including a printer diagnostic. Correct retries cleared the desks. The results display the millisecond precision used to break timing ties. Regenerating the private answer key reproduced the supplied key. |
| Windows browsers | Chrome completed the win and both deadline losses with a host, projector and four phone contexts. The Training phone completed the full case over a real Cloudflare HTTPS tunnel. Decoding the projector screenshot produced the correct public room URL. Edge 158.0.4370.45 also started the default 20-minute game on six sessions. Three samples of its running clocks agreed within one displayed second. |
| Automated checks | Ten logic and HTTP tests passed. The browser rehearsal separately checked all three outcomes, viewport widths, pause and resume, process restart, room reset and phone replacement. |

**Still requires the classroom.** Scanning the projected QR with a physical phone on mobile data, locking and unlocking a real handset, campus firewall and reception, back-row legibility, the physical change of Training operator, and first-time student difficulty. Browser automation checks the operator acknowledgement and the fresh case. A presenter observes who actually holds the shared phone.

The automated rounds use known solutions and compressed clocks. Use a timed first-time rehearsal to choose **Full** or **Core** and tune the duration. The Windows guide includes repeatable logic, HTTP and browser-test commands.
