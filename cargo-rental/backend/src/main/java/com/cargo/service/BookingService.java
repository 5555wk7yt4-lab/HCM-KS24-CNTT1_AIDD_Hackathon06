package com.cargo.service;

import com.cargo.dto.CreateBookingRequest;
import com.cargo.exception.ApiException;
import com.cargo.model.Booking;
import com.cargo.model.BookingExtension;
import com.cargo.model.BookingStatus;
import com.cargo.model.Car;
import com.cargo.model.CarType;
import com.cargo.repository.BookingExtensionRepository;
import com.cargo.repository.BookingRepository;
import com.cargo.repository.CarRepository;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BookingService {
  public static final int MAX_BOOKING_DAYS = 30;
  public static final int DEFAULT_PAGE_SIZE = 10;
  public static final int MAX_PAGE_SIZE = 50;
  public static final int MAX_PICKUP_DELAY_DAYS = 1;
  public static final int MAX_EXTENSION_COUNT = 3;
  public static final int MAX_ADDED_DAYS = 10;
  public static final int FREE_KM_PER_DAY = 250;
  public static final int EXTRA_KM_RATE = 4000;
  public static final int LATE_FEE_PERCENT = 150;
  public static final int SERVICE_FEE_PERCENT = 4;
  public static final int SERVICE_FEE_ROUNDING_UNIT = 1000;
  private static final List<BookingStatus> HOLDING_STATUSES = List.of(BookingStatus.BOOKED, BookingStatus.ON_TRIP);

  private final BookingRepository bookingRepository;
  private final CarRepository carRepository;
  private final BookingExtensionRepository bookingExtensionRepository;
  private final String configuredToday;

  public BookingService(
      BookingRepository bookingRepository,
      CarRepository carRepository,
      BookingExtensionRepository bookingExtensionRepository,
      @Value("${cargo.today:2026-12-18}") String configuredToday) {
    this.bookingRepository = bookingRepository;
    this.carRepository = carRepository;
    this.bookingExtensionRepository = bookingExtensionRepository;
    this.configuredToday = configuredToday;
  }

  public LocalDate getToday() {
    return LocalDate.parse(configuredToday);
  }

  public LocalDate parseStrictDate(String rawDate, String fieldName) {
    if (rawDate == null || !rawDate.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " must be a valid YYYY-MM-DD date");
    }
    try {
      return LocalDate.parse(rawDate);
    } catch (DateTimeParseException ex) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " is not a valid calendar date");
    }
  }

  /**
   * Two bookings of the same car need at least one free day between them (cleaning day).
   * Both periods include their first and last day.
   */
  public static boolean tooClose(LocalDate startA, LocalDate endA, LocalDate startB, LocalDate endB) {
    return !startA.isAfter(endB.plusDays(1)) && !startB.isAfter(endA.plusDays(1));
  }

  /** Parses a positive whole number (>= 1) with no upper limit; very long numbers clamp to Long.MAX_VALUE. */
  private long parseWholeNumber(String raw, long defaultValue, String fieldName) {
    if (raw == null || raw.isEmpty()) {
      return defaultValue;
    }
    if (!raw.matches("^\\d+$")) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " must be a whole number");
    }
    String digits = raw.replaceFirst("^0+(?=\\d)", "");
    long value = digits.length() > 18 ? Long.MAX_VALUE : Long.parseLong(digits);
    if (value < 1) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " must be 1 or more");
    }
    return value;
  }

  public List<Car> listCars() {
    return carRepository.findAllByOrderByIdAsc();
  }

  public Map<String, Object> listBookings(String statusFilter, String carTypeFilter, String rawPage, String rawSize) {
    BookingStatus status = null;
    if (statusFilter != null && !statusFilter.isEmpty()) {
      try {
        status = BookingStatus.valueOf(statusFilter);
      } catch (IllegalArgumentException ex) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid status filter");
      }
    }
    CarType carType = null;
    if (carTypeFilter != null && !carTypeFilter.isEmpty()) {
      try {
        carType = CarType.valueOf(carTypeFilter);
      } catch (IllegalArgumentException ex) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid carType filter");
      }
    }
    long page = parseWholeNumber(rawPage, 1, "page");
    long size = parseWholeNumber(rawSize, DEFAULT_PAGE_SIZE, "size");
    if (size > MAX_PAGE_SIZE) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "size must be between 1 and " + MAX_PAGE_SIZE);
    }

    List<Booking> bookings = bookingRepository.findAllByOrderByIdAsc();
    if (status != null) {
      final BookingStatus targetStatus = status;
      bookings = bookings.stream().filter(b -> b.getStatus() == targetStatus).toList();
    }
    if (carType != null) {
      final CarType targetType = carType;
      bookings = bookings.stream().filter(b -> b.getCar().getCarType() == targetType).toList();
    }

    int totalItems = bookings.size();
    int totalPages = (int) ((totalItems + size - 1) / size);
    int fromIndex = page - 1 >= totalPages ? totalItems : (int) ((page - 1) * size);
    int toIndex = (int) Math.min(fromIndex + size, totalItems);

    Map<String, Object> result = new LinkedHashMap<>();
    result.put("bookings", bookings.subList(fromIndex, toIndex));
    result.put("page", page);
    result.put("size", size);
    result.put("totalItems", totalItems);
    result.put("totalPages", totalPages);
    return result;
  }

  private Booking findBooking(Long bookingId) {
    return bookingRepository.findById(bookingId)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Booking not found"));
  }

  private boolean hasConflict(Long carId, Long ignoredBookingId, LocalDate start, LocalDate end) {
    return bookingRepository.findByCarIdAndStatusIn(carId, HOLDING_STATUSES).stream()
        .filter(other -> !other.getId().equals(ignoredBookingId))
        .anyMatch(other -> tooClose(start, end, other.getStartDate(), other.getEndDate()));
  }

  public Booking createBooking(CreateBookingRequest request) {
    if (request == null || request.getCustomerName() == null || request.getCustomerName().isBlank()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "customerName is required");
    }
    if (request.getCarId() == null) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "carId is required");
    }
    Car car = carRepository.findById(request.getCarId())
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Car not found"));
    LocalDate startDate = parseStrictDate(request.getStartDate(), "startDate");
    LocalDate endDate = parseStrictDate(request.getEndDate(), "endDate");
    if (startDate.isBefore(getToday())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "startDate cannot be in the past");
    }
    if (endDate.isBefore(startDate)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "endDate cannot be before startDate");
    }
    long days = ChronoUnit.DAYS.between(startDate, endDate) + 1;
    if (days > MAX_BOOKING_DAYS) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "A booking lasts at most 30 days");
    }
    if (hasConflict(car.getId(), -1L, startDate, endDate)) {
      throw new ApiException(HttpStatus.CONFLICT, "Car is booked too close to this period (one cleaning day is needed)");
    }

    Booking booking = new Booking();
    booking.setCar(car);
    booking.setCustomerName(request.getCustomerName().trim());
    booking.setStartDate(startDate);
    booking.setEndDate(endDate);
    booking.setRentalFee((int) days * car.getDailyRate());
    booking.setStatus(BookingStatus.BOOKED);
    return bookingRepository.save(booking);
  }

  private static int percentForAddedDay(int dayNumber) {
    return dayNumber <= 2 ? 100 : 75;
  }

  /** Added days 1-2 cost 100% of the daily rate; from the 3rd added day onward, 75%. */
  public static int calculateExtensionFee(int dailyRate, int addedDays) {
    long fee = 0;
    for (int day = 1; day <= addedDays; day++) {
      fee += Math.round(dailyRate * percentForAddedDay(day) / 100.0);
    }
    return (int) fee;
  }

  /** Validates that extraDays is a JSON integer from 1 to MAX_ADDED_DAYS (rejects 2.5, 2.0, "3", null). */
  private int parseExtraDays(JsonNode raw) {
    if (raw == null || raw.isNull()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "extraDays is required");
    }
    if (!raw.isIntegralNumber() || !raw.canConvertToInt()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "extraDays must be a whole number");
    }
    int value = raw.intValue();
    if (value < 1 || value > MAX_ADDED_DAYS) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "extraDays must be between 1 and " + MAX_ADDED_DAYS);
    }
    return value;
  }

  public Map<String, Object> getBookingDetail(Long bookingId) {
    Booking booking = findBooking(bookingId);
    List<BookingExtension> history = bookingExtensionRepository.findByBookingIdOrderByIdAsc(bookingId);
    return Map.of("booking", booking, "history", history);
  }

  public Booking pickUpCar(Long bookingId) {
    Booking booking = findBooking(bookingId);
    if (booking.getStatus() != BookingStatus.BOOKED) {
      throw new ApiException(HttpStatus.CONFLICT, "Only BOOKED bookings can be picked up");
    }
    LocalDate today = getToday();
    long daysSinceStart = ChronoUnit.DAYS.between(booking.getStartDate(), today);
    if (daysSinceStart < 0 || daysSinceStart > MAX_PICKUP_DELAY_DAYS) {
      throw new ApiException(HttpStatus.CONFLICT, "Pick-up is only allowed on the start date or the day after");
    }
    booking.setStatus(BookingStatus.ON_TRIP);
    return bookingRepository.save(booking);
  }

  @Transactional
  public Map<String, Object> extendBooking(Long bookingId, JsonNode rawExtraDays) {
    int addedDays = parseExtraDays(rawExtraDays);
    Booking booking = findBooking(bookingId);
    if (booking.getStatus() != BookingStatus.BOOKED && booking.getStatus() != BookingStatus.ON_TRIP) {
      throw new ApiException(HttpStatus.CONFLICT, "Only BOOKED or ON_TRIP bookings can be extended");
    }
    LocalDate oldEndDate = booking.getEndDate();
    LocalDate today = getToday();
    if (oldEndDate.isBefore(today)) {
      throw new ApiException(HttpStatus.CONFLICT, "Booking is overdue; return the car instead of extending");
    }
    if (booking.getExtensionCount() >= MAX_EXTENSION_COUNT) {
      throw new ApiException(HttpStatus.CONFLICT, "Maximum extension limit (3) reached");
    }
    LocalDate newEndDate = oldEndDate.plusDays(addedDays);
    if (hasConflict(booking.getCar().getId(), booking.getId(), booking.getStartDate(), newEndDate)) {
      throw new ApiException(HttpStatus.CONFLICT, "Car is booked too close to the new end date (one cleaning day is needed)");
    }

    int fee = calculateExtensionFee(booking.getCar().getDailyRate(), addedDays);
    booking.setEndDate(newEndDate);
    booking.setExtensionCount(booking.getExtensionCount() + 1);
    booking.setExtensionFee(booking.getExtensionFee() + fee);
    Booking saved = bookingRepository.save(booking);

    BookingExtension extension = new BookingExtension();
    extension.setBookingId(bookingId);
    extension.setOldEndDate(oldEndDate);
    extension.setNewEndDate(newEndDate);
    extension.setAddedDays(addedDays);
    extension.setFee(fee);
    extension.setCreatedAt(today);
    bookingExtensionRepository.save(extension);

    List<BookingExtension> history = bookingExtensionRepository.findByBookingIdOrderByIdAsc(bookingId);
    return Map.of("booking", saved, "fee", fee, "history", history);
  }

  /** Validates that kmDriven is a non-negative JSON integer (rejects decimals, strings, negatives, null). */
  private int parseKmDriven(JsonNode raw) {
    if (raw == null || raw.isNull()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "kmDriven is required");
    }
    if (!raw.isIntegralNumber() || !raw.canConvertToInt()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "kmDriven must be a whole number");
    }
    int value = raw.intValue();
    if (value < 0) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "kmDriven must be 0 or more");
    }
    return value;
  }

  /** Validates that returnTime is a JSON string strictly matching HH:mm (00:00 to 23:59). */
  private String parseReturnTime(JsonNode raw) {
    if (raw == null || raw.isNull()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "returnTime is required");
    }
    if (!raw.isTextual()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "returnTime must be a string in HH:mm format");
    }
    String value = raw.asText();
    if (!value.matches("^([01]\\d|2[0-3]):[0-5]\\d$")) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "returnTime must be a valid time in HH:mm format (00:00 to 23:59)");
    }
    return value;
  }

  /** Validates that month is strictly formatted as YYYY-MM (01-12). */
  private YearMonth parseReportMonth(String rawMonth) {
    if (rawMonth == null || !rawMonth.matches("^\\d{4}-(0[1-9]|1[0-2])$")) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "month must be a valid YYYY-MM value");
    }
    try {
      return YearMonth.parse(rawMonth);
    } catch (DateTimeParseException ex) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "month is not a valid calendar month");
    }
  }

  /**
   * Computes return charges for a booking.
   * Late days are date-only (TODAY - endDate); returning after 18:00 on endDate incurs 0 late days.
   * Service fee is 4% of subtotal rounded down to the nearest 1,000 VND.
   */
  public static Map<String, Object> calculateReturnCharges(Booking booking, LocalDate today, int kmDriven) {
    long lateDays = Math.max(0L, ChronoUnit.DAYS.between(booking.getEndDate(), today));
    int dailyRate = booking.getCar().getDailyRate();
    int lateFee = (int) (lateDays * LATE_FEE_PERCENT * dailyRate / 100L);

    long rentalDays = ChronoUnit.DAYS.between(booking.getStartDate(), booking.getEndDate()) + 1;
    long freeKm = rentalDays * FREE_KM_PER_DAY;
    long extraKm = Math.max(0L, kmDriven - freeKm);
    int extraKmFee = (int) (extraKm * EXTRA_KM_RATE);

    long subtotal = (long) booking.getRentalFee() + booking.getExtensionFee() + lateFee + extraKmFee;
    int serviceFee = (int) (((subtotal * SERVICE_FEE_PERCENT) / (100L * SERVICE_FEE_ROUNDING_UNIT)) * SERVICE_FEE_ROUNDING_UNIT);
    int totalAmount = (int) (subtotal + serviceFee);

    Map<String, Object> breakdown = new LinkedHashMap<>();
    breakdown.put("lateDays", lateDays);
    breakdown.put("lateFee", lateFee);
    breakdown.put("rentalDays", rentalDays);
    breakdown.put("freeKm", freeKm);
    breakdown.put("extraKm", extraKm);
    breakdown.put("extraKmFee", extraKmFee);
    breakdown.put("subtotal", subtotal);
    breakdown.put("serviceFee", serviceFee);
    breakdown.put("totalAmount", totalAmount);
    return breakdown;
  }

  @Transactional
  public Map<String, Object> returnCar(Long bookingId, JsonNode rawKmDriven, JsonNode rawReturnTime) {
    int kmDriven = parseKmDriven(rawKmDriven);
    String returnTime = parseReturnTime(rawReturnTime);
    Booking booking = findBooking(bookingId);
    if (booking.getStatus() != BookingStatus.ON_TRIP) {
      throw new ApiException(HttpStatus.CONFLICT, "Only ON_TRIP bookings can be returned");
    }

    LocalDate today = getToday();
    Map<String, Object> breakdown = calculateReturnCharges(booking, today, kmDriven);

    booking.setLateFee((int) breakdown.get("lateFee"));
    booking.setKmDriven(kmDriven);
    booking.setExtraKmFee((int) breakdown.get("extraKmFee"));
    booking.setServiceFee((int) breakdown.get("serviceFee"));
    booking.setTotalAmount((int) breakdown.get("totalAmount"));
    booking.setReturnTime(returnTime);
    booking.setReturnedDate(today);
    booking.setStatus(BookingStatus.RETURNED);
    Booking saved = bookingRepository.save(booking);

    Map<String, Object> result = new LinkedHashMap<>();
    result.put("booking", saved);
    result.put("breakdown", breakdown);
    return result;
  }

  public Map<String, Object> getMonthlyReport(String rawMonth) {
    YearMonth targetMonth = parseReportMonth(rawMonth);

    Map<CarType, Integer> counts = new EnumMap<>(CarType.class);
    Map<CarType, Long> revenues = new EnumMap<>(CarType.class);
    for (CarType type : CarType.values()) {
      counts.put(type, 0);
      revenues.put(type, 0L);
    }

    List<Booking> bookings = bookingRepository.findAllByOrderByIdAsc();
    for (Booking booking : bookings) {
      if (booking.getStatus() == BookingStatus.RETURNED
          && booking.getReturnedDate() != null
          && YearMonth.from(booking.getReturnedDate()).equals(targetMonth)) {
        CarType type = booking.getCar().getCarType();
        counts.put(type, counts.get(type) + 1);
        revenues.put(type, revenues.get(type) + booking.getTotalAmount());
      }
    }

    List<Map<String, Object>> byCarType = new ArrayList<>();
    int totalBookings = 0;
    long totalRevenue = 0L;
    for (CarType type : CarType.values()) {
      int count = counts.get(type);
      long revenue = revenues.get(type);
      totalBookings += count;
      totalRevenue += revenue;

      Map<String, Object> row = new LinkedHashMap<>();
      row.put("carType", type.name());
      row.put("count", count);
      row.put("revenue", revenue);
      byCarType.add(row);
    }

    Map<String, Object> result = new LinkedHashMap<>();
    result.put("month", targetMonth.toString());
    result.put("byCarType", byCarType);
    result.put("totalBookings", totalBookings);
    result.put("totalRevenue", totalRevenue);
    return result;
  }
}
