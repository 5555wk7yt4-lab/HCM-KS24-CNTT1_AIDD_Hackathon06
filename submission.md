# PHIẾU NỘP BÀI – HACKATHON 01

- **Mã đề:** 06
- **Họ và tên:** Phan Lê Duy Thịnh
- **Lớp:** (k24)
- **Link repository GitHub:** (https://github.com/5555wk7yt4-lab?tab=repositories)
- **Hệ điều hành:** Windows (Microsoft Windows NT 10.0.22621.0)
- **Phiên bản Java, Node.js:** Java 23.0.2 (bytecode target Java 17 qua `options.release = 17` do máy không cài sẵn JDK 17), Node.js v22.18.0

---

## 1. Tài liệu chuẩn bị trước khi giao việc cho agent (mục 4.5)

```text
- Quy ước dự án: AGENTS.md
- Tài liệu đặc tả: SPECIFICATION.md
- Kế hoạch triển khai và kiểm chứng: PLAN.md
- Quyết định tự chọn về trả xe muộn vài giờ (mục 4.3):
  Tệp SPECIFICATION.md, mục "5.2 Self-Decision: Returning a Few Hours Late (After 18:00 on endDate)".
  Tóm tắt: Trả xe đúng ngày endDate nhưng sau 18:00 không cộng thêm ngày trễ hay phí trễ (lateDays = 0, lateFee = 0). Chỉ sang ngày hôm sau (TODAY > endDate) mới tính trễ theo công thức TODAY - endDate.
```

---

## 2. Bằng chứng chạy thật – mục 4.1 (Phân trang, lọc theo loại xe, giao xe)

```shell
curl.exe -s http://localhost:8080/api/health
curl.exe -s http://localhost:5173/api/health
curl.exe -s "http://localhost:8080/api/bookings?page=1&size=5"
curl.exe -s "http://localhost:8080/api/bookings?page=5&size=5"
curl.exe -s "http://localhost:8080/api/bookings?page=9999&size=5"
curl.exe -s "http://localhost:8080/api/bookings?page=0"
curl.exe -s "http://localhost:8080/api/bookings?page=-1"
curl.exe -s "http://localhost:8080/api/bookings?page=abc"
curl.exe -s "http://localhost:8080/api/bookings?size=0"
curl.exe -s "http://localhost:8080/api/bookings?size=51"
curl.exe -s "http://localhost:8080/api/bookings?size=2.5"
curl.exe -s "http://localhost:8080/api/bookings?size=abc"
curl.exe -s "http://localhost:8080/api/bookings?carType=INVALID"
curl.exe -s "http://localhost:8080/api/bookings?carType=SEDAN&size=50"
curl.exe -s "http://localhost:8080/api/bookings?carType=SUV&size=50"
curl.exe -s "http://localhost:8080/api/bookings?carType=MPV&size=50"
curl.exe -s "http://localhost:8080/api/bookings?status=BOOKED&carType=SEDAN&size=50"
curl.exe -s -X POST http://localhost:8080/api/bookings/1/pickup
curl.exe -s -X POST http://localhost:8080/api/bookings/3/pickup
curl.exe -s -X POST http://localhost:8080/api/bookings/2/pickup
curl.exe -s -X POST http://localhost:8080/api/bookings/10/pickup
curl.exe -s -X POST http://localhost:8080/api/bookings/9999/pickup
curl.exe -s -X POST http://localhost:8080/api/bookings/1/pickup
curl.exe -s -X POST http://localhost:8080/api/bookings/15/pickup
```

```text
[200] GET /api/health -> {"ok":true,"today":"2026-12-18"}
[200] GET http://localhost:5173/api/health -> {"ok":true,"today":"2026-12-18"}
[200] page=1&size=5 -> ids=1,2,3,4,5 totalItems=22 totalPages=5
[200] page=5&size=5 -> ids=21,22 totalItems=22 totalPages=5
[200] page=9999&size=5 -> {"bookings":[],"page":9999,"size":5,"totalItems":22,"totalPages":5}
[400] bad page=0 -> {"error":"page must be 1 or more"}
[400] bad page=-1 -> {"error":"page must be a whole number"}
[400] bad page=abc -> {"error":"page must be a whole number"}
[400] bad size=0 -> {"error":"size must be 1 or more"}
[400] bad size=51 -> {"error":"size must be between 1 and 50"}
[400] bad size=2.5 -> {"error":"size must be a whole number"}
[400] bad size=abc -> {"error":"size must be a whole number"}
[400] bad carType=INVALID -> {"error":"Invalid carType filter"}
[200] carType=SEDAN -> totalItems=8 types=SEDAN
[200] carType=SUV -> totalItems=9 types=SUV
[200] carType=MPV -> totalItems=5 types=MPV
[200] status=BOOKED&carType=SEDAN -> ids=1,2,3,12 totalItems=4 totalPages=1
[200] pickup #1 (start=12-18) -> status="ON_TRIP"
[200] pickup #3 (start=12-17) -> status="ON_TRIP"
[409] pickup #2 (future) -> {"error":"Pick-up is only allowed on the start date or the day after"}
[409] pickup #10 (too late) -> {"error":"Pick-up is only allowed on the start date or the day after"}
[404] pickup #9999 -> {"error":"Booking not found"}
[409] pickup #1 again (ON_TRIP) -> {"error":"Only BOOKED bookings can be picked up"}
[409] pickup #15 (RETURNED) -> {"error":"Only BOOKED bookings can be picked up"}
```

---

## 3. Bằng chứng chạy thật – mục 4.2 (Gia hạn và lịch sử)

```shell
curl.exe -s -X POST -H "Content-Type: application/json" -d '{"extraDays":2}' http://localhost:8080/api/bookings/4/extend
curl.exe -s -X POST -H "Content-Type: application/json" -d '{"extraDays":1}' http://localhost:8080/api/bookings/4/extend
curl.exe -s -X POST -H "Content-Type: application/json" -d '{"extraDays":7}' http://localhost:8080/api/bookings/8/extend
curl.exe -s -X POST -H "Content-Type: application/json" -d '{"extraDays":1}' http://localhost:8080/api/bookings/9/extend
curl.exe -s -X POST -H "Content-Type: application/json" -d '{"extraDays":1}' http://localhost:8080/api/bookings/11/extend
curl.exe -s -X POST -H "Content-Type: application/json" -d '{"extraDays":1}' http://localhost:8080/api/bookings/6/extend
curl.exe -s -X POST -H "Content-Type: application/json" -d '{"extraDays":1}' http://localhost:8080/api/bookings/9999/extend
# Sau khi tắt và khởi động lại backend (bootRun):
curl.exe -s http://localhost:8080/api/bookings/4
curl.exe -s http://localhost:8080/api/bookings/8
# Kiểm tra bảng trong MySQL:
mysql -u root -D cargo_db -e "DESCRIBE booking_extensions; SELECT * FROM booking_extensions;"
```

```text
[409] extend #4 +2 (cleaning conflict) -> {"error":"Car is booked too close to the new end date (one cleaning day is needed)"}
  verify #4 unchanged -> endDate=2026-12-18 extensionCount=0 extensionFee=0
[200] extend #4 +1 -> {"fee":1200000,"booking":{"id":4,...,"endDate":"2026-12-19","extensionCount":1,"extensionFee":1200000,...},"history":[{"id":1,"bookingId":4,"oldEndDate":"2026-12-18","newEndDate":"2026-12-19","addedDays":1,"fee":1200000,"createdAt":"2026-12-18"}]}
[200] extend #8 +7 -> {"fee":4600000,"booking":{"id":8,...,"endDate":"2026-12-30","extensionCount":1,"extensionFee":4600000,...},"history":[{"id":2,"bookingId":8,"oldEndDate":"2026-12-23","newEndDate":"2026-12-30","addedDays":7,"fee":4600000,"createdAt":"2026-12-18"}]}
[409] extend #9 +1 (max 3) -> {"error":"Maximum extension limit (3) reached"}
[409] extend #11 +1 (CANCELLED) -> {"error":"Only BOOKED or ON_TRIP bookings can be extended"}
[409] extend #6 +1 (overdue) -> {"error":"Booking is overdue; return the car instead of extending"}
[404] extend #9999 +1 -> {"error":"Booking not found"}
[400] extend #4 bad body={} -> {"error":"extraDays is required"}
[400] extend #4 bad body={"extraDays":null} -> {"error":"extraDays is required"}
[400] extend #4 bad body={"extraDays":0} -> {"error":"extraDays must be between 1 and 10"}
[400] extend #4 bad body={"extraDays":-1} -> {"error":"extraDays must be between 1 and 10"}
[400] extend #4 bad body={"extraDays":11} -> {"error":"extraDays must be between 1 and 10"}
[400] extend #4 bad body={"extraDays":2.5} -> {"error":"extraDays must be a whole number"}
[400] extend #4 bad body={"extraDays":"3"} -> {"error":"extraDays must be a whole number"}

Kiểm tra bảng MySQL booking_extensions:
id | added_days | booking_id | created_at | fee     | new_end_date | old_end_date
1  | 1          | 4          | 2026-12-18 | 1200000 | 2026-12-19   | 2026-12-18
2  | 7          | 8          | 2026-12-18 | 4600000 | 2026-12-30   | 2026-12-23

Sau khi restart backend:
GET /api/bookings/4 -> endDate=2026-12-19, extensionCount=1, extensionFee=1200000, history length=1 (id=1)
GET /api/bookings/8 -> endDate=2026-12-30, extensionCount=1, extensionFee=4600000, history length=1 (id=2)
```

---

## 4. Bằng chứng chạy thật – mục 4.3 (Trả xe và báo cáo)

```shell
curl.exe -s "http://localhost:8080/api/bookings/report?month=2026-12"   # trước khi trả thêm đơn
curl.exe -s "http://localhost:8080/api/bookings/report?month=2026-01"
curl.exe -s "http://localhost:8080/api/bookings/report?month=2026-13"
curl.exe -s "http://localhost:8080/api/bookings/report?month=11-2026"
curl.exe -s "http://localhost:8080/api/bookings/report?month=abc"
curl.exe -s "http://localhost:8080/api/bookings/report"
curl.exe -s -X POST -H "Content-Type: application/json" -d '{"kmDriven":1029,"returnTime":"09:00"}' http://localhost:8080/api/bookings/6/return
curl.exe -s -X POST -H "Content-Type: application/json" -d '{"kmDriven":200,"returnTime":"10:00"}' http://localhost:8080/api/bookings/1/return
# Tự quyết trả muộn sau 18:00 đúng ngày endDate (tạo đơn #23: car 1, 2026-12-18..2026-12-18 -> pickup -> return 21:30):
curl.exe -s -X POST -H "Content-Type: application/json" -d '{"kmDriven":100,"returnTime":"21:30"}' http://localhost:8080/api/bookings/23/return
# Báo cáo sau khi trả thêm đơn #6, #1, #23:
curl.exe -s "http://localhost:8080/api/bookings/report?month=2026-12"
```

```text
[200] GET report 2026-12 (initial init.sql) -> {"month":"2026-12","byCarType":[{"carType":"SEDAN","count":1,"revenue":3900000},{"carType":"SUV","count":1,"revenue":4888000},{"carType":"MPV","count":1,"revenue":8580000}],"totalBookings":3,"totalRevenue":17368000}
[200] GET report 2026-01 (empty) -> {"month":"2026-01","byCarType":[{"carType":"SEDAN","count":0,"revenue":0},{"carType":"SUV","count":0,"revenue":0},{"carType":"MPV","count":0,"revenue":0}],"totalBookings":0,"totalRevenue":0}
[400] GET report 2026-13 -> {"error":"month must be a valid YYYY-MM value"}
[400] GET report 11-2026 -> {"error":"month must be a valid YYYY-MM value"}
[400] GET report abc -> {"error":"month must be a valid YYYY-MM value"}
[400] GET report missing -> {"error":"month must be a valid YYYY-MM value"}
[200] return #6 (1029km, 09:00) -> {"booking":{"id":6,...,"status":"RETURNED","lateFee":1500000,"kmDriven":1029,"extraKmFee":116000,"serviceFee":224000,"totalAmount":5840000,"returnedDate":"2026-12-18","returnTime":"09:00"},"breakdown":{"lateDays":1,"lateFee":1500000,"rentalDays":4,"freeKm":1000,"extraKm":29,"extraKmFee":116000,"subtotal":5616000,"serviceFee":224000,"totalAmount":5840000}}
[200] return #1 early (200km, 10:00) -> {"booking":{"id":1,...,"status":"RETURNED","lateFee":0,"extraKmFee":0,"serviceFee":84000,"totalAmount":2184000,"returnedDate":"2026-12-18","returnTime":"10:00"},"breakdown":{"lateDays":0,"lateFee":0,"rentalDays":3,"freeKm":750,"extraKm":0,"extraKmFee":0,"subtotal":2100000,"serviceFee":84000,"totalAmount":2184000}}
[201] create #23 (car 1, 2026-12-18..2026-12-18) -> status=BOOKED, rentalFee=700000
[200] pickup #23 -> status=ON_TRIP
[200] return #23 same-day 21:30 (self-decision) -> lateDays=0, lateFee=0, extraKmFee=0, serviceFee=28000, totalAmount=728000, returnTime="21:30"
[409] create conflict booking (car 3, 2026-12-21) -> {"error":"Car is booked too close to this period (one cleaning day is needed)"}
[400] return #3 bad body={"kmDriven":-1,"returnTime":"09:00"} -> {"error":"kmDriven must be 0 or more"}
[400] return #3 bad body={"kmDriven":"abc","returnTime":"09:00"} -> {"error":"kmDriven must be a whole number"}
[400] return #3 bad body={"kmDriven":10.5,"returnTime":"09:00"} -> {"error":"kmDriven must be a whole number"}
[400] return #3 bad body={"kmDriven":100,"returnTime":"24:00"} -> {"error":"returnTime must be a valid time in HH:mm format (00:00 to 23:59)"}
[400] return #3 bad body={"kmDriven":100,"returnTime":"9.00"} -> {"error":"returnTime must be a valid time in HH:mm format (00:00 to 23:59)"}
[400] return #3 bad body={"kmDriven":100} -> {"error":"returnTime is required"}
[404] return #9999 -> {"error":"Booking not found"}
[409] return #2 (BOOKED) -> {"error":"Only ON_TRIP bookings can be returned"}
[200] GET report 2026-12 (after returns) -> {"month":"2026-12","byCarType":[{"carType":"SEDAN","count":3,"revenue":6812000},{"carType":"SUV","count":2,"revenue":10728000},{"carType":"MPV","count":1,"revenue":8580000}],"totalBookings":6,"totalRevenue":26120000}
```

*Ghi chú: Đã nạp lại `cargo-rental/database/init.sql` gốc sau khi hoàn tất kiểm thử để dữ liệu MySQL sạch.*
*Unit test backend (`.\gradlew.bat test`): `BUILD SUCCESSFUL in 20s` (pass toàn bộ test trong `BookingServiceTest`).*
*Frontend dev server (`http://localhost:5173/`): `GET / -> HTTP 200`, proxy `/api/*` trả đúng `200`.*

---

## 5. Phản biện mã agent – mục 4.4 (`sample-agent.diff`)

| STT | Đoạn mã lỗi | Hậu quả khi chạy thật (ví dụ bằng dữ liệu mẫu) | Cách sửa đúng |
|---|---|---|---|
| 1 | `BookingService.java` – `pickUpCar()` (dòng 335 của `sample-agent.diff`): `long daysSinceStart = ChronoUnit.DAYS.between(today, booking.getStartDate());` | Đảo ngược thứ tự hai ngày nên tính `startDate - TODAY` thay vì `TODAY - startDate`. Với `TODAY = 2026-12-18`: đơn `#3` (`startDate = 2026-12-17`) ra `-1` nên bị chặn `409` dù hợp lệ; còn đơn `#2` (`startDate = 2026-12-19`, chưa tới ngày) ra `+1` nên lại được giao xe sớm trái quy định. | Đảo lại thứ tự tham số: `long daysSinceStart = ChronoUnit.DAYS.between(booking.getStartDate(), today);` |
| 2 | `BookingService.java` – `calculateExtensionFee()` (dòng 240 của `sample-agent.diff`): `fee += (int) Math.round(dailyRate * percentForAddedDay(addedDays) / 100.0);` | Truyền tổng số ngày `addedDays` thay vì biến lặp `day` nên khi `addedDays >= 3`, mọi ngày gia hạn đều bị tính `75%` thay vì ngày 1–2 tính `100%` và từ ngày 3 trở đi tính `75%`. Ví dụ đơn `#8` (`dailyRate = 800.000 VND`) gia hạn `7` ngày bị tính `7 × 600.000 = 4.200.000 VND`, sai lệch thiếu `400.000 VND` so với số đúng `2 × 800.000 + 5 × 600.000 = 4.600.000 VND`. | Truyền chỉ số từng ngày `day`: `fee += Math.round(dailyRate * percentForAddedDay(day) / 100.0);` |
| 3 | `BookingService.java` – `extendBooking()` (dòng 346 của `sample-agent.diff`): `Booking booking = bookingRepository.findById(bookingId).get();` | Gọi `.get()` trực tiếp trên `Optional` mà không kiểm tra tồn tại. Khi gia hạn mã đơn không tồn tại (ví dụ `POST /api/bookings/9999/extend` với `{"extraDays": 1}`), ứng dụng ném `NoSuchElementException` gây HTTP `500` thay vì HTTP `404`. | Dùng `findBooking(bookingId)` (hoặc `bookingRepository.findById(bookingId).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Booking not found"))`). |

---

## 6. Git, phạm vi sửa và build (mục 4.5)

```text
=== git log --oneline (trước commit cuối ghi submission.md) ===
f4393cc feat: add car type filter, pickup, extension, return and report UI
edce983 feat: add return calculations, monthly report and unit tests
fdb628f feat: add booking extension and history
54424a6 feat: fix booking pagination, add carType filter and pickup
a83ecf8 docs: add project conventions, specification and plan
391d370 chore: snapshot unmodified starter-kit
20f71c5 finish

=== git diff --stat 391d370 HEAD (trước commit cuối ghi submission.md) ===
 AGENTS.md                                          |  98 ++++
 PLAN.md                                            |  72 +++
 SPECIFICATION.md                                   | 161 +++++++
 cargo-rental/backend/build.gradle                  |   9 +-
 .../com/cargo/controller/BookingController.java    |  41 +-
 .../java/com/cargo/dto/ExtendBookingRequest.java   |  11 +
 .../java/com/cargo/dto/ReturnBookingRequest.java   |  15 +
 .../cargo/exception/GlobalExceptionHandler.java    |  14 +
 .../java/com/cargo/model/BookingExtension.java     |  51 +++
 .../repository/BookingExtensionRepository.java     |   9 +
 .../java/com/cargo/service/BookingService.java     | 306 ++++++++++++-
 .../java/com/cargo/service/BookingServiceTest.java | 270 +++++++++++
 cargo-rental/frontend/src/App.jsx                  | 501 +++++++++++++++++++--
 cargo-rental/frontend/src/api/bookingsApi.js       |  41 +-
 cargo-rental/frontend/src/styles.css               |  48 +-
 15 files changed, 1604 insertions(+), 43 deletions(-)

=== git status (sau commit cuối) ===
(sạch — không còn tệp chưa commit)

=== npm run build (trong cargo-rental/frontend) ===
> cargo-frontend@1.0.0 build
> vite build

vite v5.4.21 building for production...
transforming...
✓ 32 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   0.41 kB │ gzip:  0.28 kB
dist/assets/index-B6vjsO3j.css    1.84 kB │ gzip:  0.74 kB
dist/assets/index-Bh1L0kn4.js   156.72 kB │ gzip: 49.69 kB
✓ built in 635ms
```

**Nhận xét phạm vi sửa:** Không có tệp nào bị sửa ngoài phạm vi cho phép (`sample-agent.diff`, `cargo-rental/database/init.sql`, `booknest_admin/`, `bai_lam.md` đều giữ nguyên; `.env`, `backend/build/`, `backend/.gradle/`, `frontend/node_modules/`, `frontend/dist/` đều bị `.gitignore` loại trừ và không được commit). Riêng `cargo-rental/backend/build.gradle` được chỉnh nhẹ để dùng `options.release = 17` vì máy chỉ cài sẵn JDK 21 & JDK 23 mà không có JDK 17.
