# CGF Client Reports

Internal Meta Ads reporting for CGF Media.

## What it does

- `/reports` client health cards, quick view, and agency totals
- `/c/:slug` full client report with SOP 019 tiers
- `/media-buying` act-now review list and team checklist
- `/accounts` CPL targets, stages, and ad-account mapping

Windows use complete days ending yesterday in each account timezone. Instant Form and website leads are counted. Messaging starts are tracked separately and are not leads.

## Data

Until `META_ACCESS_TOKEN` is set, the app runs on sample data for CGF home-service clients. `POST /api/sync` refreshes sample data, or pulls live Meta accounts when the token is present. `/api/cron/sync` runs the same sync when `CRON_SECRET` is configured.

Local development uses PGlite. The published app uses its Postgres database.
