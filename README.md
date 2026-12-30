# CGF Success OS

Daily client success home for CGF Media's CSMs, combined with the Meta ad report.

## What it does

- `/` what needs attention today, clients waiting on a reply, upcoming renewals, and the client list
- `/integrations` the state of every source, with the last error in plain words
- `/executive` company money. Only the emails in `src/lib/roles.ts` or `EXECUTIVE_EMAILS` can open it
- `/reports` active client cards, plus onboarding, paused, churned, and unmatched Meta accounts
- `/c/:slug` full client report with Notion Client HUB context
- `/media-buying` act-now review list and team checklist
- `/accounts` CPL targets and ad-account mapping

Windows use complete days ending yesterday in each account timezone. Instant Form and website leads are counted. Messaging starts are tracked separately and are not leads.

## Data

The app never falls back to sample clients. Every listed ad account comes from Meta. Client HUB is the source of truth for active, onboarding, paused, and churned status.

| Secret | Source |
| --- | --- |
| `META_ACCESS_TOKEN` | Meta Marketing API, read-only |
| `NOTION_TOKEN` | Client HUB, Ad Check-in Tracker, Tasks, Content Flow |
| `FATHOM_API_KEY` | Recent client calls |
| `TWOCHAT_API_KEY` | WhatsApp groups named `CGF \| Client`. Each update makes one paid API call per group |
| `SLACK_BOT_TOKEN` | Daily standup channel |
| `STRIPE_SECRET_KEY` | Recent charges, read-only restricted key |
| `HIGHLEVEL_API_KEY` | Client appointments. Needs an agency-level key |
| `CGF_REPORTS_INGEST_SECRET` | Protects `POST /api/ingest` and `/api/cron/sync` |

### Updates

Pages only read the database. Sources are due after the latest Toronto slot: about 7:00 AM, 12:00 PM, and 5:00 PM. When a signed-in person opens the app and the last success is older than that slot, the browser starts the update in the background. One update runs at a time. Meta is saved account by account, so an update that is cut off continues with the accounts that are left. "Sync Meta" on the ad report updates Meta and Notion right away.

The published app is team-only, so an outside cron cannot open `/api/cron/sync`. A timer inside the server tries the same three slots while the process is awake. If the server is asleep, the next signed-in visit catches up.

`POST /api/ingest` lets an outside sync push the same data with `Authorization: Bearer <CGF_REPORTS_INGEST_SECRET>`.

CGF Media's own account `act_1384183329435078` is excluded.

Local development uses PGlite. The published app uses its Postgres database. Real client snapshots are stored only in the database, never in this public repository.
