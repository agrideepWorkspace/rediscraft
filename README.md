# TicketFlow

Event ticket-booking platform demonstrating distinct responsibilities of **PostgreSQL** (durable source of truth) and **Redis** (atomic temporary holds, caching, rate limiting, and an isolated Admin Redis Lab), with **STOMP over WebSocket** real-time seat updates.

## Architecture Overview
- **Frontend (`/src`)**: React 19 + TypeScript (strict) + Vite + Tailwind CSS + TanStack Query + React Hook Form + Zod + `@stomp/stompjs`.
- **Backend (`/backend`)**: Java 21 + Spring Boot 3.3 + Spring Security + Spring Data JPA + Flyway + Spring Data Redis (Lettuce) + Spring WebSocket STOMP + OpenAPI.
- **Infrastructure (`/infra`)**: Docker Compose (`postgres:16-alpine`, `redis-app`, `redis-lab`, `backend`, `frontend`).
- **AI Studio Preview Runtime (`/server.ts`)**: Mirrors the exact `/api/v1/*` contract and STOMP `/ws` broker in-process when `SPRING_BOOT_URL` is unset (e.g., inside sandboxes without Java/Docker), or proxies transparently to Spring Boot when running via Docker Compose.

## Running Full Stack with Docker Compose
```bash
cd infra
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Spring Boot API & Swagger UI: `http://localhost:8080/swagger-ui.html`

## Implemented Features & Environment Status
- **Implemented & Live in Preview**: Landing page, debounced event search & URL-synced filters, event detail & interactive section/row seat map, signup/login/profile, atomic temporary holds (`SET NX EX 300`) with live countdown, transactional checkout & idempotent confirmation, booking history & digital pass, real-time multi-tab STOMP seat updates, Admin Console (overview, events CRUD/archive, venues/seats, bookings lookup, audit log), Redis Overview & Key Explorer, and isolated Redis Lab with allowlist, size limits, and eviction experiments.
- **Not Executed in Sandbox**: `mvn test` / Testcontainers Docker execution (Java 21, Maven, and Docker daemon are not installed in this container). All Spring Boot source, Flyway migrations, and JUnit 5/Testcontainers tests are included and ready in `/backend`.
