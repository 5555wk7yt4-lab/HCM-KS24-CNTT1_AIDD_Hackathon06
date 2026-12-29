# SPECIFICATION.md — CarGo Rental (Hackathon 01, Mã đề 06)

## 1. Global Business Rules

- System date (`TODAY`) is read from `CARGO_TODAY` in `cargo-rental/.env` (`2026-12-18`). Never modified or replaced with wall-clock time.
- Money is integer VND.
- Rental days formula (inclusive): `rentalDays = endDate - startDate + 1`.
- Return deadline: `18:00` on `endDate`.
- Cleaning day rule: two holding bookings (`BOOKED` or `ON_TRIP`) for the same car must have at least 1 free calendar day between them (`startA > endB + 1` or `startB > endA + 1`).
- Holding statuses: `BOOKED`, `ON_TRIP`. Non-holding statuses: `CANCELLED`, `RETURNED`.
- Error response format: `{ "error": "..." }` with `400` (bad input), `404` (not found), `409` (business/state conflict).
- No hardcoded sample IDs, dates, rates, or totals.

## 2. Existing Features (Must Keep Working)

- `GET /api/health` → `{ "ok": true, "today": "2026-12-18" }`
- `GET /api/cars` → `{ "cars": [...] }` ordered by `id ASC`
- `POST /api/bookings` → create `BOOKED` booking with date/duration (max 30 days) and cleaning-day validation
- `GET /api/bookings` status filtering (`BOOKED`, `ON_TRIP`, `RETURNED`, `CANCELLED`)

## 3. Section 4.1 — Pagination, Car Type Filter, and Pickup

### 3.1 Pagination (`GET /api/bookings`)
- Query parameters: `status` (optional), `carType` (optional), `page` (optional, default `1`), `size` (optional, default `10`).
- `page`: whole number `>= 1`, no upper limit. Out-of-range page (`page > totalPages`) returns HTTP `200` with `bookings: []`.
- `size`: whole number from `1` to `50`.
- First item index (1-based) on page `p`: `(p - 1) * size + 1`.
- Response:
  ```json
  {
    "bookings": [...],
    "page": 1,
    "size": 5,
    "totalItems": 22,
    "totalPages": 5
  }
  ```
- **Error cases (`400`)**: `page=0`, `page=-1`, `page=abc`, `page=2.5`, `size=0`, `size=-5`, `size=51`, `size=2.5`, `size=abc`.

### 3.2 Car Type Filter (`GET /api/bookings`)
- Valid `carType` values: `SEDAN`, `SUV`, `MPV`.
- Combinable with `status`, `page`, and `size`.
- `totalItems` and `totalPages` are calculated AFTER filtering by `status` and `carType`.
- **Error cases (`400`)**: invalid `carType` (e.g. `TRUCK`, `INVALID`, lowercase `sedan`) or invalid `status`.

### 3.3 Pickup (`POST /api/bookings/{id}/pickup`)
- No body required.
- Booking must exist (`404` if not found).
- Status must be `BOOKED` (`409` if `ON_TRIP`, `RETURNED`, `CANCELLED`).
- Allowed pickup window:
  `daysSinceStart = TODAY - startDate` must satisfy `0 <= daysSinceStart <= 1`.
  - Before `startDate` (`daysSinceStart < 0`) → `409`.
  - More than 1 day after `startDate` (`daysSinceStart > 1`) → `409`.
- On success: sets `status = ON_TRIP`, saves to MySQL, returns `{ "booking": { ... } }`.
- **Edge cases**:
  - `startDate == TODAY` → allowed (`daysSinceStart = 0`).
  - `startDate == TODAY - 1` → allowed (`daysSinceStart = 1`).
  - `startDate == TODAY + 1` → blocked `409` (`daysSinceStart = -1`).
  - `startDate == TODAY - 2` → blocked `409` (`daysSinceStart = 2`).
- **Frontend**: `BOOKED` rows have a "Giao xe" button with loading/disabled state and success/error banner. Car type dropdown filter next to status filter.

## 4. Section 4.2 — Extension and Extension History

### 4.1 Schema
New table `booking_extensions` (created automatically by JPA `ddl-auto=update` without altering `init.sql`):
- `id` (`BIGINT AUTO_INCREMENT PRIMARY KEY`)
- `booking_id` (`BIGINT NOT NULL`)
- `old_end_date` (`DATE NOT NULL`)
- `new_end_date` (`DATE NOT NULL`)
- `added_days` (`INT NOT NULL`)
- `fee` (`INT NOT NULL`)
- `created_at` (`DATE NOT NULL`)

### 4.2 Endpoints
- `GET /api/bookings/{id}` → returns `{ "booking": { ... }, "history": [ ... ] }` (`404` if not found).
- `POST /api/bookings/{id}/extend`
  - Body: `{ "extraDays": 7 }`
  - Validation (`400`): `extraDays` required, must be a JSON integral number (rejects `null`, missing, `"3"`, `2.5`, `2.0`, booleans), `1 <= extraDays <= 10`.
  - Existence (`404`): booking must exist (no unchecked `Optional.get()`).
  - Status (`409`): only `BOOKED` or `ON_TRIP` allowed (`CANCELLED`, `RETURNED` → `409`).
  - Overdue (`409`): if `endDate < TODAY` → `409`. If `endDate == TODAY` → allowed.
  - Max count (`409`): max `3` extensions per booking (`extensionCount >= 3` → `409`).
  - Cleaning day (`409`): for every other holding booking (`BOOKED` or `ON_TRIP`) of the same car, there must still be at least 1 free day between `[startDate, newEndDate]` and the other booking's `[otherStart, otherEnd]`. In particular, any booking starting after `oldEndDate` must start no earlier than `newEndDate + 2 days`. On conflict, no field or fee is modified.
  - Fee formula (per added day, NOT flat rate for all `addedDays`):
    - Added days 1 and 2: `100%` of `dailyRate`.
    - Added day 3 onward: `75%` of `dailyRate`.
    - Example (`dailyRate = 800,000`, `extraDays = 7`): `2 × 800,000 + 5 × 600,000 = 4,600,000 VND`.
  - Atomic update (`@Transactional`):
    - `endDate = oldEndDate + extraDays`
    - `extensionCount += 1`
    - `extensionFee += fee`
    - Insert row into `booking_extensions` with `createdAt = TODAY`.
  - Response:
    ```json
    {
      "booking": { ... },
      "fee": 4600000,
      "history": [ ... ]
    }
    ```
- **Frontend**: "Gia hạn" button on `BOOKED`/`ON_TRIP` rows opens inline/modal form to enter `extraDays`; "Lịch sử" button fetches and displays `booking_extensions` history that persists across page reload and backend restart.

## 5. Section 4.3 — Return Car and Monthly Report

### 5.1 Return Car (`POST /api/bookings/{id}/return`)
- Body: `{ "kmDriven": 1029, "returnTime": "09:00" }`
- Validation (`400`):
  - `kmDriven`: required, must be JSON integral number `>= 0` (rejects missing, `null`, strings like `"100"`, decimals like `10.5` or `10.0`, negative numbers, booleans).
  - `returnTime`: required, must be JSON string strictly matching `HH:mm` (`00:00` to `23:59`; rejects `24:00`, `9:00`, `9.00`, missing, `null`, numbers).
- Existence (`404`): booking must exist.
- Status (`409`): only `ON_TRIP` can be returned.
- Calculations:
  - `lateDays = max(0, TODAY - endDate)` (date-only difference; early return has `lateDays = 0` and no refund).
  - `lateFee = lateDays × 150% × dailyRate` (exact integer math: `lateDays * 150L * dailyRate / 100L`).
  - `rentalDays = endDate - startDate + 1` (uses current `endDate` after any extensions).
  - `freeKm = rentalDays × 250`.
  - `extraKm = max(0, kmDriven - freeKm)`.
  - `extraKmFee = extraKm × 4,000`.
  - `subtotal = rentalFee + extensionFee + lateFee + extraKmFee`.
  - `serviceFee = floor((4% × subtotal) / 1,000) × 1,000` (exact integer math: `(subtotal * 4L / 100_000L) * 1_000L`).
  - `totalAmount = subtotal + serviceFee`.
- Persist atomically (`@Transactional`): `late_fee`, `km_driven`, `extra_km_fee`, `service_fee`, `total_amount`, `return_time`, `returned_date = TODAY`, `status = RETURNED`.
- Response: `{ "booking": { ... }, "breakdown": { "lateDays": ..., "rentalDays": ..., "freeKm": ..., "extraKm": ..., "subtotal": ... } }`.

### 5.2 Self-Decision: Returning a Few Hours Late (After 18:00 on `endDate`)
- **Question**: If a car is returned on `endDate` itself but after the `18:00` deadline (e.g., `returnTime = "21:30"`), should extra late days or hourly fees be charged?
- **Decision**: Returning on `endDate` after `18:00` does **not** add any late day or late fee (`lateDays = 0`, `lateFee = 0`). Late fees only apply starting the next calendar day (`TODAY > endDate`).
- **Rationale**: The specification defines `lateDays = TODAY - endDate` strictly using calendar dates without specifying any hourly surcharge or partial-day rounding rule. Keeping date-only calculation prevents arbitrary penalties and ensures consistency with sample data in `init.sql`.
- **Test Case**:
  - `endDate = 2026-12-20`, `TODAY = 2026-12-20`, `returnTime = "21:30"` (or `endDate = 2026-12-18`, `TODAY = 2026-12-18`, `returnTime = "21:30"` when testing against `CARGO_TODAY=2026-12-18`)
  - Expected: HTTP `200`, `lateDays = 0`, `lateFee = 0`, `returnTime = "21:30"`, `status = RETURNED`.

### 5.3 Monthly Report (`GET /api/bookings/report?month=YYYY-MM`)
- Validation (`400`): `month` query param is required and must strictly match `^\d{4}-(0[1-9]|1[0-2])$`. Rejects missing, `2026-13`, `2026-00`, `11-2026`, `abc`.
- Aggregation rules:
  - Include ONLY bookings with `status = RETURNED` and `returnedDate` inside `month` (NOT `endDate`).
  - Return breakdown for all three car types (`SEDAN`, `SUV`, `MPV`) in order. Types with no returned bookings return `count = 0`, `revenue = 0`.
  - Include `totalBookings` and `totalRevenue`.
- Response:
  ```json
  {
    "month": "2026-12",
    "byCarType": [
      { "carType": "SEDAN", "count": 1, "revenue": 3900000 },
      { "carType": "SUV", "count": 1, "revenue": 4888000 },
      { "carType": "MPV", "count": 1, "revenue": 8580000 }
    ],
    "totalBookings": 3,
    "totalRevenue": 17368000
  }
  ```
- **Frontend**: Month selector/input, loading/empty/error states, per-type count & revenue table, monthly totals.

## 6. Out of Scope

- Authentication / authorization / user accounts
- Cancelling bookings endpoint (not requested)
- Editing or deleting cars/bookings
- Refund calculations for early returns
- Hourly late-return surcharges
- Modifying `init.sql` or `sample-agent.diff`
