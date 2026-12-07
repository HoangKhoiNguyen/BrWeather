package vn.brweather.planner;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import com.fasterxml.jackson.databind.JsonNode;

import org.junit.jupiter.api.Test;

import vn.brweather.model.PmForecast;
import vn.brweather.model.SeriesPoint;
import vn.brweather.model.StationSummary;
import vn.brweather.model.Weather;
import vn.brweather.rules.RulesStore;

/** US8.1: the Java ranking gives the results of the shared table rules/planner_cases.json (T8.1-6). */
class PlannerTest {

    private static Double num(JsonNode n) {
        return n == null || n.isNull() || n.isMissingNode() ? null : n.asDouble();
    }

    @Test
    void sharedCaseTable() {
        JsonNode cases = RulesStore.read(Path.of("..", "rules", "planner_cases.json")).path("cases");
        int n = 0;
        for (JsonNode c : cases) {
            List<PlannerEngine.Slot> slots = new ArrayList<>();
            for (JsonNode s : c.path("slots")) {
                slots.add(new PlannerEngine.Slot(s.path("hour").asInt(), num(s.get("pm25")), num(s.get("rain_prob_pct")),
                        num(s.get("temperature_c"))));
            }
            JsonNode req = c.path("request");
            PlannerEngine.Result r = PlannerEngine.rank(req.path("duration_hours").asInt(),
                    req.path("window_start_hour").asInt(), req.path("window_end_hour").asInt(), slots);
            String id = c.path("case_id").asText();
            List<Integer> expected = new ArrayList<>();
            c.path("expected_top_start_hours").forEach(h -> expected.add(h.asInt()));
            assertEquals(expected, r.options().stream().map(PlannerEngine.Option::startHour).toList(), id);
            JsonNode er = c.path("expected_empty_reason");
            assertEquals(er.isNull() || er.isMissingNode() ? null : er.asText(), r.emptyReason(), id);
            n++;
        }
        assertEquals(10, n);
    }

    @Test
    void reasonQuotesTheFiguresLikePython() {
        PlannerEngine.Result r = PlannerEngine.rank(1, 6, 7, List.of(new PlannerEngine.Slot(6, 20.0, 10.0, 24.0)));
        assertEquals("PM2.5 TB 20.0 µg/m³, khả năng mưa cao nhất 10%, nhiệt độ TB 24.0°C.", r.options().get(0).reason());
    }

    // 2026-12-07 23:30 UTC = 06:30 on 08/12 in Vietnam
    static final Instant NOW = Instant.parse("2026-12-07T23:30:00Z");

    @Test
    void windowAlreadyRunningStartsAtTheCurrentHour() {
        PlannerService.Window w = PlannerService.window(5, 4, NOW); // 5-9h, now 06:30
        assertEquals(Instant.parse("2026-12-07T23:00:00Z"), w.start());
        assertEquals(3, w.hours());
        PlannerService.Window later = PlannerService.window(14, 4, NOW); // 14-18h today
        assertEquals(Instant.parse("2026-12-08T07:00:00Z"), later.start());
        PlannerService.Window tomorrow = PlannerService.window(4, 2, NOW); // 4-6h already over -> tomorrow
        assertEquals(Instant.parse("2026-12-08T21:00:00Z"), tomorrow.start());
    }

    @Test
    void endToEndUsesForecastAndWeatherAndSkipsMissingHours() {
        Instant start = Instant.parse("2026-12-08T07:00:00Z"); // 14:00 VN
        List<SeriesPoint> pm = new ArrayList<>();
        List<Weather.Hour> wx = new ArrayList<>();
        for (int i = 0; i < 24; i++) {
            Instant t = Instant.parse("2026-12-08T00:00:00Z").plus(Duration.ofHours(i));
            pm.add(new SeriesPoint(t, t.equals(start.plus(Duration.ofHours(1))) ? null : 40.0));
            wx.add(new Weather.Hour(t, 25.0, t.equals(start.plus(Duration.ofHours(3))) ? 90.0 : 10.0, 0.0, 5.0, 90.0, 1,
                    List.of()));
        }
        PmForecast fc = new PmForecast(1, true, NOW, "persistence-v1", "forecast", pm);
        StationSummary st = new StationSummary(1, "Trạm A", 21.0, 105.8, 2.0,
                new StationSummary.Latest(40.0, "µg/m³", NOW, "OpenAQ", "observed", "high", null, "ok"));
        Weather w = new Weather(NOW, NOW, "Open-Meteo", "modelled", 1.0, null, wx, List.of());
        PlannerService.Response r = PlannerService.plan(new PlannerService.Request(21.0, 105.8, 60, 14, 18), st, fc, w,
                NOW);
        // 15:00 has no PM2.5 -> windows at 15 excluded; 17:00 is rainy -> ranked last
        List<Instant> starts = r.options().stream().map(PlannerService.Option::start).toList();
        assertEquals(List.of(start, start.plus(Duration.ofHours(2)), start.plus(Duration.ofHours(3))), starts);
        assertEquals(start.plus(Duration.ofMinutes(60)), r.options().get(0).end());
        assertNull(r.emptyReason());
        assertEquals("Trạm A", r.stationName());
        assertTrue(r.explanation().contains("không phải bảo đảm an toàn sức khỏe"));
    }

    @Test
    void noDataGivesNoOptionAndSaysWhy() {
        PlannerService.Response r = PlannerService.plan(new PlannerService.Request(21.0, 105.8, 60, 14, 18), null, null,
                null, NOW);
        assertEquals(List.of(), r.options());
        assertEquals("no_complete_window", r.emptyReason());
    }

    @Test
    void invalidRequestsAreRejected() {
        assertThrows(IllegalArgumentException.class,
                () -> PlannerService.validate(new PlannerService.Request(21.0, 105.8, 5, 14, 18)));
        assertThrows(IllegalArgumentException.class,
                () -> PlannerService.validate(new PlannerService.Request(21.0, 105.8, 60, 25, 18)));
        assertThrows(IllegalArgumentException.class,
                () -> PlannerService.validate(new PlannerService.Request(null, 105.8, 60, 14, 18)));
    }
}
