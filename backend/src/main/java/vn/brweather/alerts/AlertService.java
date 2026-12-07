package vn.brweather.alerts;

import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import vn.brweather.model.PmForecast;
import vn.brweather.model.SeriesPoint;
import vn.brweather.model.StationSummary;
import vn.brweather.push.PushSender;
import vn.brweather.rules.RecommendationEngine;
import vn.brweather.service.StationService;
import vn.brweather.service.WeatherAggregator;

/**
 * Hourly alert evaluation (US7.1, T7.1-3): for every enabled subscription, compare the nearest station's latest
 * reading (and, when asked, its forecast for the next FORECAST_HOURS) with the threshold, and record the alert
 * with its reason. Runs at minute 20, after the pipeline's hourly run at minute 10.
 */
@Service
public class AlertService {

    static final int FORECAST_HOURS = 6;
    private static final Logger log = LoggerFactory.getLogger(AlertService.class);
    private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm 'ngày' dd/MM");

    private final AlertRepository repo;
    private final StationService stations;
    private final Duration dedup;
    private final PushSender push;

    public AlertService(AlertRepository repo, StationService stations,
            @Value("${brweather.alert-dedup-minutes:60}") long dedupMinutes, PushSender push) {
        this.repo = repo;
        this.stations = stations;
        this.dedup = Duration.ofMinutes(dedupMinutes);
        this.push = push;
    }

    @Scheduled(cron = "0 20 * * * *")
    public void checkAll() {
        int n = 0;
        for (AlertRepository.Row s : repo.enabledSubscriptions()) {
            try {
                n += check(s, Instant.now()) ? 1 : 0;
            } catch (RuntimeException e) {
                log.warn("alert check failed for subscription {}", s.id(), e);
            }
        }
        log.info("alert check: {} alerts", n);
    }

    /** Check the subscriptions of one device now (used by the app's "Kiểm tra ngay" and by QA). */
    public int checkDevice(UUID deviceId) {
        int n = 0;
        for (AlertRepository.Row s : repo.subscriptions(deviceId)) {
            n += check(s, Instant.now()) ? 1 : 0;
        }
        return n;
    }

    /** @return true when a (non-suppressed) alert was sent */
    boolean check(AlertRepository.Row s, Instant now) {
        StationSummary st = stations.nearest(s.lat(), s.lon()).orElse(null);
        if (st == null) {
            return false;
        }
        AlertRepository.Reading reading = repo.latestReading(st.id()).orElse(null);
        SeriesPoint peak = forecastPeak(stations.forecast(st.id()).orElse(null), now);
        AlertEvaluator.Check c = check(reading, peak, now);
        AlertEvaluator.Decision d = AlertEvaluator.decide(s.enabled(), s.pm25Threshold(), s.useForecast(), c,
                repo.lastSentAt(s.id()).orElse(null), dedup);
        if (!d.emitted()) {
            return false;
        }
        boolean observed = "observed".equals(d.triggerKind());
        Double value = observed ? reading.value() : peak.value();
        Instant dataTime = observed ? reading.measuredAt() : peak.time();
        String reason = reason(d.triggerKind(), st, value, dataTime, s.pm25Threshold());
        long id = repo.insertEvent(s.id(), st.id(), value, reason, d.suppressed(), d.triggerKind(), dataTime, now);
        if (!d.suppressed()) {
            // US7.2: the same 60-minute deduplication applies, since only alerts that were not suppressed are pushed
            notifyDevice(s, id, reason);
        }
        return !d.suppressed();
    }

    /** Push one alert to the device when push is on for it; a push failure never undoes the in-app alert. */
    void notifyDevice(AlertRepository.Row s, long alertId, String reason) {
        if (!push.enabled()) {
            return;
        }
        repo.pushToken(s.deviceId()).ifPresent(token -> {
            PushSender.Result r = push.send(token, pushTitle(s.label()), reason,
                    Map.of("type", "pm25_alert", "alertId", Long.toString(alertId)));
            if (r == PushSender.Result.INVALID_TOKEN) {
                repo.clearPushToken(s.deviceId());
            }
        });
    }

    static String pushTitle(String label) {
        return "Cảnh báo PM2.5" + (label == null || label.isBlank() ? "" : ": " + label);
    }

    /** US7.2 (T7.2-4): a labelled test notification, to check a phone receives pushes with the app closed. */
    public PushSender.Result sendTest(UUID deviceId) {
        if (!push.enabled()) {
            return PushSender.Result.DISABLED;
        }
        return repo.pushToken(deviceId).map(token -> {
            PushSender.Result r = push.send(token, "brWeather: thông báo thử",
                    "Đây là thông báo thử, không phải cảnh báo thật. Chạm để mở danh sách cảnh báo.",
                    Map.of("type", "test"));
            if (r == PushSender.Result.INVALID_TOKEN) {
                repo.clearPushToken(deviceId);
            }
            return r;
        }).orElse(PushSender.Result.INVALID_TOKEN);
    }

    /** Highest forecast point in (now, now + FORECAST_HOURS]; null when there is no forecast. */
    static SeriesPoint forecastPeak(PmForecast fc, Instant now) {
        if (fc == null || !fc.available() || fc.points() == null) {
            return null;
        }
        Instant until = now.plus(Duration.ofHours(FORECAST_HOURS));
        return fc.points().stream()
                .filter(p -> p.value() != null && p.time().isAfter(now) && !p.time().isAfter(until))
                .max(java.util.Comparator.comparingDouble(SeriesPoint::value)).orElse(null);
    }

    static AlertEvaluator.Check check(AlertRepository.Reading r, SeriesPoint peak, Instant now) {
        Double age = r == null || r.measuredAt() == null ? null
                : Duration.between(r.measuredAt(), now).toMinutes() / 60.0;
        return new AlertEvaluator.Check(now, r == null ? null : r.value(), age, r == null ? null : r.qualityFlag(),
                peak == null ? null : peak.value());
    }

    /** Vietnamese reason shown with the alert; always says where the number comes from and when. */
    static String reason(String kind, StationSummary st, Double value, Instant at, double threshold) {
        String when = at.atZone(WeatherAggregator.VN).format(HM);
        String v = RecommendationEngine.fmt(value);
        String t = RecommendationEngine.fmt(threshold);
        String where = "trạm " + st.name() + " (cách " + RecommendationEngine.fmt(st.distanceKm()) + " km)";
        return "observed".equals(kind)
                ? "PM2.5 đo tại " + where + " là " + v + " µg/m³ lúc " + when + ", vượt ngưỡng " + t + " µg/m³ bạn đặt."
                : "Dự báo PM2.5 tại " + where + " lên " + v + " µg/m³ lúc " + when + ", vượt ngưỡng " + t
                        + " µg/m³ bạn đặt. Đây là dự báo, có thể sai.";
    }

    public List<AlertModels.AlertEvent> recent(UUID deviceId, int days) {
        return repo.events(deviceId, Instant.now().minus(Duration.ofDays(days)));
    }
}
