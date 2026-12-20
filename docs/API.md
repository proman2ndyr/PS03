# API and upstream integration

Use the same origin as the web app. Send JSON objects on POST with Content-Type application/json and X-Portal set to 1. Keep the session cookie from verification. The app checks the Origin header when supplied. Errors return a JSON error field. The main status codes are 400 for rejected inputs, 401 for expired or missing credentials, 403 for insufficient permissions, 404 for unavailable resources, 409 for conflicts and 429 for throttling.

| Method | Route | Action |
| --- | --- | --- |
| GET | /api/health, /api/me | Check database, identity and enabled modules |
| POST | /api/auth/request | Send role and registered email. The reply contains a challenge ID, wait and expiry |
| POST | /api/auth/verify | Send id and a six-digit code string. The response sets an HttpOnly cookie |
| POST | /api/logout | Send an empty object to revoke the session |
| GET | /api/judge/teams, /api/judge/teams/1 | Current assignments or a scoped team profile |
| GET | /api/judge/files/1, /api/judge/events | Protected attachment or live refresh signal |
| GET | /api/scores/list?round=Online | Scoped progress and expected evaluation records |
| GET | /api/scores/form?round=Online&assignment=1 | Rubric, marks, revision and history for the selected assignment |
| POST | /api/scores/write | Send assignment, round, rubric id, revision, comments, marks with id and value, and action draft or submit. Final submit requires confirm true |
| GET / POST | /api/scores/rubrics?round=Finale and /api/scores/rubric | Read versions, save ordered criteria, freeze a draft or copy a frozen rubric |
| POST | /api/scores/reopen | Admin sends assignment, round, revision and nonempty reason |
| GET | /api/scores/export?round=Online&format=json | Admin JSON or CSV export |
| GET | /api/scores/archive and /api/scores/archived?id=1 | Admin-only history for withdrawn assignment records |

## Event-system handoff

Use the included fixture as the shape of a one-time import, with complete judges, problems, teams and assignments arrays. Prepare a private SEED_PATH outside the web root with approved test records. Run node server.js --seed explicitly against a new empty database. Demo-only seed assignments are trusted and bypass the normal email workflow. Check eligibility and unique judge/team pairs before importing. For ongoing updates implement synchronization keyed on external_judge_id and external_team_id. Preserve internal IDs and remove obsolete access through the application’s assignment rules. Profiles join teams to problems. Only verification flags belong in the portal.

Each team must have one member with role Team lead. Each registered member email must be unique. Use separate judge, member and admin email addresses. Match the exact domains or use DOMAIN_RULES in .env for directional additional compatibility, for example {"Healthcare":["FinTech"]}. Prepare pre-rendered PNG slides in filename order and label files as ppt, preview or file. The portal does not convert uploads. Use regular files with safe unique names and no symlinks. For 10 or more slides, use zero-padded file numbers. Project URLs must be HTTPS.

A session expires in eight hours. OTP codes expire in five minutes, permit five attempts and become invalid after resend. A pending resend waits five seconds locally or 30 seconds in live mode. The live cookie is Secure. The app does not return live codes. Restrict any deployment to HTTPS and keep backup copies, environment files and the database private.

Runnable examples of request bodies, conflict responses and permissions are in tests/ and tools/demo.js. Registration, payments, file uploads, judge editing, shortlisting and result publishing remain upstream.
