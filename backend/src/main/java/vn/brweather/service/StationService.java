package vn.brweather.service;

import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Service;

import vn.brweather.model.PmForecast;
import vn.brweather.model.SeriesPoint;
import vn.brweather.model.StationDetail;
import vn.brweather.model.StationHistory;
import vn.brweather.model.StationSummary;
import vn.brweather.repository.StationRepository;
import vn.brweather.repository.StationRepository.ForecastIssue;
import vn.brweather.util.Geo;
import vn.brweather.util.HourlySeries;

@Service
public class StationService {

    static final int HISTORY_HOURS = 24;
    static final Duration ANOMALY_WINDOW = Duration.ofDays(14);
    /** US2.3: the app offers 1, 3 and 7 days. */
    static final java.util.Set<Integer> HISTORY_DAYS = java.util.Set.of(1, 3, 7);

    private final StationRepository repo;

    public StationService(StationRepository repo) {
        this.repo = repo;
    }

    /** Active stations sorted nearest first, each with distanceKm from (lat, lon). */
    public List<StationSummary> listByDistance(double lat, double lon) {
        Geo.requireValid(lat, lon);
        return repo.findActiveWithLatest().stream()
                .map(s -> s.withDistanceKm(Geo.roundKm(Geo.distanceKm(lat, lon, s.lat(), s.lon()))))
                .sorted(Comparator.comparingDouble(StationSummary::distanceKm).thenComparing(StationSummary::name))
                .toList();
    }

    public Optional<StationSummary> nearest(double lat, double lon) {
        return listByDistance(lat, lon).stream().findFirst();
    }

    /**
     * Nearest station that actually has a PM2.5 reading: prefers a fresh ("ok") station, else falls back
     * to the nearest station with a last-known ("stale") reading, else the geometrically nearest station.
     */
    public Optional<StationSummary> nearestWithData(double lat, double lon) {
        List<StationSummary> sorted = listByDistance(lat, lon);
        return sorted.stream()
                .filter(s -> s.latest() != null && "ok".equals(s.latest().status()) && s.latest().pm25() != null)
                .findFirst()
                .or(() -> sorted.stream()
                        .filter(s -> s.latest() != null && s.latest().pm25() != null)
                        .findFirst())
                .or(() -> sorted.stream().findFirst());
    }

    /** Latest forecast issue; empty only when the station does not exist. */
    public Optional<PmForecast> forecast(long stationId) {
        if (!repo.exists(stationId)) {
            return Optional.empty();
        }
        Instant from = HourlySeries.floorHour(Instant.now());
        Optional<ForecastIssue> issue = repo.findLatestForecastIssue(stationId);
        if (issue.isEmpty()) {
            return Optional.of(PmForecast.unavailable(stationId));
        }
        List<SeriesPoint> points = repo.findForecastPoints(stationId, issue.get().issuedAt(), from);
        if (points.isEmpty()) {
            // The latest issue is entirely in the past: the forecast job has stopped, do not show old values.
            return Optional.of(PmForecast.unavailable(stationId));
        }
        return Optional.of(new PmForecast(stationId, true, issue.get().issuedAt(),
                issue.get().modelVersion(), "forecast", points));
    }

    /**
     * Hourly PM2.5 of the last {@code days} days up to and including the current hour; empty when the station
     * does not exist. Throws IllegalArgumentException (400) for any other number of days than 1, 3 or 7.
     */
    public Optional<StationHistory> history(long stationId, int days, Instant now) {
        if (!HISTORY_DAYS.contains(days)) {
            throw new IllegalArgumentException("days must be 1, 3 or 7");
        }
        if (!repo.exists(stationId)) {
            return Optional.empty();
        }
        int hours = days * 24;
        Instant end = HourlySeries.floorHour(now).plus(Duration.ofHours(1));
        Instant start = end.minus(Duration.ofHours(hours));
        List<SeriesPoint> points = HourlySeries.fill(repo.findHourlyPm25(stationId, start, end), start, hours);
        return Optional.of(new StationHistory(stationId, days, "µg/m³", "OpenAQ", "observed", points));
    }

    /** Anomalies of a station that started since {@code since} (route conditions, US9.1). */
    public List<StationDetail.Anomaly> anomaliesSince(long stationId, Instant since) {
        return repo.findAnomaliesSince(stationId, since);
    }

    /** History (last 24 h, null gaps), forecast and recent anomalies; empty when the station does not exist. */
    public Optional<StationDetail> detail(long stationId) {
        Optional<PmForecast> fc = forecast(stationId);
        if (fc.isEmpty()) {
            return Optional.empty();
        }
        Instant now = Instant.now();
        Instant end = HourlySeries.floorHour(now).plus(Duration.ofHours(1));
        Instant start = end.minus(Duration.ofHours(HISTORY_HOURS));
        List<SeriesPoint> history = HourlySeries.fill(repo.findHourlyPm25(stationId, start, end), start, HISTORY_HOURS);
        PmForecast f = fc.get();
        return Optional.of(new StationDetail(history, f.points(), f.issuedAt(), f.modelVersion(),
                repo.findAnomaliesSince(stationId, now.minus(ANOMALY_WINDOW)),
                repo.findForecastAccuracy(stationId, f.modelVersion()).orElse(null)));
    }
}
