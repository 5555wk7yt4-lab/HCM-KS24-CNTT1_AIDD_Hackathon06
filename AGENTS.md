# AGENTS.md — CarGo Rental Project Conventions

This file defines mandatory conventions for agents and developers working on **Hackathon 01 – Mã đề 06 – CarGo Rental**.

## 1. Directory Structure

```text
starter-kit/
├── AGENTS.md                 # Project conventions
├── SPECIFICATION.md          # Detailed functional & business specification
├── PLAN.md                   # Step-by-step implementation & verification plan
├── submission.md             # Hackathon submission evidence sheet
├── sample-agent.diff         # Read-only diff for review (Section 4.4)
└── cargo-rental/
    ├── .env                  # Local secrets & CARGO_TODAY (DO NOT COMMIT)
    ├── .env.example          # Environment template
    ├── .gitignore            # Git ignore rules
    ├── database/
    │   └── init.sql          # Initial schema & sample data (DO NOT MODIFY unnecessarily)
    ├── backend/              # Java 17 / Spring Boot 3.3.5 / Gradle Wrapper / MySQL 8
    │   └── src/main/java/com/cargo/
    │       ├── config/
    │       ├── controller/
    │       ├── dto/
    │       ├── exception/
    │       ├── model/
    │       ├── repository/
    │       └── service/
    └── frontend/             # React 18 / Vite 5
        └── src/
            ├── api/
            ├── App.jsx
            ├── main.jsx
            └── styles.css
```

## 2. Naming Rules

- All new files, classes, variables, functions, database tables, and columns MUST use meaningful English names.
- Match existing model/table conventions:
  - Entities in `com.cargo.model`, DTOs in `com.cargo.dto`, repositories in `com.cargo.repository`, services in `com.cargo.service`, controllers in `com.cargo.controller`.
  - Database table/column names use `snake_case` (e.g. `booking_extensions`, `booking_id`, `old_end_date`, `new_end_date`, `added_days`, `created_at`).
  - JSON fields use `camelCase` (e.g. `extraDays`, `kmDriven`, `returnTime`, `totalItems`, `totalPages`, `carType`).
- User-facing UI text is in Vietnamese, matching existing `App.jsx`.

## 3. API & Response Rules

- Base path: `/api`.
- Error response format (strict): `{ "error": "<clear message>" }`.
- HTTP status codes:
  - `200 OK` / `201 Created`: success (note: `page > totalPages` returns `200` with `bookings: []`).
  - `400 Bad Request`: invalid input, missing required field, invalid format, wrong JSON type, invalid enum/query param.
  - `404 Not Found`: resource (car or booking) does not exist.
  - `409 Conflict`: business rule or state transition violation (cleaning day conflict, invalid status, overdue extension, max extensions, pickup window, return before pickup).
- All monetary values are integer VND.
- System date (`TODAY`) MUST always be read from `cargo.today` (`CARGO_TODAY` in `.env`) via `BookingService.getToday()`. Never use `LocalDate.now()` for business rules.
- Never hardcode IDs, dates, prices, or amounts from `init.sql`.

## 4. Validation Rules

- Query params `page` and `size`: accept as raw strings so non-integer values (`abc`, `2.5`, `-1`, `0`) return `400` cleanly. `page >= 1` with no upper limit (clamp very large numbers safely). `size` integer `1..50`.
- Enum filters (`status`, `carType`): validate strictly against enum values; invalid returns `400`.
- JSON numeric fields (`extraDays`, `kmDriven`): accept via `JsonNode` to reject strings (`"3"`), decimals (`2.5`, `2.0`), booleans, and nulls with `400`.
- Dates: strict `YYYY-MM-DD` calendar dates.
- Report month: strict `YYYY-MM` (`01`–`12`).
- Return time: strict `HH:mm` (`00:00`–`23:59`).
- Never call `Optional.get()` without checking presence; use `findBooking(id)` (`.orElseThrow(...)` -> `404`).

## 5. Transaction Rules

- Multi-write operations (e.g., `extendBooking` updating `bookings` and inserting into `booking_extensions`, `returnCar` settling fees and changing status) MUST be annotated with `@Transactional`.
- On any validation or conflict exception, no partial DB writes may occur.

## 6. Testing Rules

- Write JUnit 5 unit tests for business logic (pagination parsing, extension fee calculation, cleaning day conflicts, pickup window, return fee calculations, late-hour self-decision, monthly report aggregation).
- Verify backend endpoints against real MySQL loaded with original `init.sql` via `curl`/HTTP requests.
- Verify frontend builds cleanly with `npm run build` and runs with `npm run dev`.
- Never fake API outputs or record unexecuted tests as passing.

## 7. Git & Scope Rules

- Allowed scope:
  - `cargo-rental/backend/`
  - `cargo-rental/frontend/`
  - Root documentation (`AGENTS.md`, `SPECIFICATION.md`, `PLAN.md`, `submission.md`)
- Do NOT modify:
  - `sample-agent.diff` (read-only)
  - `cargo-rental/database/init.sql` (unless strictly required; `booking_extensions` is auto-created by JPA `ddl-auto=update`)
  - `cargo-rental/.env` (`CARGO_TODAY=2026-12-18` must stay unchanged)
  - Unrelated folders outside `cargo-rental/` (e.g. `booknest_admin/`, `bai_lam.md`)
- Never commit:
  - `.env` or any MySQL passwords/secrets
  - `backend/build/`, `backend/.gradle/`
  - `frontend/node_modules/`, `frontend/dist/`
  - IDE directories (`.idea/`, `*.iml`) or logs (`*.log`)
- Keep commits incremental and meaningful. Add the required trailer on the final commit:
  `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`
