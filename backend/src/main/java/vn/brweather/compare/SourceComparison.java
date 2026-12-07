package vn.brweather.compare;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;

import vn.brweather.rules.RecommendationEngine;

/**
 * US4.3 (T4.3-3): one sentence explaining why PM2.5 sources disagree. Java port of
 * data-pipeline/src/brweather_data/source_comparison.py with the sentences of rules/source_comparison_sentences.json;
 * both run the case table rules/source_comparison_cases.json.
 *
 * A source is a map with name, kind (observed | modelled), scale (ugm3 | us_aqi | vn_aqi), distance_km,
 * measured_at (ISO with a time zone), station_key, grid_km. sources[0] is the app's own number. Unknown fields
 * (null) never produce a cause.
 */
public final class SourceComparison {

    static final int MAX_CAUSES = 2;

    public record Result(List<String> causes, String sentence) {
    }

    private SourceComparison() {
    }

    public static Result explain(List<Map<String, Object>> sources, JsonNode rules) {
        if (sources.size() < 2 || sources.stream().anyMatch(s -> blank(s.get("name")) || blank(s.get("kind")))) {
            return new Result(List.of(), rules.path("missing").asText());
        }
        Map<String, Map<String, String>> found = new LinkedHashMap<>();
        for (Map<String, Object> other : sources.subList(1, sources.size())) {
            pairCauses(sources.get(0), other, rules).forEach(found::putIfAbsent);
        }
        Map<String, Integer> priority = new LinkedHashMap<>();
        Map<String, String> phrase = new LinkedHashMap<>();
        for (JsonNode c : rules.path("causes")) {
            priority.put(c.path("id").asText(), c.path("priority").asInt());
            phrase.put(c.path("id").asText(), c.path("phrase").asText());
        }
        List<String> causes = new ArrayList<>(found.keySet());
        causes.sort(Comparator.comparing(priority::get));
        if (causes.isEmpty()) {
            return new Result(List.of(), rules.path("no_cause").asText());
        }
        List<String> parts = new ArrayList<>();
        for (String c : causes.subList(0, Math.min(MAX_CAUSES, causes.size()))) {
            String p = phrase.get(c);
            for (Map.Entry<String, String> e : found.get(c).entrySet()) {
                p = p.replace("{" + e.getKey() + "}", e.getValue());
            }
            parts.add(p);
        }
        return new Result(List.copyOf(causes), rules.path("sentence").asText().replace("{causes}", String.join(", và ", parts)));
    }

    /** Causes for one pair, in the order the reference finds them -> values for each phrase. */
    static Map<String, Map<String, String>> pairCauses(Map<String, Object> a, Map<String, Object> b, JsonNode rules) {
        JsonNode th = rules.path("thresholds");
        Map<String, Map<String, String>> found = new LinkedHashMap<>();
        String sa = str(a.get("scale"));
        String sb = str(b.get("scale"));
        if (!blank(sa) && !blank(sb) && !sa.equals(sb)) {
            JsonNode names = rules.path("scale_names");
            found.put("different_scale", Map.of("scales", names.path(sa).asText() + " và " + names.path(sb).asText()));
        }
        for (Map<String, Object> s : List.of(a, b)) {
            if ("modelled".equals(s.get("kind")) && !found.containsKey("coarse_grid")) {
                Double grid = num(s.get("grid_km"));
                found.put("coarse_grid", Map.of("modelled_source", str(s.get("name")),
                        "grid_km", grid == null || grid == 0 ? "vài chục" : RecommendationEngine.fmt(grid)));
            }
        }
        if ("observed".equals(a.get("kind")) && "observed".equals(b.get("kind"))) {
            Double da = num(a.get("distance_km"));
            Double db = num(b.get("distance_km"));
            String ka = str(a.get("station_key"));
            String kb = str(b.get("station_key"));
            boolean otherStation = !blank(ka) && !blank(kb) && !ka.equals(kb);
            boolean farApart = da != null && db != null && Math.abs(da - db) >= th.path("different_station_km").asDouble();
            if ((otherStation || farApart) && da != null && db != null) {
                found.put("different_station", Map.of("distances",
                        RecommendationEngine.fmt(da) + " km và " + RecommendationEngine.fmt(db) + " km"));
            }
        }
        OffsetDateTime ta = time(a.get("measured_at"));
        OffsetDateTime tb = time(b.get("measured_at"));
        if (ta != null && tb != null) {
            double minutes = Math.abs(Duration.between(ta, tb).toMillis()) / 60000.0;
            if (minutes >= th.path("different_time_minutes").asDouble()) {
                found.put("different_time", Map.of("gap", gapText(minutes)));
            }
        }
        return found;
    }

    static String gapText(double minutes) {
        if (minutes < 90) {
            return new BigDecimal(minutes).setScale(0, RoundingMode.HALF_EVEN).toPlainString() + " phút";
        }
        return RecommendationEngine.fmt(minutes / 60) + " giờ";
    }

    static OffsetDateTime time(Object value) {
        if (blank(value)) {
            return null;
        }
        try {
            return OffsetDateTime.parse(str(value));
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("measured_at must have a time zone: " + value);
        }
    }

    private static boolean blank(Object v) {
        return v == null || v.toString().isEmpty();
    }

    private static String str(Object v) {
        return v == null ? null : v.toString();
    }

    private static Double num(Object v) {
        return v instanceof Number n ? n.doubleValue() : null;
    }
}
