# Telegram history import

The offline importer reads both local batch configs and the Telegram Desktop
exports under `telegram-import/`. Its default mode is a database dry run; it
does not reset, delete, or overwrite existing records.

```bash
# Review the full import against the database without writing.
pnpm run telegram:import-history --dry-run --no-ai

# Parse exports only; no database access.
pnpm run telegram:import-history --parse-only --no-ai

# Apply after reviewing the dry-run and applying the generated Drizzle migration.
pnpm run telegram:import-history --apply --no-ai

# Apply profiles, memberships, reflections, and attendance only.
# This skips the task importer entirely.
pnpm run telegram:import-history --history-only --apply
```

By default, the command uses `telegram-import/config.json`,
`telegram-import/batch2-config.json`, and `telegram-import/export/`. Override
these with `--batch1-config`, `--batch2-config`, and `--export-root`. Use
`--report <path>` to write a metadata-only review report.

The task importer normalizes the decorative Unicode used in Telegram posts,
stores English page bounds in the existing curriculum-step fields, and stores
Amharic page bounds on that same step when a second range is present. Post
dates are converted to `Africa/Addis_Ababa`. Inspiration quotes, service
messages, short captions, and non-task chatter are excluded.

Gemini fallback is enabled unless `--no-ai` is provided. It is restricted to
uncertain posts from senders who already have a locally confirmed curriculum
task in that pace group. Sender identifiers are redacted; member reflections
and unrelated messages are never submitted.

The history importer also uses Gemini by default for uncertain, non-task posts
that mention a configured book or attendance. It receives the message text but
not the sender id or name. A reflection or group-attendance result is accepted
only when Gemini provides verbatim book and attendance evidence that the
importer can verify; unconfirmed members cannot be classified as group admins.
Accepted member reflections retain their original text. The resulting
attendance summaries are evidence-based estimates, not historical
`daily_progress` records. `--no-ai` disables both AI fallbacks.
Successful AI batches run without a fixed inter-batch pause. Transient API
failures use exponential backoff; invalid structured responses try fallback
models and then split into smaller batches (up to two split levels) before
failing explicitly.

The history sync creates profiles only for observed numeric Telegram user IDs.
It preserves existing Better Auth links, higher roles, and conflicting
memberships. Confirmed task posters receive pace-admin assignments; batch-admin
roles remain manual. Only public, book-matched reflections with explicit
attendance numbers are imported. Their attendance shortfalls are reported as
inferred from available evidence; no synthetic absences or historical
`daily_progress` rows are written.

Both batch records must already exist. Review `db/migrations/` and apply the
generated migration before using `--apply`. The two batch task imports run
sequentially; if a later step fails, rerunning is safe and does not clean or
reset earlier records. Use `--history-only` when task imports have already been
run separately or when task failures should not block profile/reflection sync;
it never invokes either task importer.
