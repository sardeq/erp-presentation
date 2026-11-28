# Run Save the Company on Windows

The laptop runs one Node server on loopback port 4173. All art, gameplay and QR generation are included. For same-Wi-Fi play see START HERE.txt. For the existing Render service see HOSTING.md. The tunnel instructions below are an optional laptop setup. Students need a browser.

## 1. Set up the laptop once

If you use the supplied project folder directly, open PowerShell in that folder and skip extraction. If you downloaded the ZIP to Downloads, run the following in PowerShell.

```powershell
Expand-Archive -LiteralPath "$env:USERPROFILE\Downloads\Save-the-Company-HTU.zip" -DestinationPath "$env:USERPROFILE\Documents\ERP-Classroom-Edition"
Set-Location -LiteralPath "$env:USERPROFILE\Documents\ERP-Classroom-Edition\Save the Company"
```

Check Node. Version 22 or later works. The game was rehearsed on Windows with Node 24.

```powershell
node --version
```

If Node is missing or older, install the LTS version, reopen PowerShell and return to the project folder. [Official Node download](https://nodejs.org/en/download/)

```powershell
winget install --exact --id OpenJS.NodeJS.LTS
```

For a 64-bit Windows laptop, download the Cloudflare client into the project folder. This is a one-time step. [Cloudflare Windows downloads](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/)

```powershell
Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile '.\cloudflared.exe'
.\cloudflared.exe version
```

## 2. Rehearse locally

Run these from the project folder. The checks start their own temporary server. The game itself needs no package installation.

```powershell
npm test
node server.mjs
```

Open the **private presenter link** printed in that PowerShell window. It includes a secret after the hash sign. Use **Create room**, choose the gameplay duration, and leave the tunnel field blank for a laptop-only run. Choose **Open projector**.

For a laptop-only rehearsal use four separate browser profiles for the tables. Multiple ordinary tabs in the same profile share a controller. In each profile open `http://127.0.0.1:4173/`, enter the projector room code and choose a different department. For four actual phones, use the same-Wi-Fi instructions in START HERE.txt or the optional tunnel below.

Use **1.5 minutes** to check transitions or **20 minutes** for a first-time student rehearsal. Classroom gives each table eight missions. Its final mission opens immediately. A first mistake on a mission costs the shared clock 30 seconds. For the original timed format, choose Full or Core. Their gate opens at 18 seconds or 4 minutes remaining respectively. **Full case files** gives each department six decisions. **Core case files** gives each four, keeping the verified order, approved stock, clerk print and independent handover tasks.

After rehearsal, select **Reset room…** and type the old code. Reopen the projector from the console to show the new code. Set the live duration to **20 minutes**, choose the desired puzzle load and have all four phones rejoin.

## 3. Start the public session

Keep the Node server running in the first PowerShell window. If it is stopped, run `node server.mjs` from the same project folder. Open a second PowerShell window in that folder and run the tunnel.

```powershell
.\cloudflared.exe tunnel --url http://127.0.0.1:4173
```

Copy the printed **https://…trycloudflare.com** address into **Edit setup → Student address → Save setup**. The projector builds the QR locally from that address and the current room code. The fallback is the displayed public address plus the separately displayed room code. Use **Edit public URL** if the tunnel address changes while playing. A new tunnel normally gets a new hostname. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

**Public tunnel check before class.** Turn Wi-Fi off on a phone and leave mobile data on. Scan the projected QR. Check that the page shows the same room code and the four department seats. Join a rehearsal seat and submit the unscored shelf practice. Check that the presenter sees the phone connected. Check the clock and QR from the back row, then reset the rehearsal. Repeat the scan after opening the live room. A phone on a new tunnel hostname needs to rejoin through the presenter’s replacement flow if it previously held a seat.

## 4. Shut down or recover

Press **Ctrl+C** in the tunnel window to close the public URL. Press **Ctrl+C** in the game-server window to stop the game. To resume later, run `node server.mjs` again from the very same folder. The server restores the room from `local-session/state.json`. A running deadline continues while the laptop is offline. Pause first to preserve remaining time during a planned break. A result already settled remains settled. Reset only when you want a new game.

## Adjust after a first-time playtest

Record when each table becomes ready and which evidence or task caused a long stall. If most tables are waiting well before minute 16, shorten the round in **Edit setup** or deepen the full-mode investigation that they solved quickly. If most need more time, choose **Core case files** or increase the duration. Full and Core reserve the final fifth for dispatch. Classroom lets each table finish as soon as it is ready.

For a content change, stop the server between rounds, edit **scenario.mjs**, regenerate the key, rerun the checks and reset the room before the next group. The server reads the case file on startup. Keep core steps independent of optional steps.

```powershell
node tools/answer-key.mjs
npm test
```

### Optional automated browser rehearsal

The included Playwright script uses six independent Chrome sessions plus a replacement phone and its own temporary room. It plays three short rounds. This command assumes Chrome is installed at its usual 64-bit Windows location. Set `CHROME_BIN` to another Chromium executable if needed. These development tools are optional for class.

```powershell
npm.cmd install --no-save --package-lock=false playwright
node tests/classroom.mjs
node tests/browser.mjs
```
