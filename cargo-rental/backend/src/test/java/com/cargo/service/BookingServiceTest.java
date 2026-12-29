package com.cargo.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.cargo.model.Booking;
import com.cargo.model.BookingExtension;
import com.cargo.model.BookingStatus;
import com.cargo.model.Car;
import com.cargo.model.CarType;
import com.cargo.exception.ApiException;
import com.cargo.repository.BookingExtensionRepository;
import com.cargo.repository.BookingRepository;
import com.cargo.repository.CarRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class BookingServiceTest {
  private static final String TODAY = "2026-12-18";

  @Mock
  private BookingRepository bookingRepository;

  @Mock
  private CarRepository carRepository;

  @Mock
  private BookingExtensionRepository bookingExtensionRepository;

  private BookingService bookingService;
  private final ObjectMapper mapper = new ObjectMapper();

  @BeforeEach
  void setUp() {
    bookingService = new BookingService(bookingRepository, carRepository, bookingExtensionRepository, TODAY);
  }

  private Car makeCar(long id, String name, CarType type, int dailyRate) {
    Car car = new Car();
    car.setId(id);
    car.setName(name);
    car.setCarType(type);
    car.setDailyRate(dailyRate);
    return car;
  }

  private Booking makeBooking(long id, Car car, LocalDate start, LocalDate end, int rentalFee, BookingStatus status) {
    Booking b = new Booking();
    b.setId(id);
    b.setCar(car);
    b.setCustomerName("Customer " + id);
    b.setStartDate(start);
    b.setEndDate(end);
    b.setRentalFee(rentalFee);
    b.setStatus(status);
    return b;
  }

  @Test
  void pagination_oneBasedAndFiltersAndOutOfRange() {
    Car sedan = makeCar(1, "Vios", CarType.SEDAN, 700000);
    Car suv = makeCar(2, "Tucson", CarType.SUV, 1000000);
    List<Booking> all = new ArrayList<>();
    for (int i = 1; i <= 12; i++) {
      all.add(makeBooking(i, i % 2 == 0 ? suv : sedan, LocalDate.of(2026, 12, 18), LocalDate.of(2026, 12, 20), 2100000,
          i <= 6 ? BookingStatus.BOOKED : BookingStatus.ON_TRIP));
    }
    when(bookingRepository.findAllByOrderByIdAsc()).thenReturn(all);

    Map<String, Object> page1 = bookingService.listBookings(null, null, "1", "5");
    assertEquals(12, page1.get("totalItems"));
    assertEquals(3, page1.get("totalPages"));
    assertEquals(5, ((List<?>) page1.get("bookings")).size());
    assertEquals(1L, ((List<Booking>) page1.get("bookings")).get(0).getId());

    Map<String, Object> page3 = bookingService.listBookings(null, null, "3", "5");
    assertEquals(2, ((List<?>) page3.get("bookings")).size());
    assertEquals(11L, ((List<Booking>) page3.get("bookings")).get(0).getId());

    Map<String, Object> hugePage = bookingService.listBookings(null, null, "999999999999999999999", "5");
    assertTrue(((List<?>) hugePage.get("bookings")).isEmpty());

    Map<String, Object> filtered = bookingService.listBookings("BOOKED", "SEDAN", "1", "5");
    assertEquals(3, filtered.get("totalItems"));
    assertEquals(1, filtered.get("totalPages"));
  }

  @Test
  void pagination_invalidParametersReturn400() {
    for (String badPage : List.of("0", "-1", "abc", "2.5")) {
      ApiException ex = assertThrows(ApiException.class, () -> bookingService.listBookings(null, null, badPage, "5"));
      assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }
    for (String badSize : List.of("0", "-5", "51", "2.5", "abc")) {
      ApiException ex = assertThrows(ApiException.class, () -> bookingService.listBookings(null, null, "1", badSize));
      assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }
    ApiException badType = assertThrows(ApiException.class, () -> bookingService.listBookings(null, "TRUCK", "1", "5"));
    assertEquals(HttpStatus.BAD_REQUEST, badType.getStatus());
  }

  @Test
  void pickup_validWindowAndConflicts() {
    Car car = makeCar(1, "Vios", CarType.SEDAN, 700000);
    Booking dueToday = makeBooking(1, car, LocalDate.of(2026, 12, 18), LocalDate.of(2026, 12, 20), 2100000, BookingStatus.BOOKED);
    Booking dueYesterday = makeBooking(2, car, LocalDate.of(2026, 12, 17), LocalDate.of(2026, 12, 20), 2800000, BookingStatus.BOOKED);
    Booking future = makeBooking(3, car, LocalDate.of(2026, 12, 19), LocalDate.of(2026, 12, 21), 2100000, BookingStatus.BOOKED);
    Booking tooLate = makeBooking(4, car, LocalDate.of(2026, 12, 15), LocalDate.of(2026, 12, 17), 2100000, BookingStatus.BOOKED);
    Booking onTrip = makeBooking(5, car, LocalDate.of(2026, 12, 18), LocalDate.of(2026, 12, 20), 2100000, BookingStatus.ON_TRIP);

    when(bookingRepository.save(any(Booking.class))).thenAnswer(inv -> inv.getArgument(0));
    when(bookingRepository.findById(1L)).thenReturn(Optional.of(dueToday));
    when(bookingRepository.findById(2L)).thenReturn(Optional.of(dueYesterday));
    when(bookingRepository.findById(3L)).thenReturn(Optional.of(future));
    when(bookingRepository.findById(4L)).thenReturn(Optional.of(tooLate));
    when(bookingRepository.findById(5L)).thenReturn(Optional.of(onTrip));
    when(bookingRepository.findById(999L)).thenReturn(Optional.empty());

    assertEquals(BookingStatus.ON_TRIP, bookingService.pickUpCar(1L).getStatus());
    assertEquals(BookingStatus.ON_TRIP, bookingService.pickUpCar(2L).getStatus());
    assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> bookingService.pickUpCar(3L)).getStatus());
    assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> bookingService.pickUpCar(4L)).getStatus());
    assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class, () -> bookingService.pickUpCar(5L)).getStatus());
    assertEquals(HttpStatus.NOT_FOUND, assertThrows(ApiException.class, () -> bookingService.pickUpCar(999L)).getStatus());
  }

  @Test
  void extensionFee_perDayPricing() {
    assertEquals(800000, BookingService.calculateExtensionFee(800000, 1));
    assertEquals(1600000, BookingService.calculateExtensionFee(800000, 2));
    assertEquals(2200000, BookingService.calculateExtensionFee(800000, 3));
    assertEquals(4600000, BookingService.calculateExtensionFee(800000, 7));
  }

  @Test
  void extendBooking_cleaningDayAndValidationAndNotFound() throws Exception {
    Car car = makeCar(4, "Fortuner", CarType.SUV, 1200000);
    Booking b4 = makeBooking(4, car, LocalDate.of(2026, 12, 15), LocalDate.of(2026, 12, 18), 4800000, BookingStatus.ON_TRIP);
    Booking b5 = makeBooking(5, car, LocalDate.of(2026, 12, 21), LocalDate.of(2026, 12, 23), 3600000, BookingStatus.BOOKED);

    when(bookingRepository.findById(4L)).thenReturn(Optional.of(b4));
    when(bookingRepository.findById(999L)).thenReturn(Optional.empty());
    when(bookingRepository.findByCarIdAndStatusIn(eq(4L), any())).thenReturn(List.of(b4, b5));
    when(bookingRepository.save(any(Booking.class))).thenAnswer(inv -> inv.getArgument(0));
    when(bookingExtensionRepository.save(any(BookingExtension.class))).thenAnswer(inv -> inv.getArgument(0));
    when(bookingExtensionRepository.findByBookingIdOrderByIdAsc(4L)).thenReturn(List.of());

    // Extending by 2 days leaves no cleaning day before b5 (2026-12-21)
    ApiException conflict = assertThrows(ApiException.class,
        () -> bookingService.extendBooking(4L, mapper.readTree("2")));
    assertEquals(HttpStatus.CONFLICT, conflict.getStatus());
    assertEquals(LocalDate.of(2026, 12, 18), b4.getEndDate());
    assertEquals(0, b4.getExtensionFee());

    // Extending by 1 day keeps 2026-12-20 free -> allowed even when endDate == TODAY
    Map<String, Object> ok = bookingService.extendBooking(4L, mapper.readTree("1"));
    assertEquals(1200000, ok.get("fee"));
    assertEquals(LocalDate.of(2026, 12, 19), b4.getEndDate());
    assertEquals(1, b4.getExtensionCount());

    // Non-existent booking -> 404 (not NoSuchElementException)
    ApiException missing = assertThrows(ApiException.class,
        () -> bookingService.extendBooking(999L, mapper.readTree("1")));
    assertEquals(HttpStatus.NOT_FOUND, missing.getStatus());

    // Invalid extraDays -> 400
    for (String badJson : List.of("null", "0", "-1", "11", "2.5", "2.0", "\"3\"", "true")) {
      ApiException bad = assertThrows(ApiException.class,
          () -> bookingService.extendBooking(4L, mapper.readTree(badJson)));
      assertEquals(HttpStatus.BAD_REQUEST, bad.getStatus());
    }
  }

  @Test
  void returnCar_lateFeeExtraKmAndFloorRounding() throws Exception {
    Car tucson = makeCar(5, "Tucson", CarType.SUV, 1000000);
    Booking b6 = makeBooking(6, tucson, LocalDate.of(2026, 12, 14), LocalDate.of(2026, 12, 17), 4000000, BookingStatus.ON_TRIP);
    when(bookingRepository.findById(6L)).thenReturn(Optional.of(b6));
    when(bookingRepository.save(any(Booking.class))).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> res = bookingService.returnCar(6L, mapper.readTree("1029"), mapper.readTree("\"09:00\""));
    Booking saved = (Booking) res.get("booking");
    assertEquals(BookingStatus.RETURNED, saved.getStatus());
    assertEquals(1500000, saved.getLateFee());
    assertEquals(116000, saved.getExtraKmFee());
    assertEquals(224000, saved.getServiceFee());
    assertEquals(5840000, saved.getTotalAmount());
    assertEquals(LocalDate.of(2026, 12, 18), saved.getReturnedDate());
    assertEquals("09:00", saved.getReturnTime());
  }

  @Test
  void returnCar_sameDayAfter1800_noLateFee_selfDecision() throws Exception {
    Car vios = makeCar(1, "Vios", CarType.SEDAN, 700000);
    Booking dueToday = makeBooking(10, vios, LocalDate.of(2026, 12, 16), LocalDate.of(2026, 12, 18), 2100000, BookingStatus.ON_TRIP);
    when(bookingRepository.findById(10L)).thenReturn(Optional.of(dueToday));
    when(bookingRepository.save(any(Booking.class))).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> res = bookingService.returnCar(10L, mapper.readTree("500"), mapper.readTree("\"21:30\""));
    Booking saved = (Booking) res.get("booking");
    assertEquals(0, saved.getLateFee());
    assertEquals(0, saved.getExtraKmFee());
    assertEquals(84000, saved.getServiceFee());
    assertEquals(2184000, saved.getTotalAmount());
    assertEquals("21:30", saved.getReturnTime());
  }

  @Test
  void returnCar_earlyReturnAndInvalidInputs() throws Exception {
    Car vios = makeCar(1, "Vios", CarType.SEDAN, 700000);
    Booking early = makeBooking(11, vios, LocalDate.of(2026, 12, 18), LocalDate.of(2026, 12, 22), 3500000, BookingStatus.ON_TRIP);
    when(bookingRepository.findById(11L)).thenReturn(Optional.of(early));
    when(bookingRepository.save(any(Booking.class))).thenAnswer(inv -> inv.getArgument(0));

    Map<String, Object> res = bookingService.returnCar(11L, mapper.readTree("200"), mapper.readTree("\"10:00\""));
    assertEquals(0, ((Booking) res.get("booking")).getLateFee());

    for (String badKm : List.of("null", "-1", "10.5", "10.0", "\"100\"", "true")) {
      assertEquals(HttpStatus.BAD_REQUEST,
          assertThrows(ApiException.class, () -> bookingService.returnCar(11L, mapper.readTree(badKm), mapper.readTree("\"09:00\""))).getStatus());
    }
    for (String badTime : List.of("null", "\"24:00\"", "\"9:00\"", "\"9.00\"", "\"12:60\"", "900")) {
      assertEquals(HttpStatus.BAD_REQUEST,
          assertThrows(ApiException.class, () -> bookingService.returnCar(11L, mapper.readTree("100"), mapper.readTree(badTime))).getStatus());
    }
  }

  @Test
  void monthlyReport_filtersByReturnedDateAndZeroFillsTypes() {
    Car sedan = makeCar(1, "City", CarType.SEDAN, 750000);
    Car mpv = makeCar(2, "Carnival", CarType.MPV, 1500000);
    Booking decByReturn = makeBooking(18, mpv, LocalDate.of(2026, 11, 27), LocalDate.of(2026, 11, 30), 6000000, BookingStatus.RETURNED);
    decByReturn.setReturnedDate(LocalDate.of(2026, 12, 1));
    decByReturn.setTotalAmount(8580000);

    Booking novReturned = makeBooking(15, sedan, LocalDate.of(2026, 11, 3), LocalDate.of(2026, 11, 5), 2100000, BookingStatus.RETURNED);
    novReturned.setReturnedDate(LocalDate.of(2026, 11, 5));
    novReturned.setTotalAmount(2184000);

    Booking notReturned = makeBooking(1, sedan, LocalDate.of(2026, 12, 18), LocalDate.of(2026, 12, 20), 2100000, BookingStatus.BOOKED);

    when(bookingRepository.findAllByOrderByIdAsc()).thenReturn(List.of(decByReturn, novReturned, notReturned));

    Map<String, Object> report = bookingService.getMonthlyReport("2026-12");
    assertEquals(1, report.get("totalBookings"));
    assertEquals(8580000L, report.get("totalRevenue"));
    List<Map<String, Object>> rows = (List<Map<String, Object>>) report.get("byCarType");
    assertEquals(3, rows.size());
    assertEquals(0, rows.get(0).get("count")); // SEDAN
    assertEquals(0, rows.get(1).get("count")); // SUV
    assertEquals(1, rows.get(2).get("count")); // MPV

    for (String badMonth : List.of("", "2026-13", "2026-00", "11-2026", "abc")) {
      assertEquals(HttpStatus.BAD_REQUEST,
          assertThrows(ApiException.class, () -> bookingService.getMonthlyReport(badMonth)).getStatus());
    }
  }
}
