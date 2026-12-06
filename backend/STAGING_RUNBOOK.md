# SHFFL staging runbook

## Preflight

1. Copy `.env.example` to `.env` outside source control.
2. Configure MySQL, SMTP, Google OAuth, LiveKit and S3-compatible storage.
3. Set `APP_ENV=staging` and `SHUFFL_REQUIRE_MYSQL=1`.
4. Set real staging frontend origins in `CORS_ALLOWED_ORIGINS`.
5. Run `python -m alembic upgrade head` from `backend/`.
6. Run `python -c "from backend.app.main import readiness; print(readiness())"` from the repository root.

## Verification

- Readiness must report `status=ready`.
- The database revision must be `0010_room_runtime` or newer.
- Password registration must send a verification email.
- Room-art upload must return a signed storage URL.
- LiveKit token creation must succeed for an active room member.
- Raw latitude/longitude must not appear in any trajectory response.
- Run backend and mobile automated tests before promoting the build.

## Backup and rollback

- Take a MySQL dump before every migration.
- Store the migration revision with the dump metadata.
- Roll application code back first if the new release is unhealthy.
- Do not downgrade migrations destructively; the runtime migrations retain
  schedule, media, art and call records for compatibility.
- Restore the dump only after confirming the target schema and application
  version are compatible.

## Required incident signals

Monitor readiness failures, SMTP failures, media upload failures, LiveKit token
failures, room join-request failures and WebSocket disconnect rates. Logs must
include request IDs but must never include passwords, tokens, raw GPS or signed
storage URLs.
