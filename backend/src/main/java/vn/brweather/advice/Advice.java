package vn.brweather.advice;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import vn.brweather.rules.RecommendationEngine.Recommendation;

/**
 * GET /api/v1/advice (US6.2, US6.3): what to do now at a place, with the numbers that led to it.
 *
 * @param inputs        the rule inputs actually used (null = no data), so the app can show them
 * @param station       nearest station used for pm25_now (null when there is none)
 * @param missingTopics topics with no data at all ("air", "rain", "heat", "uv"): the app says "Không đủ dữ liệu"
 */
public record Advice(
        String profile,
        Map<String, Object> inputs,
        StationRef station,
        Instant weatherIssuedAt,
        List<Recommendation> recommendations,
        List<String> missingTopics,
        String disclaimer) {

    public record StationRef(long id, String name, double distanceKm, Instant measuredAt, String status) {
    }
}
