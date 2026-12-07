package vn.brweather.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import vn.brweather.model.Weather;
import vn.brweather.repository.WeatherRepository;
import vn.brweather.repository.WeatherRepository.HourRow;

/** Bug #176: the "current" block comes from Open-Meteo's current values, not from the nearest hourly row. */
class WeatherServiceTest {

    private static final double LAT = 21.0285;
    private static final double LON = 105.8542;

    /** Repository stub: one snapshot at the request point, hourly rows around now, optional current block. */
    private static final class StubRepo extends WeatherRepository {
        private final Optional<HourRow> current;
        private final List<HourRow> hours = new ArrayList<>();

        StubRepo(Optional<HourRow> current) {
            super(null);
            this.current = current;
            Instant start = Instant.now().minus(Duration.ofHours(3)).truncatedTo(java.time.temporal.ChronoUnit.HOURS);
            for (int i = 0; i < 48; i++) {
                hours.add(new HourRow(start.plus(Duration.ofHours(i)), 26.3, 26.0, 80.0, 0.0, 20.0, 3, 9.0, 90.0, 1.0));
            }
        }

        @Override
        public List<Snapshot> findLatestPerPoint(Instant since) {
            return List.of(new Snapshot(7L, LAT, LON, Instant.now(), "open-meteo"));
        }

        @Override
        public List<HourRow> findHours(long snapshotId) {
            return hours;
        }

        @Override
        public Optional<HourRow> findCurrent(long snapshotId) {
            return current;
        }

        @Override
        public List<Instant> findSunEvents(long snapshotId, boolean sunrise) {
            return List.of();
        }

        @Override
        public Optional<String> findThresholdFlags(long snapshotId) {
            return Optional.empty();
        }
    }

    @Test
    void currentComesFromTheSnapshotCurrentBlock() {
        Instant validTime = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MINUTES);
        HourRow fromOpenMeteo = new HourRow(validTime, 27.0, 31.5, 78.0, 0.1, null, 1, 8.9, 135.0, 3.6);
        Weather w = new WeatherService(new StubRepo(Optional.of(fromOpenMeteo)), 25).at(LAT, LON).orElseThrow();
        assertEquals(27.0, w.current().temperatureC());
        assertEquals(135.0, w.current().windDirectionDeg());
        assertEquals(validTime, w.validTime());
    }

    @Test
    void withoutCurrentBlockTheNearestHourIsUsed() {
        Weather w = new WeatherService(new StubRepo(Optional.empty()), 25).at(LAT, LON).orElseThrow();
        assertEquals(26.3, w.current().temperatureC());
    }
}
