package vn.brweather.advice;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import vn.brweather.model.StationSummary;
import vn.brweather.model.Weather;
import vn.brweather.rules.RecommendationEngine;
import vn.brweather.rules.RulesStore;

/** US6.2: rule inputs come from the nearest station and the forecast; missing data stays null. */
class AdviceInputsTest {

    // 09:10 UTC = 16:10 on 07/12 in Vietnam
    static final Instant NOW = Instant.parse("2026-12-07T09:10:00Z");

    static StationSummary station(Double pm25, String status) {
        return new StationSummary(1, "Trạm A", 21.0, 105.8, 2.4,
                new StationSummary.Latest(pm25, "µg/m³", NOW.minus(Duration.ofHours(1)), "OpenAQ", "observed",
                        "high", null, status));
    }

    static Weather weather(int hours, Integer stormAtHour) {
        List<Weather.Hour> h = new ArrayList<>();
        Instant start = Instant.parse("2026-12-07T09:00:00Z");
        for (int i = 0; i < hours; i++) {
            h.add(new Weather.Hour(start.plus(Duration.ofHours(i)), 30.0, 10.0 * i, 0.5, 8.0, 90.0,
                    stormAtHour != null && stormAtHour == i ? 95 : 3, List.of()));
        }
        Weather.Day today = new Weather.Day(LocalDate.of(2026, 12, 7), 36.5, 24.0, 6.0, 70.0, 8.2, 3, null, null,
                List.of());
        return new Weather(NOW, NOW, "Open-Meteo", "modelled", 1.0, null, h, List.of(today));
    }

    @Test
    void inputsFromStationAndForecast() {
        Map<String, Object> in = AdviceInputs.build(station(62.5, "ok"), weather(24, 4), NOW);
        assertEquals(62.5, in.get("pm25_now"));
        assertEquals(50.0, in.get("rain_prob_max_6h"), "max of hours 0..5 = 10 * 5");
        assertEquals(6.0, in.get("rain_sum_12h"), "12 hours x 0.5 mm");
        assertEquals(true, in.get("thunderstorm_6h"));
        assertEquals(36.5, in.get("temp_max_today"));
        assertEquals(8.2, in.get("uv_max_today"));
    }

    @Test
    void staleStationAndNoWeatherGiveNullsNotZeros() {
        Map<String, Object> in = AdviceInputs.build(station(62.5, "stale"), null, NOW);
        for (String k : List.of("pm25_now", "rain_prob_max_6h", "rain_sum_12h", "thunderstorm_6h", "temp_max_today",
                "uv_max_today")) {
            assertNull(in.get(k), k);
        }
    }

    @Test
    void stormLaterThanSixHoursDoesNotCount() {
        assertEquals(false, AdviceInputs.build(station(10.0, "ok"), weather(24, 8), NOW).get("thunderstorm_6h"));
    }

    @Test
    void endToEndWithTheSharedRules() {
        AdviceService svc = new AdviceService(null, null, new RulesStore("../rules"));
        Advice a = svc.build(station(62.5, "ok"), weather(24, 4), null, NOW);
        List<String> ids = a.recommendations().stream().map(RecommendationEngine.Recommendation::id).toList();
        assertEquals(List.of("PM_MASK", "RAIN_COAT", "THUNDERSTORM", "HEAT", "UV_AVOID_MIDDAY"), ids);
        assertEquals(List.of(), a.missingTopics());
        assertEquals("Trạm A", a.station().name());

        Advice sensitive = svc.build(station(62.5, "ok"), weather(24, 4), "elderly", NOW);
        assertEquals("SENS_PM_MASK", sensitive.recommendations().get(0).id());
        assertEquals("SENS_PM_LIMIT_OUTDOOR", sensitive.recommendations().get(1).id());
    }
}
