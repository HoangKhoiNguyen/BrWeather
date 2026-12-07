package vn.brweather.alerts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;

import com.fasterxml.jackson.databind.JsonNode;

import org.junit.jupiter.api.Test;

import vn.brweather.model.PmForecast;
import vn.brweather.model.SeriesPoint;
import vn.brweather.model.StationSummary;
import vn.brweather.rules.RulesStore;

/** US7.1: alert decisions and 60-minute deduplication follow rules/alert_cases.json (T7.1-5). */
class AlertTest {

    private static Double num(JsonNode n) {
        return n == null || n.isNull() || n.isMissingNode() ? null : n.asDouble();
    }

    @Test
    void sharedCaseTable() {
        JsonNode cases = RulesStore.read(Path.of("..", "rules", "alert_cases.json")).path("cases");
        int n = 0;
        for (JsonNode c : cases) {
            JsonNode sub = c.path("subscription");
            Instant lastSent = null;
            int i = 0;
            for (JsonNode e : c.path("events")) {
                Instant at = OffsetDateTime.parse(e.path("evaluated_at").asText().replace("Z", "+00:00")).toInstant();
                JsonNode q = e.get("observed_quality_flag");
                AlertEvaluator.Check check = new AlertEvaluator.Check(at, num(e.get("observed_pm25")),
                        num(e.get("observed_age_hours")), q == null || q.isNull() ? null : q.asText(),
                        num(e.get("forecast_max_pm25")));
                AlertEvaluator.Decision d = AlertEvaluator.decide(sub.path("enabled").asBoolean(),
                        sub.path("pm25_threshold").asDouble(), sub.path("use_forecast").asBoolean(), check, lastSent,
                        Duration.ofMinutes(60));
                if (d.emitted() && !d.suppressed()) {
                    lastSent = at;
                }
                JsonNode exp = c.path("expected").path(i);
                String id = c.path("case_id").asText() + " #" + i;
                assertEquals(exp.path("emitted").asBoolean(), d.emitted(), id);
                assertEquals(exp.path("suppressed").asBoolean(), d.suppressed(), id);
                JsonNode k = exp.get("trigger_kind");
                assertEquals(k == null || k.isNull() ? null : k.asText(), d.triggerKind(), id);
                i++;
            }
            n++;
        }
        assertEquals(11, n);
    }

    static final Instant NOW = Instant.parse("2026-12-07T09:20:00Z");
    static final StationSummary ST = new StationSummary(7, "Minh Khai", 21.0, 105.7, 3.25,
            new StationSummary.Latest(64.0, "µg/m³", NOW, "OpenAQ", "observed", "high", null, "ok"));

    @Test
    void reasonSaysWhereWhenAndThreshold() {
        assertEquals("PM2.5 đo tại trạm Minh Khai (cách 3,2 km) là 64 µg/m³ lúc 15:00 ngày 07/12, vượt ngưỡng 50 µg/m³ "
                + "bạn đặt.", AlertService.reason("observed", ST, 64.0, Instant.parse("2026-12-07T08:00:00Z"), 50));
        String f = AlertService.reason("forecast", ST, 81.5, Instant.parse("2026-12-07T12:00:00Z"), 80);
        assertEquals("Dự báo PM2.5 tại trạm Minh Khai (cách 3,2 km) lên 81,5 µg/m³ lúc 19:00 ngày 07/12, vượt ngưỡng 80 "
                + "µg/m³ bạn đặt. Đây là dự báo, có thể sai.", f);
    }

    @Test
    void forecastPeakLooksOnlyAtTheNextSixHours() {
        List<SeriesPoint> pts = List.of(
                new SeriesPoint(Instant.parse("2026-12-07T10:00:00Z"), 40.0),
                new SeriesPoint(Instant.parse("2026-12-07T13:00:00Z"), 70.0),
                new SeriesPoint(Instant.parse("2026-12-07T16:00:00Z"), 95.0)); // 6 h 40 min ahead: outside
        PmForecast fc = new PmForecast(7, true, NOW, "persistence-v1", "forecast", pts);
        assertEquals(70.0, AlertService.forecastPeak(fc, NOW).value());
        assertNull(AlertService.forecastPeak(PmForecast.unavailable(7), NOW));
    }

    @Test
    void readingAgeFeedsTheStaleRule() {
        AlertEvaluator.Check c = AlertService.check(
                new AlertRepository.Reading(70.0, NOW.minus(Duration.ofHours(4)), "ok"), null, NOW);
        assertEquals(4.0, c.observedAgeHours());
        AlertEvaluator.Decision d = AlertEvaluator.decide(true, 50, false, c, null, Duration.ofMinutes(60));
        assertEquals(false, d.emitted(), "a reading older than 3 hours never triggers an alert");
    }

    @Test
    void subscriptionsAreValidated() {
        AlertModels.Subscription ok = new AlertModels.Subscription(null, "Nhà", 21.0, 105.8, 50.0, true, true);
        vn.brweather.controller.DeviceControllerAccess.validate(List.of(ok));
        assertThrows(IllegalArgumentException.class, () -> vn.brweather.controller.DeviceControllerAccess
                .validate(List.of(new AlertModels.Subscription(null, " ", 21.0, 105.8, 50.0, true, true))));
        assertThrows(IllegalArgumentException.class, () -> vn.brweather.controller.DeviceControllerAccess
                .validate(List.of(new AlertModels.Subscription(null, "Nhà", 21.0, 105.8, 1.0, true, true))));
        assertThrows(IllegalArgumentException.class,
                () -> vn.brweather.controller.DeviceControllerAccess.validate(List.of(ok, ok, ok, ok, ok, ok)));
    }
}
