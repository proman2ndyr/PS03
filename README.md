# TechFiesta ’27 · Judge evaluation

[Illustrated setup and diagrams](docs/Runbook.pdf) · [Open the offline tour](docs/Demo.html) · [API and integration](docs/API.md) · [Editable diagrams](docs/DIAGRAMS.md)

## Run the project in VS Code

1. Right-click the ZIP in Windows and choose **Extract All**. In VS Code select **File → Open Folder** and choose **TechFiesta-PS03**. Check that server.js and package.json are directly visible in the Explorer.
2. Install [Node.js 24](https://nodejs.org/en/download) if needed. Close and reopen VS Code after installing.
3. Choose **Terminal → New Terminal** in the project folder and run these two commands.

```powershell
node -v
node server.js
```

4. Open [http://127.0.0.1:3003](http://127.0.0.1:3003). Keep the terminal open. Stop the server with Ctrl+C. Double-clicking START-WINDOWS.bat is an alternative. No npm install, external database, .env file or VS Code Live Server is required for local use.
5. Choose your role. Click **Use demo email → Send verification code → Use code → Verify and sign in**. The OTP is created for each request. Sign out between roles or use separate browser profiles.

The three projects are independent. The combined suite already includes the other two modules. It does not require the standalone apps to be running. Each folder uses a different default port, session cookie and SQLite database. Use a fresh folder and database for each version. Do not point these builds at an old PS 01 database.

| Role | Fictional address | Example |
| --- | --- | --- |
| Admin | admin@techfiesta.test | Organizer console |
| Judge | ananya@techfiesta.test | Three assigned teams including CardioFive |
| Judge | vikram@techfiesta.test | Shares BedBridge with Ananya |
| Judge | nikhil@techfiesta.test | Empty dashboard |
| Judge | sana@techfiesta.test | Inactive and denied |

## PS 03 · Score, reopen and export

1. The Online round starts with a frozen five-criterion sample. In **Admin → Rubrics**, switch to Finale to edit a draft. Change a maximum or description, move criteria, turn one off or add a new one. Save draft, then freeze. The current maximum is the sum of active criteria.
2. Sign in as **Judge** and open Evaluations → CardioFive → Start scoring. Review the problem, solution and slides. Enter 18 and 16 for the first two fields and Save draft. Reload or sign out and back in. Resume should show 34/100.
3. Enter 17, 19 and 15 in the remaining fields. The total becomes 85/100. Submit and confirm. Comments are optional and private. Marks accept zero and up to two decimal places within the maximum. The server validates every active criterion and recalculates totals. A locked record is read-only.
4. As **Admin**, check Progress, filter by round, judge, team text, domain or status, and open the record. Reopen it with a reason. The judge can then revise and resubmit. Inspect the audit timeline and export CSV or JSON. See [the PS 4 export contract](docs/EXPORT.md).
5. Create next version copies the frozen criteria into a new draft. Freeze the new version to use it for evaluations started later. Existing drafts, submissions and reopened work retain the earlier rubric. This avoids silently changing past totals.

The fixture includes all assigned pairs in both rounds. Each round has independent eligibility rows. The upstream shortlist should set the correct round_assignments before judging. This project does not select finalists or publish winners.

## Project structure

| Location | Purpose |
| --- | --- |
| server.js, product.js | Entry point, enabled features, port and HTTP routing |
| frontend/ | Responsive HTML, browser JavaScript modules, CSS and locally bundled assets |
| backend/ | Authentication, request validation, domain rules, file authorization, email and application logic |
| migrations/ | Numbered SQLite schema files applied once on startup |
| seed/records.json | 10 fictional judges, 15 teams, members, problems and initial assignments |
| seed/files/ | 14 sample PowerPoints, 56 matching preview images and protected notes |
| var/ | Generated database and SQLite journals. This directory is local to the installation |
| tools/ | Scripted demonstration and offline tour generator |
| docs/ | PDF, PNG diagrams, editable sources, API documentation and measured test logs |
| tests/ | Isolated HTTP tests and concurrency fixture |
| .env.example | Optional configuration template. Keep secrets outside version control |

The palette is in the :root block of frontend/style.css. Restart Node after editing frontend files because the server reads assets on startup. Fonts and icons ship with notices in frontend/assets/.

## Check the website

Open a second terminal in the same folder. These commands use isolated temporary data and simulated delivery.

```powershell
npm.cmd test
node tools/demo.js
node tests/load.js 100
node tests/load.js 1000
```

Use npm test on macOS or Linux. On Windows, npm.cmd avoids PowerShell script-policy issues. The optional load test uses many sockets and can take several minutes. Close other stress tests first. See [automated checks](docs/test-results.txt), [demo output](docs/demo.txt) and [load report](docs/load-results.json). Deliberate failure or quota tests can log expected warnings. Run node tools/demo.js --html to rebuild the guided tour from the original fictional fixture only.

**Recorded run** — 7 automated tests passed. The load client completed 13,000 requests with 0 failures in 52.67 seconds. The slowest wave by 95th percentile was Return to dashboard at 14.21 seconds. This matters for event planning even when all requests succeed.

The synchronized local test used a separate server process, 1,000 unique simulated judges, 1,000 HTTP sockets and 1,000 additional event streams. It checked response content or status at each step. The fixture assigned the same three teams to every load-test judge. This is a burst workload on Linux x64 with Node.js 24.24.0, simulated mail and a local database. It excludes browser rendering, real provider traffic, public networking and sustained event-day use. No production guarantee follows from these results. The Windows launcher and Docker image were not executed here.

## Initialization, reset and live settings

The first run applies SQL files in order. To run these steps manually, use node server.js --migrate and then node server.js --seed against an empty database. Existing judges or teams cause the seed to be skipped. To reset a demo while preserving the previous database, stop Node, copy .env.example to .env if needed, change DB_PATH to a fresh file such as ./var/demo-2.sqlite and restart. Change PORT in the same file if your preferred port is busy. If you see a blank screen, verify the terminal stays open and check /api/health on the local origin. Do not open frontend/index.html directly.

Never expose demo mode publicly or store real data there. For a separate live test, set DEMO_MODE=false, SEED_ON_START=false, a fresh DB_PATH, trusted FILE_ROOT, ADMIN_EMAIL, APP_ORIGIN with HTTPS and no trailing slash, RESEND_API_KEY, MAIL_FROM and a private APP_SECRET. Generate the latter locally with the command below and store it privately. Set MAIL_DAILY_LIMIT to match your provider allowance. The default is 3,000 attempts per UTC day including OTPs. Failed attempts consume quota. Keep capacity in reserve for login. Quota failures require retry after reset.

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Use an HTTPS proxy and a single Node process with a persistent SQLite volume. Keep the private file root outside the public frontend. Configure unbuffered server-sent events and a proxy timeout above 20 seconds. Use per-client limits at the proxy. The server sees the proxy peer and applies a shared rate limit of 1,500 code requests per minute and six per email per ten minutes. Test real file sizes, quotas, network latency, disk backups and recovery before use. For multiple instances, move the transactions to a shared database, broadcast changes through a broker and centralize throttling and private storage. A Dockerfile is provided as a starting point for a live environment.
