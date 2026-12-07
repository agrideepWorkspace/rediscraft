# TicketFlow REST & STOMP API Contract

## Authentication
- `POST /api/v1/auth/register` — Public. Creates `CUSTOMER` account (BCrypt-hashed password).
- `POST /api/v1/auth/login` — Public. Rate-limited (`tf:ratelimit:login:{ip}`). Sets HttpOnly session cookie.
- `POST /api/v1/auth/logout` — Clears session cookie.
- `GET /api/v1/auth/me` — Current authenticated user profile.
- `PATCH /api/v1/auth/me` — Update display name.
- `POST /api/v1/auth/change-password` — Verify current password and update hash.

## Events & Seats
- `GET /api/v1/categories` — Active event categories.
- `GET /api/v1/events?q=&category=&city=&sort=` — Search, filter, and sort published events.
- `GET /api/v1/events/{slug}` — Event details (cached in `tf:event:{eventId}`).
- `GET /api/v1/events/{id}/seats` — Authoritative seat states hydrated with active Redis holds.

## Holds & Bookings
- `POST /api/v1/events/{eventId}/seats/{seatId}/holds` — `201 Created` or `409 SEAT_ALREADY_HELD` / `SEAT_SOLD`.
- `GET /api/v1/holds/{holdId}` — Owner-verified hold state and server TTL.
- `DELETE /api/v1/holds/{holdId}` — Releases owned hold and broadcasts `AVAILABLE` via STOMP.
- `POST /api/v1/holds/{holdId}/confirm` — Transactional PostgreSQL booking confirmation.
- `GET /api/v1/bookings/me` — Authenticated user's booking history.
- `GET /api/v1/bookings/{ref}` — Booking details (owner or `ADMIN`).

## Admin & Redis Lab (`ROLE_ADMIN` required)
- `GET /api/v1/admin/dashboard` — KPIs + audit logs.
- `GET/POST/PATCH/DELETE /api/v1/admin/events` — Event management (archives instead of deleting when bookings exist).
- `GET/POST /api/v1/admin/venues` & seat availability toggle.
- `GET /api/v1/admin/bookings` — Search & policy-controlled cancellation.
- `GET /api/v1/admin/redis/overview` — Live Redis metrics + `SCAN` key explorer.
- `POST /api/v1/admin/redis-lab/execute` — Allowlisted command execution inside `lab:{sessionId}:*`.
