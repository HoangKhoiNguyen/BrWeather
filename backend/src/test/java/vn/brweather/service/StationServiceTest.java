package vn.brweather.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;

import vn.brweather.model.StationHistory;
import vn.brweather.repository.StationRepository;

/** US2.3: history over 1, 3 or 7 days, one slot per hour, gaps null. */
class StationServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-07T09:25:00Z");

    private static final class StubRepo extends StationRepository {
        Instant askedFrom;
        Instant askedTo;

        StubRepo() {
            super(null, 3);
        }

        @Override
        public boolean exists(long stationId) {
            return stationId == 1;
        }

        @Override
        public Map<Instant, Double> findHourlyPm25(long stationId, Instant from, Instant to) {
            askedFrom = from;
            askedTo = to;
            Map<Instant, Double> m = new HashMap<>();
            m.put(Instant.parse("2026-12-07T09:00:00Z"), 42.0);
            m.put(Instant.parse("2026-12-04T10:00:00Z"), 30.0);
            return m;
        }
    }

    @Test
    void threeDaysGive72HourlySlotsEndingAtTheCurrentHour() {
        StubRepo repo = new StubRepo();
        StationHistory h = new StationService(repo).history(1, 3, NOW).orElseThrow();
        assertEquals(72, h.points().size());
        assertEquals(Instant.parse("2026-12-04T10:00:00Z"), h.points().get(0).time());
        assertEquals(30.0, h.points().get(0).value());
        assertEquals(Instant.parse("2026-12-07T09:00:00Z"), h.points().get(71).time());
        assertEquals(42.0, h.points().get(71).value());
        assertNull(h.points().get(1).value(), "hour without a measurement is null, never 0");
        assertEquals(Instant.parse("2026-12-07T10:00:00Z"), repo.askedTo);
        assertEquals("observed", h.kind());
    }

    @Test
    void sevenAndOneDays() {
        assertEquals(168, new StationService(new StubRepo()).history(1, 7, NOW).orElseThrow().points().size());
        assertEquals(24, new StationService(new StubRepo()).history(1, 1, NOW).orElseThrow().points().size());
    }

    @Test
    void otherDayCountsAreRejectedAndUnknownStationIsEmpty() {
        assertThrows(IllegalArgumentException.class, () -> new StationService(new StubRepo()).history(1, 2, NOW));
        assertThrows(IllegalArgumentException.class, () -> new StationService(new StubRepo()).history(1, 30, NOW));
        assertTrue(new StationService(new StubRepo()).history(99, 1, NOW).isEmpty());
    }
}
