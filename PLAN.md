# PLAN.md — Implementation & Verification Plan

## Step 1: Baseline & Documentation
- Verify git status, `.gitignore` rules, commit unmodified starter-kit snapshot (`391d370`).
- Create `AGENTS.md`, `SPECIFICATION.md`, and `PLAN.md`.
- Run baseline Gradle build and frontend `npm run build` / `npm ci` (if needed).
- **Verification**: Snapshot commit exists without `.env`/build artifacts; baseline build status recorded.

## Step 2: Backend — Section 4.1 (Pagination, `carType` Filter, Pickup)
- Fix `BookingController.listBookings` to accept raw `String page`, `String size`, `String carType`, `String status`.
- Fix 1-based pagination (`fromIndex = (page - 1) * size`), unbounded `page`, `size` in `1..50`, `page > totalPages` returns `bookings: []`.
- Add `carType` filter (`SEDAN`, `SUV`, `MPV`) combinable with `status`, `page`, `size`.
- Add `POST /api/bookings/{id}/pickup` using `daysSinceStart = ChronoUnit.DAYS.between(startDate, today)` (`0 <= daysSinceStart <= 1`).
- Improve `GlobalExceptionHandler` to return `400` JSON `{ "error": "..." }` for invalid path variables (`MethodArgumentTypeMismatchException`) and missing query parameters (`MissingServletRequestParameterException`).
- **Verification**:
  - `GET /api/bookings?page=1&size=5` returns #1–#5.
  - `GET /api/bookings?page=5&size=5` returns #21–#22.
  - `GET /api/bookings?page=9999&size=5` returns `200`, `bookings: []`.
  - `page=0`, `page=-1`, `page=abc`, `size=0`, `size=51`, `size=2.5`, `size=abc`, `carType=INVALID` return `400`.
  - `status=BOOKED&carType=SEDAN` filters accurately.
  - `POST /api/bookings/1/pickup` and `/3/pickup` succeed (`ON_TRIP`); `/2`, `/10`, already `ON_TRIP`/`RETURNED` return `409`; `/9999` returns `404`.

## Step 3: Backend — Section 4.2 (Extension & History)
- Create `BookingExtension` entity (`booking_extensions` table) and `BookingExtensionRepository`.
- Create `ExtendBookingRequest` DTO with `JsonNode extraDays`.
- Implement `GET /api/bookings/{id}` returning `{ booking, history }`.
- Implement `@Transactional extendBooking` with strict validation, `findBooking(id)` (404), status/overdue/max-3/cleaning-day checks (409), per-day fee calculation (`100%` day 1–2, `75%` day 3+), and history persistence.
- **Verification**:
  - Extend `#4` by `1` day succeeds; by `2` days returns `409` (cleaning day before `#5`).
  - Extend `#8` by `7` days returns `fee = 4600000`.
  - Extend `#9` (already `extension_count=3`) returns `409`.
  - `extraDays`: missing/`null`/`0`/`-1`/`11`/`2.5`/`"3"` return `400`.
  - Overdue `#6` (`endDate=2026-12-17`) and `CANCELLED` `#11` return `409`; `#9999` returns `404`.
  - History persists across backend restart.

## Step 4: Backend — Section 4.3 (Return Car & Monthly Report)
- Create `ReturnBookingRequest` DTO with `JsonNode kmDriven` and `JsonNode returnTime`.
- Implement `@Transactional returnCar` (`POST /api/bookings/{id}/return`) with strict validation, `ON_TRIP` check, exact integer fee formulas (`lateFee`, `freeKm`, `extraKmFee`, `subtotal`, `serviceFee` rounded down to 1000 VND, `totalAmount`), date-only late-day calculation (self-decision for after-18:00 same-day return).
- Implement `GET /api/bookings/report?month=YYYY-MM` with strict month validation, `RETURNED` + `returned_date` filtering, and zero-filled `SEDAN`/`SUV`/`MPV` rows.
- **Verification**:
  - Return `#6` with `kmDriven=1029`, `returnTime="09:00"` → `lateFee=1500000`, `extraKmFee=116000`, `subtotal=5616000`, `serviceFee=224000`, `totalAmount=5840000`.
  - Early return (`endDate >= TODAY`) → `lateDays=0`, `lateFee=0`.
  - Same-day return after `18:00` (`returnTime="21:30"`) → `lateDays=0`, `lateFee=0`.
  - Invalid `kmDriven` (`-1`, `"100"`, `10.5`, missing) and `returnTime` (`"24:00"`, `"9.00"`, `"9:00"`, missing) → `400`.
  - Non-`ON_TRIP` → `409`; non-existent → `404`.
  - Report `2026-12` returns exact counts/totals by `returned_date`; invalid/missing `month` → `400`; empty month returns `0` for all 3 car types.

## Step 5: Automated Unit Tests
- Add JUnit 5 tests in `cargo-rental/backend/src/test/java/com/cargo/service/BookingServiceTest.java` covering all business formulas, edge cases, validation rules, and the late-hour self-decision.
- **Verification**: `.\gradlew.bat test` passes 100%.

## Step 6: Frontend Implementation (4.1–4.3)
- Update `cargo-rental/frontend/src/api/bookingsApi.js` to add `carType` filter, `fetchBookingDetail`, `pickUpBooking`, `extendBooking`, `returnBooking`, `fetchMonthlyReport`.
- Update `cargo-rental/frontend/src/App.jsx` and `styles.css`:
  - `carType` dropdown filter + status filter + pagination + empty state.
  - "Giao xe" button on `BOOKED` rows with loading/disabled state.
  - "Gia hạn" button & form (input `extraDays`) + "Lịch sử" panel displaying extension history.
  - "Trả xe" button & form (`kmDriven`, `returnTime`) displaying full fee breakdown.
  - "Báo cáo tháng" card with month input, loading/empty/error states, per-car-type table, and monthly totals.
  - Keep existing create-booking form intact.
- **Verification**: `npm run build` succeeds cleanly; run `npm run dev` and inspect UI & console errors.

## Step 7: End-to-End Verification against Real MySQL
- Reload original `cargo-rental/database/init.sql` into MySQL.
- Start backend (`.\gradlew.bat bootRun`) and confirm `GET /api/health` returns `today=2026-12-18`.
- Run complete live API test suite covering 4.1, 4.2 (including backend restart persistence check), 4.3.
- Reload original `init.sql` after destructive test runs so DB state is clean (or verify exact test sequence).

## Step 8: Code Review (4.4), Submission Evidence, and Git Finalization
- Fill `submission.md` with metadata, doc links, real test outputs, exact 3 bugs from `sample-agent.diff`, `git log --oneline`, `git diff --stat`, `git status`, and `npm run build` output.
- Verify `sample-agent.diff` is unmodified and no secrets/build artifacts are tracked.
- Commit in incremental milestones with `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>` on the final commit.
