import { useEffect, useState } from "react";
import {
  createBooking,
  extendBooking,
  fetchBookingDetail,
  fetchBookings,
  fetchCars,
  fetchHealth,
  fetchMonthlyReport,
  pickUpBooking,
  returnBooking,
} from "./api/bookingsApi";

const INITIAL_FORM = {
  carId: "1",
  customerName: "",
  startDate: "2026-12-28",
  endDate: "2026-12-29",
};

const STATUS_LABELS = {
  BOOKED: "Đã đặt",
  ON_TRIP: "Đang thuê",
  RETURNED: "Đã trả xe",
  CANCELLED: "Đã huỷ",
};

const CAR_TYPES = ["SEDAN", "SUV", "MPV"];
const PAGE_SIZE = 5;

const money = (value) => `${Number(value || 0).toLocaleString("vi-VN")} VND`;

function parseStrictNumberInput(raw) {
  const trimmed = String(raw ?? "").trim();
  if (/^-?\d+$/.test(trimmed)) {
    return Number(trimmed);
  }
  if (/^-?\d+\.\d+$/.test(trimmed)) {
    return Number(trimmed);
  }
  return trimmed;
}

export default function App() {
  const [today, setToday] = useState("...");
  const [cars, setCars] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [pageInfo, setPageInfo] = useState({ page: 1, totalPages: 0, totalItems: 0 });
  const [form, setForm] = useState(INITIAL_FORM);
  const [filters, setFilters] = useState({ status: "", carType: "", page: 1 });
  const [banner, setBanner] = useState(null);
  const [creating, setCreating] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [extendTarget, setExtendTarget] = useState(null);
  const [extraDaysInput, setExtraDaysInput] = useState("1");

  const [returnTarget, setReturnTarget] = useState(null);
  const [returnForm, setReturnForm] = useState({ kmDriven: "", returnTime: "17:00" });
  const [lastReturnBreakdown, setLastReturnBreakdown] = useState(null);

  const [historyPanel, setHistoryPanel] = useState({ booking: null, history: [], loading: false, error: "" });

  const [reportMonth, setReportMonth] = useState("2026-12");
  const [reportState, setReportState] = useState({ data: null, loading: false, error: "" });

  async function refreshList(nextFilters = filters) {
    setListLoading(true);
    try {
      const [healthData, listData] = await Promise.all([
        fetchHealth(),
        fetchBookings({ ...nextFilters, size: PAGE_SIZE }),
      ]);
      setToday(healthData.today);
      setBookings(listData.bookings);
      setPageInfo({ page: listData.page, totalPages: listData.totalPages, totalItems: listData.totalItems });
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    } finally {
      setListLoading(false);
    }
  }

  async function loadReport(month = reportMonth) {
    setReportState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const data = await fetchMonthlyReport(month);
      setReportState({ data, loading: false, error: "" });
    } catch (err) {
      setReportState({ data: null, loading: false, error: err.message });
    }
  }

  useEffect(() => {
    refreshList();
    fetchCars()
      .then((data) => {
        setCars(data.cars);
        if (data.cars.length > 0) {
          setForm((prev) => ({ ...prev, carId: String(data.cars[0].id) }));
        }
      })
      .catch((err) => setBanner({ type: "err", text: err.message }));
    loadReport("2026-12");
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    setCreating(true);
    try {
      const data = await createBooking({ ...form, carId: Number(form.carId) });
      setBanner({ type: "ok", text: `Đã tạo đơn #${data.booking.id}` });
      setForm((prev) => ({ ...INITIAL_FORM, carId: prev.carId }));
      await refreshList();
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    } finally {
      setCreating(false);
    }
  }

  function changeFilter(field, value) {
    const next = { ...filters, [field]: value, page: 1 };
    setFilters(next);
    refreshList(next);
  }

  function goToPage(page) {
    const next = { ...filters, page };
    setFilters(next);
    refreshList(next);
  }

  async function handlePickup(booking) {
    setBusyId(booking.id);
    try {
      const data = await pickUpBooking(booking.id);
      setBanner({
        type: "ok",
        text: `Đã giao xe cho đơn #${data.booking.id} (${data.booking.customerName})`,
      });
      await refreshList();
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  async function openHistory(bookingId) {
    setHistoryPanel({ booking: null, history: [], loading: true, error: "" });
    try {
      const data = await fetchBookingDetail(bookingId);
      setHistoryPanel({ booking: data.booking, history: data.history || [], loading: false, error: "" });
    } catch (err) {
      setHistoryPanel({ booking: null, history: [], loading: false, error: err.message });
    }
  }

  function openExtend(booking) {
    setExtendTarget(booking);
    setReturnTarget(null);
    setExtraDaysInput("1");
  }

  async function handleExtendSubmit(event) {
    event.preventDefault();
    if (!extendTarget) return;
    setBusyId(extendTarget.id);
    try {
      const parsedDays = parseStrictNumberInput(extraDaysInput);
      const data = await extendBooking(extendTarget.id, parsedDays);
      setBanner({
        type: "ok",
        text: `Đã gia hạn đơn #${data.booking.id} đến ${data.booking.endDate}. Phí gia hạn: ${money(data.fee)}`,
      });
      setHistoryPanel({ booking: data.booking, history: data.history || [], loading: false, error: "" });
      setExtendTarget(null);
      await refreshList();
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  function openReturn(booking) {
    setReturnTarget(booking);
    setExtendTarget(null);
    setReturnForm({ kmDriven: "", returnTime: "17:00" });
  }

  async function handleReturnSubmit(event) {
    event.preventDefault();
    if (!returnTarget) return;
    setBusyId(returnTarget.id);
    try {
      const kmValue = parseStrictNumberInput(returnForm.kmDriven);
      const data = await returnBooking(returnTarget.id, {
        kmDriven: kmValue,
        returnTime: returnForm.returnTime,
      });
      setLastReturnBreakdown({ booking: data.booking, breakdown: data.breakdown });
      setBanner({
        type: "ok",
        text: `Đã trả xe cho đơn #${data.booking.id}. Tổng tiền: ${money(data.booking.totalAmount)}`,
      });
      setReturnTarget(null);
      await Promise.all([refreshList(), loadReport(reportMonth)]);
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <h1>CarGo</h1>
      <div className="meta">Quản lý thuê xe tự lái · Ngày hệ thống: {today}</div>

      {banner && <div className={`banner ${banner.type}`}>{banner.text}</div>}

      <div className="card">
        <h3>Tạo đơn thuê xe</h3>
        <form className="form-grid" onSubmit={handleCreate}>
          <select value={form.carId} onChange={(e) => setForm({ ...form, carId: e.target.value })}>
            {cars.map((car) => (
              <option key={car.id} value={car.id}>
                {car.name} - {car.carType} ({money(car.dailyRate)}/ngày)
              </option>
            ))}
          </select>
          <input
            placeholder="Tên khách"
            value={form.customerName}
            onChange={(e) => setForm({ ...form, customerName: e.target.value })}
          />
          <span />
          <label>
            Từ ngày{" "}
            <input
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
          </label>
          <label>
            Đến ngày{" "}
            <input
              type="date"
              value={form.endDate}
              onChange={(e) => setForm({ ...form, endDate: e.target.value })}
            />
          </label>
          <button type="submit" disabled={creating}>
            {creating ? "Đang tạo..." : "Tạo đơn"}
          </button>
        </form>
      </div>

      <div className="card">
        <div className="filter-row">
          <select value={filters.status} onChange={(e) => changeFilter("status", e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select value={filters.carType} onChange={(e) => changeFilter("carType", e.target.value)}>
            <option value="">Tất cả loại xe</option>
            {CAR_TYPES.map((type) => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
          {listLoading && <span className="muted">Đang tải danh sách...</span>}
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Xe</th>
                <th>Khách</th>
                <th>Thời gian</th>
                <th>Tiền thuê + gia hạn</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {bookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="muted">
                    {listLoading ? "Đang tải..." : "Không có đơn nào phù hợp."}
                  </td>
                </tr>
              ) : (
                bookings.map((booking) => {
                  const isBusy = busyId === booking.id;
                  return (
                    <tr key={booking.id}>
                      <td>#{booking.id}</td>
                      <td>
                        <div>{booking.car?.name}</div>
                        <span className="badge">{booking.car?.carType}</span>
                      </td>
                      <td>{booking.customerName}</td>
                      <td>
                        <div>{booking.startDate} → {booking.endDate}</div>
                        <div className="muted">Gia hạn: {booking.extensionCount}/3</div>
                      </td>
                      <td>
                        <div>{money(booking.rentalFee + booking.extensionFee)}</div>
                        {booking.status === "RETURNED" && (
                          <div className="muted">Tổng: {money(booking.totalAmount)}</div>
                        )}
                      </td>
                      <td>{STATUS_LABELS[booking.status] || booking.status}</td>
                      <td>
                        <div className="actions">
                          {booking.status === "BOOKED" && (
                            <button
                              className="small success"
                              disabled={isBusy}
                              onClick={() => handlePickup(booking)}
                            >
                              {isBusy ? "Đang xử lý..." : "Giao xe"}
                            </button>
                          )}
                          {(booking.status === "BOOKED" || booking.status === "ON_TRIP") && (
                            <button
                              className="small warning"
                              disabled={isBusy}
                              onClick={() => openExtend(booking)}
                            >
                              Gia hạn
                            </button>
                          )}
                          {booking.status === "ON_TRIP" && (
                            <button
                              className="small"
                              disabled={isBusy}
                              onClick={() => openReturn(booking)}
                            >
                              Trả xe
                            </button>
                          )}
                          <button
                            className="small secondary"
                            disabled={isBusy}
                            onClick={() => openHistory(booking.id)}
                          >
                            Lịch sử
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="pager">
          <button disabled={pageInfo.page <= 1 || listLoading} onClick={() => goToPage(pageInfo.page - 1)}>
            Trang trước
          </button>
          <span>
            Trang {pageInfo.page} / {pageInfo.totalPages} · {pageInfo.totalItems} đơn
          </span>
          <button
            disabled={pageInfo.page >= pageInfo.totalPages || listLoading}
            onClick={() => goToPage(pageInfo.page + 1)}
          >
            Trang sau
          </button>
        </div>
      </div>

      {extendTarget && (
        <div className="card">
          <div className="panel-header">
            <h3>Gia hạn đơn #{extendTarget.id} ({extendTarget.customerName})</h3>
            <button className="small secondary" onClick={() => setExtendTarget(null)}>Đóng</button>
          </div>
          <div className="muted">
            Xe: {extendTarget.car?.name} · Ngày kết thúc hiện tại: {extendTarget.endDate} · Đã gia hạn:{" "}
            {extendTarget.extensionCount}/3 · Giá ngày: {money(extendTarget.car?.dailyRate)}
          </div>
          <form className="inline-form" onSubmit={handleExtendSubmit}>
            <label>
              Số ngày gia hạn (1–10){" "}
              <input
                type="text"
                value={extraDaysInput}
                onChange={(e) => setExtraDaysInput(e.target.value)}
                placeholder="1-10"
              />
            </label>
            <button type="submit" disabled={busyId === extendTarget.id}>
              {busyId === extendTarget.id ? "Đang gia hạn..." : "Xác nhận gia hạn"}
            </button>
          </form>
        </div>
      )}

      {returnTarget && (
        <div className="card">
          <div className="panel-header">
            <h3>Trả xe đơn #{returnTarget.id} ({returnTarget.customerName})</h3>
            <button className="small secondary" onClick={() => setReturnTarget(null)}>Đóng</button>
          </div>
          <div className="muted">
            Xe: {returnTarget.car?.name} · Thời gian: {returnTarget.startDate} → {returnTarget.endDate} · Ngày hệ thống:{" "}
            {today}
          </div>
          <form className="inline-form" onSubmit={handleReturnSubmit}>
            <label>
              Số km đã đi{" "}
              <input
                type="text"
                value={returnForm.kmDriven}
                onChange={(e) => setReturnForm({ ...returnForm, kmDriven: e.target.value })}
                placeholder="VD: 1029"
              />
            </label>
            <label>
              Giờ trả (HH:mm){" "}
              <input
                type="text"
                value={returnForm.returnTime}
                onChange={(e) => setReturnForm({ ...returnForm, returnTime: e.target.value })}
                placeholder="09:00"
              />
            </label>
            <button type="submit" disabled={busyId === returnTarget.id}>
              {busyId === returnTarget.id ? "Đang tính tiền..." : "Xác nhận trả xe"}
            </button>
          </form>
        </div>
      )}

      {lastReturnBreakdown && (
        <div className="card">
          <div className="panel-header">
            <h3>Chi tiết trả xe đơn #{lastReturnBreakdown.booking.id}</h3>
            <button className="small secondary" onClick={() => setLastReturnBreakdown(null)}>Đóng</button>
          </div>
          <div className="summary-grid">
            <div className="summary-item">
              <div className="muted">Ngày trễ</div>
              <strong>{lastReturnBreakdown.breakdown.lateDays} ngày</strong>
            </div>
            <div className="summary-item">
              <div className="muted">Phí trễ</div>
              <strong>{money(lastReturnBreakdown.booking.lateFee)}</strong>
            </div>
            <div className="summary-item">
              <div className="muted">Km miễn phí / Đã đi</div>
              <strong>
                {lastReturnBreakdown.breakdown.freeKm} / {lastReturnBreakdown.booking.kmDriven} km
              </strong>
            </div>
            <div className="summary-item">
              <div className="muted">Phí vượt km</div>
              <strong>{money(lastReturnBreakdown.booking.extraKmFee)}</strong>
            </div>
            <div className="summary-item">
              <div className="muted">Tạm tính</div>
              <strong>{money(lastReturnBreakdown.breakdown.subtotal)}</strong>
            </div>
            <div className="summary-item">
              <div className="muted">Phí dịch vụ (4%, làm tròn xuống)</div>
              <strong>{money(lastReturnBreakdown.booking.serviceFee)}</strong>
            </div>
            <div className="summary-item">
              <div className="muted">Tổng tiền</div>
              <strong>{money(lastReturnBreakdown.booking.totalAmount)}</strong>
            </div>
          </div>
        </div>
      )}

      {(historyPanel.loading || historyPanel.booking || historyPanel.error) && (
        <div className="card">
          <div className="panel-header">
            <h3>
              {historyPanel.booking
                ? `Lịch sử gia hạn đơn #${historyPanel.booking.id} (${historyPanel.booking.customerName})`
                : "Lịch sử gia hạn"}
            </h3>
            <button
              className="small secondary"
              onClick={() => setHistoryPanel({ booking: null, history: [], loading: false, error: "" })}
            >
              Đóng
            </button>
          </div>
          {historyPanel.loading && <div className="muted">Đang tải lịch sử...</div>}
          {historyPanel.error && <div className="banner err">{historyPanel.error}</div>}
          {!historyPanel.loading && !historyPanel.error && historyPanel.booking && (
            historyPanel.history.length === 0 ? (
              <div className="muted">Đơn này chưa có bản ghi gia hạn trong bảng lịch sử.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Ngày kết thúc cũ</th>
                      <th>Ngày kết thúc mới</th>
                      <th>Số ngày thêm</th>
                      <th>Phí gia hạn</th>
                      <th>Ngày tạo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyPanel.history.map((item) => (
                      <tr key={item.id}>
                        <td>#{item.id}</td>
                        <td>{item.oldEndDate}</td>
                        <td>{item.newEndDate}</td>
                        <td>{item.addedDays} ngày</td>
                        <td>{money(item.fee)}</td>
                        <td>{item.createdAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
        </div>
      )}

      <div className="card">
        <h3>Báo cáo doanh thu tháng</h3>
        <div className="filter-row">
          <label>
            Tháng (YYYY-MM){" "}
            <input
              type="text"
              value={reportMonth}
              onChange={(e) => setReportMonth(e.target.value)}
              placeholder="2026-12"
            />
          </label>
          <button disabled={reportState.loading} onClick={() => loadReport(reportMonth)}>
            {reportState.loading ? "Đang tải..." : "Xem báo cáo"}
          </button>
        </div>
        {reportState.loading && <div className="muted">Đang tải báo cáo...</div>}
        {reportState.error && <div className="banner err">{reportState.error}</div>}
        {!reportState.loading && !reportState.error && reportState.data && (
          <>
            <div className="muted" style={{ marginBottom: 8 }}>
              Tháng {reportState.data.month} · Chỉ tính đơn đã trả xe (theo ngày trả thực tế).
              {reportState.data.totalBookings === 0 ? " Không có đơn nào hoàn tất trong tháng này." : ""}
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Loại xe</th>
                    <th>Số đơn</th>
                    <th>Doanh thu</th>
                  </tr>
                </thead>
                <tbody>
                  {reportState.data.byCarType.map((row) => (
                    <tr key={row.carType}>
                      <td>{row.carType}</td>
                      <td>{row.count}</td>
                      <td>{money(row.revenue)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td><strong>Tổng toàn tháng</strong></td>
                    <td><strong>{reportState.data.totalBookings}</strong></td>
                    <td><strong>{money(reportState.data.totalRevenue)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
