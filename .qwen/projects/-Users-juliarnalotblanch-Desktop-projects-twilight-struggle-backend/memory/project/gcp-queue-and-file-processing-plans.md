---
name: Cloud Tasks implementation — async email and Discord notifications
description: Cloud Tasks queues for async email/Discord on game submission, daily reminders via Cloud Scheduler with bucket dedup, Gmail 300/day limit, email_log tracking
type: project
category: important_decision
keywords: ["cloud tasks", "async", "email", "discord", "reminders", "email_log", "Cloud Scheduler"]
usage_scenarios: ["Debugging task queue failures", "Adding new async task types", "Modifying reminder logic"]
---

Cloud Tasks implementation completed 2026-11-30.

**Architecture:**
- Two queues: `email-queue` (2 dispatches/sec) and `discord-queue` (5 dispatches/sec)
- `TasksController` at `/tasks/send-email`, `/tasks/notify-discord`, `/tasks/daily-reminders`
- `CloudTaskGuard` validates Bearer token from Cloud Tasks OIDC auth
- `TaskQueueService` wraps `@google-cloud/tasks` client; dry-run mode when GCP_PROJECT_ID/SERVICE_URL not set
- `EmailLogService` tracks every email send (success + failure) in `email_log` table

**Game submission flow:**
- `submitGame()` enqueues Discord sync task + email task (to tournament admin) instead of blocking shrkbot call
- `recreateGame()` enqueues Discord sync or delete task after transaction commits
- `resyncGame()` (manual admin) stays synchronous — admin wants immediate feedback

**Daily reminders:**
- Cloud Scheduler triggers `POST /tasks/daily-reminders` at 9:00 AM UTC
- Queries tournament 359 schedules: `game_results_id IS NULL`, `due_date <= NOW() + 30 days`, both players non-null
- Buckets: 1d (0-1 days), 5d (2-5), 15d (6-15), 30d (16-30)
- Dedup: checks `email_log` for `(game_code, usa_player_id, ussr_player_id, email_type)` before enqueueing
- Gmail limit: 300/day (env `GMAIL_DAILY_SEND_LIMIT`)

**New env vars (prod):** `GCP_PROJECT_ID`, `GCP_REGION`, `GMAIL_DAILY_SEND_LIMIT`, `SERVICE_URL`, `CLOUD_TASKS_SERVICE_ACCOUNT`

**Why:** User needed async notifications to avoid blocking API responses, retry support, and daily reminder automation with Gmail limit enforcement.

**How to apply:** New async tasks go through `TaskQueueService`. Task handlers in `TasksController`. All email sends log to `email_log` via the task handler. Reminder dedup uses `email_log` composite index.
