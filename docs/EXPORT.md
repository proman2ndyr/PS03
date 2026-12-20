# PS 4 results export

An authenticated admin chooses a round in Progress and clicks CSV or JSON. The export covers the entire selected round, independent of on-screen filters. The endpoint is GET /api/scores/export?round=Online&format=json. Replace Online with Finale or json with csv as needed.

JSON schema 1 contains round, expected and submitted. Each expected record contains the external team ID in team and an array of all expected external judge IDs in judges. This includes teams with zero submitted marks if they have assignments. Each submitted record uses the fields below. The CSV has a header and one row per submitted evaluation, with UTF-8 BOM, CRLF, quoted cells and JSON in the last two columns. Use the JSON expected list to identify teams without any submitted scores.

| Field | Meaning |
| --- | --- |
| team, team_name | Stable external team ID and display name |
| judge | External judge ID |
| round | Online or Finale |
| rubric_version | Version number within this round |
| score, max_score | Server-computed points and maximum for that version |
| submitted_at | ISO 8601 timestamp in UTC |
| expected_judges | Array of expected external judge IDs for that team and round |
| marks | Array of criterion name, marks and max_marks |

Only currently assigned, submitted scores are included. Private comments, drafts, reopened and archived records are excluded. Re-export after reopening or assignment changes. Replace a previous round snapshot when importing the new one. Do not add two exports together. Validate unique team, judge and round keys. Reconcile expected judges with submissions before ranking. Keep the version and maximum for comparability. A ranking policy across versions belongs to PS 4.
