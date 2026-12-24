# KipKul Staff PWA — Setup Guide

This guide sets up the **KipKul Staff** app for KipKul Sdn Bhd.

There are two ways to run it:

- **Part 0 — Local run (no Google account needed):** runs the whole app on this computer at `http://localhost:8080`. Best for trying the app right now.
- **Parts A, B and C — Online setup:** data lives in a Google Sheet (through Apps Script), receipt photos live in a Google Drive folder, and the app files are hosted on an **HTTPS** web host so staff can use it on phones.

> **About Google accounts:** Google Sheets, Google Drive and Google Apps Script normally work with a free personal Google account. Google Workspace is **not** required. If your account shows a different error, note the exact message — and remember you can always test locally with Part 0 first.

> **What is in the app (Phase 2):**
> - **Login** with Staff ID + PIN, roles **Staff / Manager / Admin**.
> - **Home** — today's attendance status, own pending items, HR approval queue (personal claims, petty cash ledgers, leave).
> - **Attendance** — Clock In / Clock Out with server time + GPS, and the **monthly OT Claim form** (record only, no approval).
> - **Claims** — shared **petty cash ledger** per work area/site + month, **personal expense claims**, HR review, and the monthly **receipt folder**.
> - **Leave** — leave request form, HR approval with pay mode **Balance** or **Unpaid**, leave balances.
> - **Printable / PDF forms** — OT Claim, Leave Request, personal claims list, and the monthly petty cash & claims handout.
> - **Settings** — language (English / Bahasa Melayu), staff management (Admin), PIN change.

---

## What you need

**For the local run (Part 0):**

- A computer with **Node.js 18 or newer** (free from <https://nodejs.org>) and a web browser.
- No Google account, Workspace subscription or internet connection is needed after Node.js is installed.

**For the online setup (Parts A–C):**

- A Google account (for the Google Sheet, Google Drive and Apps Script).
- A computer with a web browser.
- A place to host the app files over **HTTPS** (for example GitHub Pages or Netlify).
- A phone with location/GPS for real attendance testing. **Phone browsers only share GPS on HTTPS pages** (localhost on a computer also works).

---

## Part 0 — Quick local run (no Google account needed)

`server.js` runs the **real `Code.gs` backend** on this computer. It replaces Google Sheets with a local data file and Google Drive with a local folder, so login, roles, attendance, GPS capture, overtime claims, petty cash, personal claims, receipts, leave and staff management all work without any Google setup.

### 0.1 Install Node.js (once)

1. Go to <https://nodejs.org> and install the **LTS** version of Node.js.
2. Open a new PowerShell window and check:

   ```powershell
   node --version
   ```

   You should see a version number such as `v22.x.x`. If PowerShell says `node` is not recognised, close and reopen PowerShell after installing, or reinstall Node.js with the default options.

### 0.2 Start the local server

In PowerShell:

```powershell
cd C:\Users\Ayzex\Documents\my-app
node server.js
```

You should see:

```text
KipKul local server is running
  Open in your browser:  http://localhost:8080
  Local data file:       C:\Users\Ayzex\Documents\my-app\local-data\kipkul-data.json  (new file)
  First-time login:      ADMIN / 123456
  Change this PIN after logging in: Settings > Staff management.

  Press Ctrl+C to stop. Changes are saved automatically after every request.
```

Keep that PowerShell window open while you use the app. Press `Ctrl+C` in it to stop the server.

**Optional settings (PowerShell, for that window only):**

| Setting | What it does | Example |
| --- | --- | --- |
| `PORT` | Port to listen on (default `8080`). | `$env:PORT = 8081` |
| `HOST` | Address to bind to (default `127.0.0.1` — this PC only). | `$env:HOST = '0.0.0.0'` |
| `KIPKUL_DATA_FILE` | Store the data file (and its `receipts` folder) somewhere else. | `$env:KIPKUL_DATA_FILE = 'D:\kipkul-data\kipkul-data.json'` |
| `KIPKUL_DEBUG` | Set `1` to answer `GET /debug/state` with the raw local tables (for automated tests only). | `$env:KIPKUL_DEBUG = '1'` |

Example on another port:

```powershell
$env:PORT = 8081
node server.js
```

Then open <http://localhost:8081>.

### 0.3 Open the app and log in

1. Open <http://localhost:8080> in Chrome or Edge.
2. Log in with **`ADMIN` / `123456`**.
3. Go to **Settings → Staff management → ADMIN** and change the PIN straight away.
4. Add a Manager and a Staff test account under **Settings → Staff management** if you want to try approvals and staff isolation (set their Annual / Medical leave balances there too, for example 8 and 6).
5. When you tap Clock In / Clock Out, allow location access in the browser. On `localhost` the computer's browser location works without HTTPS.

### 0.4 Local data, receipts, stopping and resetting

- **Where data is saved:** `local-data\kipkul-data.json` inside the app folder. It is created automatically on the first start and saved after every change (staff, logins, attendance, OT claims, petty cash, claims, leave).
- **Where receipt photos are saved:** `local-data\receipts\...` — real JPG/PNG/WebP image files in folders by month / work area or staff member, for example:

  ```text
  local-data\receipts\2026-12\Petty Cash\Site A\RCP-xxxx - expense-1.jpg
  local-data\receipts\2026-12\Personal Claims\S001\RCP-yyyy - parking.jpg
  ```

  Receipt picture data is **not** stored inside `kipkul-data.json`; only the file name, size and location are recorded there.
- **Stop and restart:** press `Ctrl+C` to stop. Run `node server.js` again from the same folder to continue with the same data and receipts. Existing staff and PINs are kept; `CONFIG.SETUP_ADMIN` is only used when there is no active Admin yet.
- **Reset to a fresh start:** stop the server, delete the whole `local-data` folder (this removes both the data file and receipt files), then run `node server.js` again. The default Admin **`ADMIN` / `123456`** is recreated and all local test data is removed.
- **Back up:** while the server is stopped, copy the whole `local-data` folder (both `kipkul-data.json` **and** `receipts`) somewhere safe. To restore, copy it back into the app folder.
- **Changing `Code.gs` locally:** stop the server, save your changes to `Code.gs`, then run `node server.js` again. The local server loads `Code.gs` fresh each time it starts.
- **Privacy:** keep the `local-data` folder private. It holds staff records, PIN/session hashes (PINs and session tokens are not stored in plain text) and receipt photos. Do not upload it when hosting the online version.

> **Local run limits:** local mode is for trying and testing the app on one computer. Data stays on that computer and is not shared with phones or other staff. Real phone GPS needs the online HTTPS setup in Parts A–C — opening `http://<your-pc-ip>:8080` on a phone will not receive GPS.

---

## Part A — Set up the Google Sheet + Drive backend (online setup)

### A1. Create the Google Sheet

1. Go to <https://sheets.new> to create a blank Google Sheet.
2. Rename it to **KipKul Staff Data**.
3. Optional but recommended: **File → Settings → Time zone → (GMT+08:00) Kuala Lumpur**. (The backend always uses Malaysia time; this keeps the Sheet's own dates in the same time zone.)

### A2. Open Apps Script

1. In the Sheet, click **Extensions → Apps Script**.
2. A new Apps Script project opens with a default `Code.gs` file containing a small `myFunction`.
3. Delete everything in that file.
4. Open `Code.gs` from the KipKul app folder, copy all of it, and paste it into the editor.
5. Rename the project (top left) to **KipKul API**.

### A3. Set the first Admin account

Near the top of `Code.gs`, find:

```javascript
SETUP_ADMIN: {
  staffId: 'ADMIN',
  name: 'Administrator',
  pin: '123456'
}
```

Change `staffId`, `name` and `pin` to the first Admin login you want. The PIN must be **4 to 8 digits**.

- These values are only used the **first time** `setup()` runs, when no active Admin exists yet.
- You can change the Admin's name, PIN and leave balances later in the app under **Settings → Staff management**.
- Even if you forget to change them now, change the PIN right after the first login.

> Receipt photos are saved in **Google Drive** in a folder called **KipKul Receipts** (created automatically). `const CONFIG.RECEIPT_ROOT_FOLDER` near the top of `Code.gs` is the folder name if you want to change it. Receipts are kept out of the Sheet itself; the Sheet's `Receipts` tab only stores the file name, size, month, work area/staff and the Drive file ID.

### A4. Save and run `setup()`

1. Click the **Save** icon (or press `Ctrl+S`).
2. In the function dropdown above the code (it usually shows `myFunction`), choose **`setup`**.
3. Click **Run**.
4. Google asks for authorisation:
   - Click **Review permissions** and choose your Google account.
   - If you see **"Google hasn't verified this app"**, click **Advanced → Go to KipKul API (unsafe)**. This warning appears because the script belongs to you and is not published to Google's app store. Allow the requested access (Google Sheets and Google Drive — Drive is used to store receipt photos).
5. Look at the **Execution log** pane at the bottom. You should see a line like:

   ```text
   KipKul setup complete: {"spreadsheetId":"...","sheets":["Staff","Sessions","Attendance","OTClaims","OTEntries","PettyCashLedgers","PettyCashEntries","Claims","Receipts","Leave"],"adminStaffId":"ADMIN","adminCreated":true}
   ```

6. Go back to the Google Sheet tab. You should now see these tabs: **Staff**, **Sessions**, **Attendance**, **OTClaims**, **OTEntries**, **PettyCashLedgers**, **PettyCashEntries**, **Claims**, **Receipts**, **Leave**.

If you run `setup()` again later, it is safe: it never deletes existing data, keeps the new tabs in place, and will not recreate the Admin if an active Admin already exists. (If a tab is missing when the app needs it, the backend creates it automatically on the next request.)

### A5. Deploy the API as a Web app

1. In the Apps Script editor, click **Deploy → New deployment**.
2. Click the **gear icon** next to "Select type" and choose **Web app**.
3. Fill in:
   - **Description:** `KipKul API v0.2.0`
   - **Execute as:** **Me** (your Google account)
   - **Who has access:** **Anyone**
4. Click **Deploy**. Authorise again if asked.
5. Copy the **Web app URL**. It ends with `/exec` and looks like:

   ```text
   https://script.google.com/macros/s/AKfycb.../exec
   ```

   Keep this URL private — it is the address of your API.

**Why "Anyone"?** Staff do not need Google accounts to use the app, so the Web app must be reachable without a Google sign-in. The API itself is still protected: every action except login and a simple health check requires a valid 64-character session token, and the server checks the staff member's role and active status on every request. Receipt photos are only returned to the owner or to a Manager/Admin.

### A6. Check that the API is live

Open the Web app URL (`.../exec`) in a browser. You should see a small JSON reply like:

```json
{"ok":true,"service":"KipKul API","phase":"login-attendance-claims-leave","serverNow":"2026-01-01T00:00:00.000Z"}
```

If you see a Google sign-in page or an error instead, check that **Who has access** is **Anyone** and deploy again.

### A7. When you change `Code.gs` later

Every time you edit `Code.gs`:

1. Save the project.
2. Click **Deploy → Manage deployments**.
3. Click the **pencil (Edit)** icon on your Web app deployment.
4. Make sure **Version** is set to **New version**.
5. Click **Deploy**.

The Web app URL stays the same. You do not need to rerun `setup()` for an existing Sheet — new sheet tabs and columns are added automatically the first time they are needed, and existing rows are kept.

> Do not rename the sheet tabs or the column headers inside `Staff`, `Sessions`, `Attendance`, `OTClaims`, `OTEntries`, `PettyCashLedgers`, `PettyCashEntries`, `Claims`, `Receipts` and `Leave`. Do not rename the header row of any tab. The backend depends on them. You can view the data directly in the Sheet at any time.

---

## Part B — Put the app files online

### B1. Set your API URL in `app.js`

Open `app.js` and find the line near the top:

```javascript
const API_URL = 'PASTE_YOUR_APPS_SCRIPT_WEB_APP_URL_HERE';
```

Replace the placeholder with your Web app URL from step A5, keeping the quotes:

```javascript
const API_URL = 'https://script.google.com/macros/s/AKfycb.../exec';
```

The URL must start with `https://` and end with `/exec`. Do not use the `/dev` URL from the Apps Script editor. (Do **not** change the placeholder in the copy used for Part 0 — `server.js` fills the API link in automatically when it serves `app.js`, so one `app.js` can serve both modes. If you paste your real URL into the copy you upload online, that is the one the local server would also use — keep a clean copy with the placeholder for local runs, or keep a separate online copy.)

### B2. Host the files

Upload the app files so that `index.html` is at the top level. Only these files are needed online:

```text
index.html
app.js
style.css
manifest.json
sw.js
logo.png
icons/favicon.png
icons/apple-touch-icon.png
icons/icon-192.png
icons/icon-512.png
icons/icon-maskable-512.png
```

Do **not** upload `local-data` — it is only for the Part 0 local run and contains your local test records and receipt photos. `Code.gs`, `server.js` and this `SETUP.md` are not needed online either (keeping `Code.gs` and `SETUP.md` is harmless, but never upload `local-data`).

Choose one option:

- **Netlify Drop (quickest):** go to <https://app.netlify.com/drop> and drag the KipKul app folder into the page. If you have used the local run, first move the `local-data` folder out of the folder you are uploading (or upload a copy that does not include it). Netlify gives you an HTTPS link you can open on phones. Create a free account if you want to keep and update the site.
- **GitHub Pages:** create a repository, upload the app files, then go to **Settings → Pages** and publish from the `main` branch root. Use the `https://<name>.github.io/<repo>/` link.
- **Your own hosting:** upload the files into any HTTPS web folder.

> After uploading, wait for the host to finish deploying, then open the HTTPS link. If you change `app.js` or `style.css` later, upload it again.
>
> **Updating app files and caching:** the service worker always tries the network first, so a corrected file normally appears on the next reload. If an old version still appears on a phone, close and reopen the installed app, or increase the version number in `CACHE_NAME` inside `sw.js` and upload it again.

### B3. Quick desktop test against the online backend (optional)

If you have already set up the Google Sheet backend and just want to check the app on your computer before uploading it, you can serve the folder locally:

```powershell
cd C:\Users\Ayzex\Documents\my-app
python -m http.server 8000
```

Then open <http://localhost:8000> in Chrome or Edge. In the browser, allow location access when asked. For this local test, the browser's own location works and no HTTPS is needed (localhost is treated as a secure page). Remember that `app.js` must still contain your real `/exec` URL from step B1 — this is different from Part 0, which runs without any Google setup.

---

## Part C — First login and set up staff

These steps apply to both the local run (Part 0) and the online setup.

### C1. Log in as Admin

1. Open the app: <http://localhost:8080> for the local run, or your HTTPS link for the online setup.
2. Enter the Staff ID and PIN from `SETUP_ADMIN` (default: `ADMIN` / `123456`).
3. You land on the **Home** tab. The top bar shows your role, **Admin**.

If you are using the online setup and the API URL has not been set, a yellow warning appears on the login screen and sign-in will not work. See **Troubleshooting**. In the local run the API link is filled in automatically.

### C2. Change the Admin PIN

1. Tap the **gear (Settings)** button at the top right.
2. Under **Staff management**, tap **ADMIN**.
3. Enter a new PIN (4–8 digits) in the **PIN** box. Leave it blank to keep the current PIN.
4. Set the Admin's leave balances if needed.
5. Tap **Save staff**.

When you reset your own PIN, your current session stays logged in and other sessions for your account are signed out. Use the new PIN the next time you log in.

### C3. Add staff

In **Settings → Staff management**, tap **Add staff** and fill in:

| Field | Notes |
| --- | --- |
| **Staff ID** | 2–20 characters: letters, numbers, `.`, `_` or `-`. Saved in capitals. Cannot be changed later. |
| **Full name** | 2–80 characters. |
| **Role** | **Staff**, **Manager** or **Admin** (see below). |
| **PIN** | 4–8 digits. The staff member needs this to log in. |
| **Account active** | Shown when editing. Turn off to block login immediately. |
| **Leave balances (days)** | Annual, Medical, Emergency, Unpaid. 0–365 days, halves allowed. |

Tap **Save staff**. The list shows each person's role, status and leave balances. Tap a row to edit it.

**What each role can do in Phase 2:**

| Role | Can do |
| --- | --- |
| **Staff** | Log in; clock in/out with GPS; fill in their **monthly OT Claim** (add/edit/delete entries, submit, reopen, print); open their own **petty cash ledger** for a work area/site and add entries with receipt photos, submit it to HR; create **personal expense claims** with receipts and submit them by month; **apply for leave**, cancel their own leave while it is still waiting for HR, and see their Annual / Medical balances; print their own forms. Sees only their own records. |
| **Manager** | Everything Staff can do, plus **HR actions**: approve or reject personal claims with a comment; mark petty cash ledgers as received (or reopen them); record leave requests (Approve / Reject, with pay mode **Balance** or **Unpaid**); view team OT claims for the month (read-only) and print them; open the monthly **receipt folder** and print the monthly petty cash & claims handout. |
| **Admin** | Everything Manager can do, plus **Settings → Staff management** (add/edit staff, reset PINs, disable accounts, set leave balances). |

Rules enforced by the server:

- A Manager/Admin **cannot approve or reject their own** personal claim or leave request.
- An Admin **cannot disable themselves** or remove their own Admin role.
- The **last active Admin** cannot be disabled or demoted.
- Disabling a staff member or resetting their PIN (someone else's) **signs them out everywhere**.
- "Leave blank to keep PIN" — leaving the PIN box empty while editing keeps the current PIN.
- **OT claims have no approval step.** They are a monthly record: once submitted they lock, and the staff member can reopen their own claim to edit it. HR/Manager/Admin can only view and print them.
- **OT, petty cash and personal claims stop all editing for the month's entries once submitted** — a submitted OT claim or petty cash ledger is locked (the staff member can reopen an OT claim; for petty cash only HR can reopen a submitted/closed ledger). Personal claims can be edited/deleted only while they are **Drafts**; after the month is submitted only HR can approve or reject them.
- **Petty cash** is one shared ledger per work area/site per month. Cash-in entries (float / top-up) need no receipt; expense entries (cash out) **require a receipt photo**. Opening a ledger, adding entries and submitting it can be done by the staff working on that site; HR marks it **Received by HR** (closed) or **Reopens** it.
- **Receipt photos are required** for petty cash expenses and for every personal claim. The phone/browser resizes and compresses the photo before upload; the server accepts only JPG, PNG or WebP (checked by file content) up to **2 MB** per image after compression.
- **Leave balances**: Annual and Medical leave use balances. When HR approves Annual or Medical leave, HR chooses **Deduct from balance** (the number of days is subtracted from the staff member's Annual or Medical balance) or **Mark as Unpaid** (pay is deducted, **no** balance is used). If the balance is too small, the Balance option is disabled and HR must record it as **Unpaid**. Personal, Maternity/Paternity and Others never touch Annual or Medical balances. A staff request alone never deducts anything; balances change only when HR records the leave.
- **Leave overlaps**: a staff member cannot submit a new leave request that overlaps their own request that is still Waiting for HR or Approved (cancelled and rejected requests do not block dates).
- **Staff isolation**: a Staff account never sees another staff member's attendance, OT, claims, receipts or leave.

### C4. Test checklist

Use at least one Admin, one Manager and one Staff test account.

1. **Login errors:** wrong PIN shows "Staff ID or PIN is incorrect." A disabled account shows the disabled message and cannot log in.
2. **Clock In:** open **Attendance → Clock In**. Allow location access. Enter a job/site name, check the location panel says "Location captured", then confirm. The record is saved with **server time** and GPS.
3. **Clock Out:** while a shift is open, Clock In is disabled and Clock Out is enabled. Tap Clock Out, the job name is pre-filled and can be edited, confirm. Worked time appears on the day summary.
4. **Location blocked:** if location permission is denied, the sheet explains what to do and the confirm button stays disabled until Retry succeeds.
5. **OT Claim (monthly, record only):**
   - On the Attendance tab, find **Overtime claim** for the month. Tap **Add OT entry**, pick the date, day type (**Normal (Sun–Thu) / Rest (Fri–Sat) / Public**), start and end time (overnight entries such as 22:00 → 01:00 are allowed), work area/department and remarks. Hours are calculated automatically and shown per category.
   - Add at least two entries on different day types. Check the totals for Normal, Rest, Public and Total.
   - Edit and delete an entry while the claim is still a Draft. Switch months with the arrows to see other months.
   - Tap **Print OT Claim** to open the printable form; tap **Print / Save PDF** and choose **Save as PDF** (A4).
   - Tap **Submit claim to HR** and confirm. The claim locks (no add/edit/delete) and shows **Waiting for HR**. Tap **Reopen for editing** to unlock it again.
   - Log in as Manager/Admin: the Attendance tab shows **Team OT claims** for the month. Tap **View claim** to see the staff member's entries read-only and print them. There is no Approve/Reject for OT.
6. **Petty cash ledger:**
   - Staff: **Claims → Petty cash → New petty cash ledger**, enter the work area/site (for example `Site A`) and tap **Open ledger**. One ledger per area per month.
   - Tap **Add entry**. The first entry defaults to **Cash in** for the float (no receipt needed); the running balance increases. On later entries the form defaults to **Expense**, where a photo is required — trying to save without one shows "Attach a receipt photo first." Attach or take a receipt photo; it is resized/compressed and shown with its size. Save and check the running balance.
   - Use **View receipt** on the entry to see the photo, and **Download** to save it to the phone/computer. Edit or delete entries while the ledger is Open.
   - Tap **Submit to HR** and confirm. It locks and shows **Waiting for HR**.
   - Manager/Admin: Home shows the submitted ledger; tap **Open petty cash ledger** or open **Claims → Petty cash**, then **Mark received by HR** (the ledger closes and shows **Received by HR**) or **Reopen ledger** for corrections (confirm, then the ledger is Open again; the staff member or HR can add entries and submit it again). Reopen is HR-only.
7. **Personal expense claims:**
   - Staff: **Claims → My claims → New claim**, choose a category (**Mileage, Parking, Toll, Material, Meal, Others**), date, description, amount and attach the receipt photo. Saving without a photo is blocked.
   - Save as Draft, then edit or delete drafts. Use **Submit drafts to HR** to send all drafts of the month to HR together (confirm the count, total and month); submitted claims lock and show **Waiting for HR**.
   - Manager/Admin: Home lists waiting claims, and **Claims → Review** has the queue. Tap **Approve** or **Reject** on the claim, review its details (receipt on file, staff, date, category, description, amount), add an optional comment, then tap **Confirm approval** or **Confirm rejection**. It moves to history with the status and comment visible to the staff member.
8. **Receipt folder (monthly):**
   - Manager/Admin: **Claims → Receipts** shows the month's receipts grouped by **Petty cash · work area** and **Personal claims · staff member**. Each row has **View receipt** and **Download**.
   - Online these files live in Google Drive under **KipKul Receipts / YYYY-MM / Petty Cash / &lt;area&gt; /** and **KipKul Receipts / YYYY-MM / Personal Claims / &lt;StaffID&gt; /**. Local run: `local-data\receipts\...` in the same month/area/staff layout.
9. **Leave:**
   - Staff: **Leave** shows Annual and Medical balances. Tap **Apply for leave**, choose a type (**Annual, Medical, Personal, Maternity/Paternity, Others**), From and To dates (days count automatically), enter a reason and tap **Send to HR**.
   - Check the balance hint: for Annual/Medical it shows the current balance, and warns when the request is larger than the balance. Submitting alone must **not** change the balances.
   - A second request covering the same dates is refused with a clear message. **Print blank form** prints a blank Leave Request form prefilled with the staff member's name and balances; **Print form** on a leave card prints that request.
   - A staff member can **Cancel request** only on their own request while it is still **Waiting for HR**; a cancelled request shows "Cancelled by staff" and cannot be cancelled again.
   - Manager/Admin: pending leave appears on Home and under **Leave → Waiting for HR to record**. Tap **Reject** or **Record leave** to open the sheet, choose **Approve** or **Reject**, and for Annual/Medical leave choose **Deduct from … balance** or **Mark as Unpaid**. If the balance is too small the Balance option is disabled, "Balance not enough" is shown and the request must be recorded as **Unpaid**. Add a comment and tap **Approve & deduct N day(s)**, **Approve as Unpaid**, **Approve leave** (for Personal / Maternity-Paternity / Others) or **Reject request**.
   - Check the staff member's Annual / Medical balances update by the right amount (or stay unchanged for Unpaid and for Personal/Maternity/Others). Staff see the new status, deduction note and HR comment on their leave card; HR sees all requests under **All leave requests**.
10. **Printable / PDF forms:**
    - **OT Claim** (staff, or HR from **Team OT claims → View claim** using **Print OT Claim**), **Leave Request** (blank, filled, or recorded form using **Print form**), **My expense claims** (from Claims → My claims → **Print my claims**), and **Petty cash & claims monthly handout** (Claims → Petty cash → **Print monthly handout**, HR only).
    - Each opens a preview with **Back** and **Print / Save PDF**. Tapping it opens the browser's print dialog; choose **Save as PDF** (or a printer) — the paper is A4. On a phone, the preview paper scrolls sideways; pinch-zoom or turn the phone sideways to read it, or print/save it.
    - In the print dialog, "Headers and footers" and "Background graphics" are optional — the forms print cleanly either way.
11. **Language:** switch between **English** and **Bahasa Melayu** on the login screen and in **Settings**. The whole app (including buttons, sheets, toasts and printed forms) should change, and the choice is remembered.
12. **Install as an app (phone, online setup only):**
    - **Android Chrome:** menu → **Add to Home screen / Install app**.
    - **iPhone Safari:** Share → **Add to Home Screen**.
    - The KipKul icon appears and the app opens full screen.
13. **Offline check (optional):** turn on airplane mode (online) or stop the local server, then reopen or refresh the app. The app shell loads, but data actions show "Cannot reach the server…" because live data always comes from the backend (Google Sheets / Drive or `server.js`).
14. **Phone layout:** check the app on a phone-sized screen (for example 360 px wide) — nothing should overflow sideways. On a desktop browser the app is centred at a comfortable width.

---

## Troubleshooting

| What you see | What to do |
| --- | --- |
| Local run: `node` is not recognised | Install **Node.js LTS** from <https://nodejs.org>, then close and reopen PowerShell and run `node --version` again. |
| Local run: `Port 8080 is already in use` | A local KipKul server may already be running — open <http://localhost:8080>. Otherwise use another port: `$env:PORT = 8081; node server.js` and open <http://localhost:8081>. |
| Local run: `The local data file could not be read` | `local-data\kipkul-data.json` is damaged or unreadable. Keep a copy for inspection, or delete the `local-data` folder to start fresh (this erases local test data and receipts and recreates `ADMIN` / `123456`). |
| Local run: forgot the Admin PIN | In local mode, stop the server, delete the `local-data` folder and start again for a fresh `ADMIN` / `123456`. Online, another Admin can reset the PIN, or see the "Login always says…" row below. |
| Local run: changes are not showing | Make sure the server was restarted after editing `Code.gs` (press `Ctrl+C`, then `node server.js`), and reload the browser page. |
| Apps Script setup fails on a personal Gmail account | Google Workspace is not required for Google Sheets, Google Drive or Apps Script; a free personal Google account normally works. Note the exact error message (for example at which step it appears) to troubleshoot it. You can use **Part 0** in the meantime. |
| Yellow warning on login: "The API link is not set…" | Online setup: paste your `/exec` URL into `API_URL` at the top of `app.js`, save, upload again. Use straight quotes and keep the semicolon. (Not needed in the local run.) |
| "Cannot reach the server…" | Online: check internet and open the `/exec` URL directly in a browser tab; if that fails, redeploy the Web app. Local: check the `node server.js` window is still open, then reload. |
| "The server gave an unexpected reply" | Usually the URL is wrong or the Web app is not public. The URL must end in `/exec` (not `/dev`), **Execute as: Me**, **Who has access: Anyone**. Redeploy a new version and try again. |
| Login always says "Staff ID or PIN is incorrect" | Staff IDs are not case-sensitive, but the PIN must match. If you changed `SETUP_ADMIN` after `setup()` had already run, the first Admin still exists with the old Staff ID and PIN (the values you used the first time). Log in with those, or delete that row in the Sheet's `Staff` tab and run `setup()` again to recreate the Admin from `CONFIG.SETUP_ADMIN`. In local mode, the same applies to `local-data`; deleting the `local-data` folder resets it. |
| Google shows "Needs authorisation" / the API returns an HTML sign-in page | Re-run `setup()` and complete authorisation, then deploy again with access **Anyone**. |
| Receipt photo is rejected: "Receipt must be a JPG, PNG or WebP image" / "does not match its image type" | Only real JPG, PNG or WebP photos are accepted (not HEIC, PDF, screenshots saved in other formats, or renamed files). Take the photo again with the phone camera or export it as JPG, then attach it. |
| Receipt photo is rejected as too large | The app resizes and compresses photos before upload; a photo still over **2 MB** after compression is refused. A very large or unusually noisy image may need retaking, or crop it first. |
| Receipt photo upload fails online | Make sure the Apps Script project was authorised for **Google Drive** (re-run `setup()` and allow access) and that the deployment is a **new version** of `Code.gs`. Check the Drive folder **KipKul Receipts** exists and is not full. |
| Receipt photo upload fails (local run) | Check the `local-data\receipts` folder can be written (not read-only, disk not full) and restart the server after any change. |
| "This is more than your current … balance. HR may mark it as Unpaid" | The request is for more days than the staff member has left. HR can still approve it, but only as **Unpaid** (pay deducted, no balance used) — the Balance option is disabled. |
| Leave cannot be approved with Balance | The staff member's remaining Annual or Medical balance is less than the days requested. Choose **Mark as Unpaid** instead, or reject the request. |
| Cannot cancel a leave request | Only your own request that is still **Waiting for HR** can be cancelled. Approved or rejected leave cannot be cancelled in the app; ask HR to correct it (or record it again through proper channels). |
| Print preview looks cut off on a phone | The paper is A4 width; the preview scrolls sideways and you can pinch-zoom. Swipe the preview left/right to see the whole form. The print/PDF output itself is full A4. |
| Print / Save PDF has no colours or shading | In the browser print dialog, open **More settings** and enable **Background graphics** (optional — the forms are still readable without it). |
| Print / Save PDF creates extra blank pages | Make sure the paper size in the print dialog is **A4** and margins are **Default** (the app already sets A4 and 12 mm margins). |
| Changes to `Code.gs` do nothing | Online: deploy a **new version** (Deploy → Manage deployments → Edit → Version: New version → Deploy). Local: stop the server and run `node server.js` again. |
| Changes to `app.js` / `style.css` do not show on a phone | Close and reopen the app, pull to refresh, or clear the site data. Increase `CACHE_NAME` in `sw.js` when you release an update. |
| Location error on a phone | Phone browsers only give GPS on **HTTPS** pages. Open the app from your HTTPS link (not an `http://192.168…` address), allow Location for the site in browser settings, turn on phone Location/GPS, then tap **Retry**. |
| "Your session has ended" | Sessions last 30 days, or end sooner if an Admin disables the account or resets the PIN. Log in again. |
| Sheet tabs or columns were changed | Restore the exact tab names `Staff`, `Sessions`, `Attendance`, `OTClaims`, `OTEntries`, `PettyCashLedgers`, `PettyCashEntries`, `Claims`, `Receipts`, `Leave` and the column headers from `Code.gs` (`SHEETS`). Easiest: run `setup()` again — it recreates missing tabs and restores the header rows without touching data rows. |

---

## Day-to-day notes

- **Where data lives (online):** in the Google Sheet — you can read or export it directly. Receipt photos live in **Google Drive** in the **KipKul Receipts** folder (month / work area or staff). The Sheet's `Receipts` tab links each receipt to its Drive file. **Local run:** `local-data\kipkul-data.json` plus the receipt image files in `local-data\receipts\...` inside the app folder. Avoid editing `PinHash`, `PinSalt`, `TokenHash` or `Sessions` values by hand.
- **Do not share the Admin PIN.** Give each person their own Staff ID.
- **Backups (online):** use **File → Make a copy** of the Google Sheet occasionally; keep a copy of the **KipKul Receipts** folder in Drive too (or download it), because Sheet copies do not include Drive files. **Local run:** while the server is stopped, copy the whole `local-data` folder.
- **Resetting a month (online):** there is no one-tap month reset. Delete or correct the relevant rows in the Sheet (`OTClaims`, `OTEntries`, `PettyCashLedgers`, `PettyCashEntries`, `Claims`, `Leave`) with care — balances in `Staff` only change when HR records leave. Local run: stop the server and delete `local-data` for a completely fresh start.
- **Leftover test data:** online, use a test Staff ID and clear its rows (or start with a fresh copy of the Sheet). Local run: deleting `local-data` removes everything, including staff, PINs and receipts.
- **Local run is not shared:** data stays on that one computer. For phones, multiple staff and real GPS, use the online setup (Parts A–C).
- **Receipt privacy:** receipt photos may contain personal or payment details. Keep the Sheet and the Drive folder private to the company; do not share the Web app link publicly. The API only serves a receipt to its owner or to a Manager/Admin.

---

## File reference

| File | Purpose |
| --- | --- |
| `index.html` | App page, login screen, icon sprite, printable-form root. |
| `style.css` | All styling (teal theme, 360px phone to 480px desktop layout) and the `@media print` / A4 rules for printable forms. |
| `app.js` | App logic: login, views, clock in/out with GPS, monthly OT claim, petty cash, personal claims, receipts, leave, staff management, printable/PDF views. **Put your API URL here for the online setup.** |
| `Code.gs` | Backend logic: Google Apps Script for the online setup (Sheets + Drive); also run locally by `server.js`. |
| `server.js` | Local run server: runs `Code.gs` on this computer with no Google account, storing data in `local-data`. Start with `node server.js`. Not needed for the online setup. |
| `local-data/` | Created automatically by `server.js`: `kipkul-data.json` (data) and `receipts/` (receipt photos). Keep private and never upload it when hosting online. |
| `manifest.json` | PWA install information (name, colours, icons). |
| `sw.js` | Service worker: caches the app shell; never caches API data. |
| `logo.png`, `icons/` | App logo and icons. |
| `SETUP.md` | This guide. |

---

## Printable form reference (for the record)

All four forms are plain HTML printed by the browser (`window.print()`), with no external PDF library.

| Form | Where to open it | What it contains |
| --- | --- | --- |
| **Overtime Claim Form** | Attendance → OT claim → **Print OT Claim** (staff for own claim; HR from **Team OT claims → View claim**) | Header, Employee Name, Staff ID, Work Area / Department, Month / Year; table of Date / Day / Start / End / Hours / Normal Day (Sun–Thu) / Rest Day (Fri–Sat) / Public Day / Remarks with the day ticked on each row (padded to 10 rows); total and hours breakdown by category; "Record only — no approval required" note; Applicant's signature and Verified by (HR). |
| **Leave Request Form** | Leave → **Print blank form**, or **Print form** on any leave card | Employee Name, Staff ID, the 5 leave types (tick one), From / To / Total days, Reason, current Annual and Medical balances, **For HR Use** box (Approved / Rejected, Balance deducted text, Marked Unpaid, No leave balance used, Recorded by (HR), Date, HR comment), status note while waiting for HR or if cancelled, signature. |
| **My Expense Claims** | Claims → My claims → print button | Employee Name, Staff ID, month; table of Date / Category / Description / Amount / Status / Receipt; total claimed; signature. |
| **Petty Cash & Claims — Monthly Summary** | Claims → Petty cash → **Print monthly handout** (HR only) | Section A petty cash ledger(s) for the month with entries, running balances and total row; Section B personal expense claims for the month with total claimed; summary box (total cash in, expenses, closing balance, total claimed, count of claims / receipts on file / claimed); Prepared by (HR) / Received by / Date signatures. |
