package vn.brweather.advice;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import vn.brweather.model.StationSummary;
import vn.brweather.model.Weather;
import vn.brweather.service.WeatherAggregator;

/**
 * Builds the inputs of rules/recommendation_rules.json from the data the app already shows (US6.2):
 * <ul>
 * <li>pm25_now: latest reading of the nearest station, only when its status is "ok" (not older than 3 h);</li>
 * <li>rain_prob_max_6h, rain_sum_12h, thunderstorm_6h: the next 6 / 12 forecast hours;</li>
 * <li>temp_max_today, uv_max_today: today's (Vietnam date) daily maximum.</li>
 * </ul>
 * A value that cannot be computed is null, never 0, so the rule engine reports the topic as missing.
 */
public final class AdviceInputs {

    static final Set<Integer> THUNDERSTORM_CODES = Set.of(95, 96, 99);

    private AdviceInputs() {
    }

    public static Map<String, Object> build(StationSummary nearest, Weather weather, Instant now) {
        Map<String, Object> in = new LinkedHashMap<>();
        in.put("pm25_now", nearest != null && "ok".equals(nearest.latest().status()) ? nearest.latest().pm25() : null);
        List<Weather.Hour> hours = weather == null ? List.of() : weather.hourly();
        List<Weather.Hour> next6 = hours.stream().limit(6).toList();
        List<Weather.Hour> next12 = hours.stream().limit(12).toList();
        in.put("rain_prob_max_6h", next6.stream().map(Weather.Hour::precipitationProbPct).filter(Objects::nonNull)
                .max(Double::compare).orElse(null));
        List<Double> rain12 = next12.stream().map(Weather.Hour::precipitationMm).filter(Objects::nonNull).toList();
        in.put("rain_sum_12h", rain12.isEmpty() ? null
                : Math.round(rain12.stream().mapToDouble(Double::doubleValue).sum() * 10) / 10.0);
        List<Integer> codes6 = next6.stream().map(Weather.Hour::weatherCode).filter(Objects::nonNull).toList();
        in.put("thunderstorm_6h", codes6.isEmpty() ? null : codes6.stream().anyMatch(THUNDERSTORM_CODES::contains));
        LocalDate today = now.atZone(WeatherAggregator.VN).toLocalDate();
        Weather.Day day = weather == null ? null
                : weather.daily().stream().filter(d -> d.date().equals(today)).findFirst().orElse(null);
        in.put("temp_max_today", day == null ? null : day.maxC());
        in.put("uv_max_today", day == null ? null : day.uvIndexMax());
        return in;
    }
}
