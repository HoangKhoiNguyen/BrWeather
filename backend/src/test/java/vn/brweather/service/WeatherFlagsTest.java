package vn.brweather.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.time.LocalDate;

import org.junit.jupiter.api.Test;

import vn.brweather.model.Weather;

/** US5.3: flags stored by the pipeline's flag_weather job are read per hour and per Vietnam day. */
class WeatherFlagsTest {

    private static final String JSON = """
            {"source": "Open-Meteo", "kind": "modelled", "issued_at": "2026-12-07T09:10:00+00:00",
             "hourly_flagged": [{"valid_time": "2026-12-07T06:00:00+00:00",
                                 "flags": [{"code": "heat", "phenomenon": "heat", "label": "Nắng nóng",
                                            "value": 36.1, "threshold": "> 35°C", "unit": "°C",
                                            "basis": "QĐ 18/2021", "advice_note": "Theo dự báo của Open-Meteo, vượt ngưỡng nắng nóng (> 35°C)."}]}],
             "daily_flagged": [{"day": "2026-12-08",
                                "flags": [{"code": "rain_24h_heavy", "label": "Mưa to", "threshold": "> 50 mm/24h",
                                           "advice_note": "Theo dự báo của Open-Meteo, vượt ngưỡng mưa to (> 50 mm/24h)."}]}]}
            """;

    @Test
    void hourlyAndDailyFlagsAreParsed() {
        WeatherFlags.Parsed p = WeatherFlags.parse(JSON);
        Weather.Flag heat = p.byHour().get(Instant.parse("2026-12-07T06:00:00Z")).get(0);
        assertEquals("heat", heat.code());
        assertEquals("Nắng nóng", heat.label());
        assertEquals("> 35°C", heat.threshold());
        assertTrue(heat.note().startsWith("Theo dự báo của Open-Meteo"));
        assertEquals("rain_24h_heavy", p.byDay().get(LocalDate.of(2026, 12, 8)).get(0).code());
    }

    @Test
    void missingOrBrokenJsonGivesNoFlags() {
        assertTrue(WeatherFlags.parse(null).byHour().isEmpty());
        assertTrue(WeatherFlags.parse("").byDay().isEmpty());
        assertTrue(WeatherFlags.parse("{not json").byHour().isEmpty());
        assertTrue(WeatherFlags.parse("{}").byDay().isEmpty());
    }
}
