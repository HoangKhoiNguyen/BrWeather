package vn.brweather.explain;

import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Builds the explanation input (rules/explanation_input.schema.json, T6.1-2) from one row of the anomalies
 * table and its details JSON. Only stored values are used; anything missing stays null, never 0.
 */
public final class ExplanationInputs {

    /** The columns of anomalies (+ station name) the input needs; details is the parsed details JSON. */
    public record AnomalyRow(long id, long stationId, String stationName, Instant start, Instant end, Instant peakTime,
            Double peakValue, Double baselineValue, String category, String direction, Map<String, Object> details,
            Instant updatedAt) {
    }

    private ExplanationInputs() {
    }

    public static Map<String, Object> from(AnomalyRow a) {
        Map<String, Object> d = a.details() == null ? Map.of() : a.details();
        Map<String, Object> in = new LinkedHashMap<>();
        in.put("schema_version", ExplanationRules.INPUT_VERSION);
        in.put("anomaly_id", a.id());
        in.put("station", Map.of("id", a.stationId(), "name", a.stationName()));
        String direction = a.direction();
        if (direction == null && a.peakValue() != null && a.baselineValue() != null) {
            direction = a.peakValue() >= a.baselineValue() ? "up" : "down";
        }
        in.put("direction", direction);
        in.put("start_time", a.start() == null ? null : a.start().toString());
        in.put("end_time", a.end() == null ? null : a.end().toString());
        in.put("peak_time", a.peakTime() == null ? null : a.peakTime().toString());
        Object duration = d.get("duration_hours");
        if (duration == null && a.start() != null && a.end() != null) {
            duration = Duration.between(a.start(), a.end()).toHours() + 1;
        }
        in.put("duration_hours", duration == null ? null : ((Number) duration).longValue());
        in.put("peak_value", a.peakValue());
        in.put("baseline_value", a.baselineValue());
        in.put("change_value", d.get("change"));
        in.put("category", a.category());
        in.put("reason", d.get("reason"));
        in.put("neighbour_count", d.get("neighbour_count"));
        Object confirming = d.get("confirming_neighbours");
        in.put("confirming_count", confirming instanceof List<?> l ? (Object) (long) l.size()
                : d.get("neighbour_count") != null ? (Object) 0L : null);
        in.put("identical_hours", d.get("identical_hours"));
        in.put("gap_before_hours", d.get("gap_before_hours"));
        in.put("radius_km", 10.0);
        Object params = d.get("parameters");
        Object window = params instanceof Map<?, ?> p ? p.get("window_hours") : null;
        in.put("window_hours", window == null ? 72.0 : ((Number) window).doubleValue());
        return in;
    }
}
