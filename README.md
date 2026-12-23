# CGF Client Reports

Internal Meta Ads reporting for CGF Media.

## What it does

- `/reports` active client cards, plus onboarding, paused, churned, and unmatched Meta accounts
- `/c/:slug` full client report with Notion Client HUB context
- `/media-buying` act-now review list and team checklist
- `/accounts` CPL targets and ad-account mapping

Windows use complete days ending yesterday in each account timezone. Instant Form and website leads are counted. Messaging starts are tracked separately and are not leads.

## Data

The app never falls back to sample clients. Every listed ad account comes from Meta. Client HUB is the source of truth for active, onboarding, paused, and churned status.

- `META_ACCESS_TOKEN` enables read-only Meta Marketing API sync
- `NOTION_TOKEN` re-reads Client HUB and the Ad Check-in Tracker on each Notion sync
- `CGF_REPORTS_INGEST_SECRET` protects `POST /api/ingest` for real Meta and Notion snapshots

When `META_ACCESS_TOKEN` is set, the first page load runs a read-only Meta sync and stores campaign and ad insights. `POST /api/sync` refreshes Meta, and Notion when `NOTION_TOKEN` is set. `/api/cron/sync` runs the same sync on the daily schedule when the ingest or cron secret is provided.

CGF Media's own account `act_1384183329435078` is excluded.

Local development uses PGlite. The published app uses its Postgres database. Real client snapshots are stored only in the database, never in this public repository.
