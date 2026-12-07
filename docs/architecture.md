# TicketFlow Architecture

## Modular Monolith Design

TicketFlow is structured as a single cohesive Spring Boot 3.x (Java 21) modular monolith backed by PostgreSQL 16 (source of truth), Redis 7 (`redis-app` for holds, caching, and rate limits), and an isolated `redis-lab` instance for Admin experimentation.

### Safety Layers Against Double Booking
1. **Atomic Redis Hold (`SET tf:hold:{eventId}:{seatId} "{userId}|{holdId}" NX EX 300`)**: Only one concurrent request acquires the ephemeral lock.
2. **PostgreSQL Row Lock & Transaction (`SELECT ... FOR UPDATE`)**: Confirmation verifies Redis hold ownership, locks the `event_seats` row, inserts `bookings` + `booking_items`, and updates status to `SOLD`.
3. **Partial Unique Index (`uq_booking_items_active_seat`)**: Enforces at the relational engine level that an active confirmed seat can never be sold twice.
4. **Idempotency Keys**: Network retries replay the existing booking safely rather than duplicating orders.

### Real-Time Protocol
- Spring WebSocket + **STOMP** (`/ws`), broadcasting sanitized updates to `/topic/events/{eventId}/seats` with `eventId`, `seatId`, `status`, `expiresAt`, and `version` (never `userId`).
