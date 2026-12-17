# 0025. Open signup: username and password, no invite

- **Status:** Accepted (supersedes the invite-only part of ADR 0016)
- **Date:** 2026-12-17

## Context
ADR 0016 made signup invite-only. After the 0.2.0 release Adir asked for open signup: anyone who reaches the site can create an account with a username and a password, with no invite, code, email or verification.

## Decision
- The `signup` Edge Function no longer requires `invite_code`. Without one it creates the account directly.
- A code is still accepted. A valid code can grant admin or unlock a reserved username; a wrong code is still refused (`invalid_invite`).
- A username held by a live, unused invite (`reserved_username`) stays closed to signups without that invite (`reserved_username`), so the admin name cannot be taken first.
- Abuse limits stay as they were: 10 signup attempts per address per hour, then a one hour lock. GoTrue's public `/signup` stays closed (the ticket trigger), so the function is the only way in.

## Consequences
Anyone can create accounts, so spam accounts are possible; the per-address limit and the free-tier quotas bound the cost. The invite code tables and the admin-invites function stay for admin grants and later use. Reversal: make the code required again in the function.
