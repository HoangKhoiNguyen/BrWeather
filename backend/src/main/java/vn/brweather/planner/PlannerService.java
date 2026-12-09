package vn.brweather.planner;

import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;

import vn.brweather.model.PmForecast;
import vn.brweather.model.SeriesPoint;
import vn.brweather.model.StationSummary;
import vn.brweather.model.Weather;
import vn.brweather.service.StationService;
import vn.brweather.service.WeatherAggregator;
import vn.brweather.service.WeatherService;

/**
 * POST /api/v1/recommendations (US8.1, T8.1-3): best windows to go out within the next 24 hours. Hourly inputs:
 * PM2.5 = the nearest station's latest forecast (the current hour uses the latest reading when it is fresh),
 * rain probability and temperature = the Open-Meteo forecast. Hours without data are left out, never 0.
 */
@Service
public class PlannerService {

    public record Request(Double lat, Double lon, Integer durationMinutes, Integer windowStartHour,
            Integer windowEndHour) {
    }

    public record Option(Instant start, Instant end, double pm25, double rainPct, double temperatureC, String reason) {
    }

    /** Matches the app's RecommendationResult; explanation is a fixed sentence, so usedFallback is true. */
    public record Response(List<Option> options, String explanation, boolean usedFallback, String emptyReason,
            String message, String stationName, Double stationDistanceKm, Instant pm25IssuedAt,
            Instant weatherIssuedAt) {
    }

    static final String EXPLANATION = "Các khung giờ được xếp theo bụi mịn PM2.5 dự báo, khả năng mưa và độ chênh so với "
            + "24°C, tính trên toàn bộ thời lượng bạn chọn. Đây là gợi ý theo dự báo, không phải bảo đảm an toàn "
            + "sức khỏe.";

    private final StationService stations;
    private final WeatherService weather;

    public PlannerService(StationService stations, WeatherService weather) {
        this.stations = stations;
        this.weather = weather;
    }

    public Response plan(Request req) {
        validate(req);
        Instant now = Instant.now();
        StationSummary nearest = null;
        PmForecast fc = null;
        // Prefer the nearest station that actually has an available PM2.5 forecast (skipping offline stations)
        for (StationSummary candidate : stations.listByDistance(req.lat(), req.lon())) {
            PmForecast candidateFc = stations.forecast(candidate.id()).orElse(null);
            if (candidateFc != null && candidateFc.available()) {
                nearest = candidate;
                fc = candidateFc;
                break;
            }
        }
        if (nearest == null) {
            nearest = stations.nearestWithData(req.lat(), req.lon()).orElse(null);
            fc = nearest == null ? null : stations.forecast(nearest.id()).orElse(null);
        }
        Weather w = weather.at(req.lat(), req.lon()).orElse(null);
        return plan(req, nearest, fc, w, now);
    }

    static void validate(Request req) {
        if (req == null || req.lat() == null || req.lon() == null || req.durationMinutes() == null
                || req.windowStartHour() == null || req.windowEndHour() == null) {
            throw new IllegalArgumentException("lat, lon, durationMinutes, windowStartHour, windowEndHour are required");
        }
        if (req.durationMinutes() < 15 || req.durationMinutes() > 8 * 60) {
            throw new IllegalArgumentException("durationMinutes must be between 15 and 480");
        }
        if (req.windowStartHour() < 0 || req.windowStartHour() > 23 || req.windowEndHour() < 0
                || req.windowEndHour() > 24) {
            throw new IllegalArgumentException("window hours must be 0..23 (end up to 24)");
        }
    }

    /**
     * The window within the next 24 hours, as [start, start + hours): today's window when it has not ended yet
     * (starting at the current hour if it is already running), otherwise tomorrow's (Vietnam time).
     */
    record Window(Instant start, int hours) {
    }

    static Window window(int startHour, int length, Instant now) {
        ZonedDateTime local = now.atZone(WeatherAggregator.VN).truncatedTo(ChronoUnit.HOURS);
        for (int dayBack = 1; dayBack >= 0; dayBack--) {
            // dayBack = 1 covers a window that started yesterday and crosses midnight (e.g. 22 -> 2)
            ZonedDateTime start = local.withHour(startHour).minusDays(dayBack);
            ZonedDateTime end = start.plusHours(length);
            if (!local.isBefore(start) && local.isBefore(end)) {
                return new Window(local.toInstant(), (int) Duration.between(local, end).toHours());
            }
        }
        ZonedDateTime start = local.withHour(startHour);
        if (start.isBefore(local)) {
            start = start.plusDays(1);
        }
        return new Window(start.toInstant(), length);
    }

    static Response plan(Request req, StationSummary nearest, PmForecast fc, Weather w, Instant now) {
        int length = req.windowEndHour() - req.windowStartHour();
        if (length <= 0) {
            length += 24; // a window that crosses midnight, e.g. 22 -> 2
        }
        int durationHours = (int) Math.ceil(req.durationMinutes() / 60.0);
        Window win = window(req.windowStartHour(), length, now);
        Instant start = win.start();
        length = win.hours();

        Map<Instant, Double> pm = new HashMap<>();
        if (fc != null && fc.available() && fc.points() != null) {
            for (SeriesPoint p : fc.points()) {
                pm.put(p.time(), p.value());
            }
        }
        Instant thisHour = now.truncatedTo(ChronoUnit.HOURS);
        if (nearest != null && "ok".equals(nearest.latest().status()) && nearest.latest().pm25() != null) {
            pm.putIfAbsent(thisHour, nearest.latest().pm25());
        }
        Map<Instant, Weather.Hour> wx = new HashMap<>();
        if (w != null) {
            w.hourly().forEach(h -> wx.put(h.time(), h));
        }
        List<PlannerEngine.Slot> slots = new ArrayList<>();
        for (int i = 0; i < length; i++) {
            Instant t = start.plus(Duration.ofHours(i));
            Weather.Hour h = wx.get(t);
            slots.add(new PlannerEngine.Slot(i, pm.get(t), h == null ? null : h.precipitationProbPct(),
                    h == null ? null : h.temperatureC()));
        }
        PlannerEngine.Result r = PlannerEngine.rank(durationHours, 0, length, slots);
        List<Option> options = r.options().stream()
                .map(o -> new Option(start.plus(Duration.ofHours(o.startHour())),
                        start.plus(Duration.ofHours(o.startHour())).plus(Duration.ofMinutes(req.durationMinutes())),
                        o.avgPm25(), o.maxRainProbPct(), o.avgTemperatureC(), o.reason()))
                .toList();
        return new Response(options, EXPLANATION, true, r.emptyReason(), r.message(),
                nearest == null ? null : nearest.name(), nearest == null ? null : nearest.distanceKm(),
                fc == null ? null : fc.issuedAt(), w == null ? null : w.fetchedAt());
    }
}
