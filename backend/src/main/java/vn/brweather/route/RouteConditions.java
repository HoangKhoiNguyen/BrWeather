package vn.brweather.route;

import java.time.Instant;
import java.util.List;

import vn.brweather.model.Weather;
import vn.brweather.rules.RecommendationEngine.Recommendation;

/** POST /api/v1/route-conditions answer (US9.1, US9.2). */
public record RouteConditions(
        RouteInfo route,
        Instant departAt,
        List<PointConditions> points,
        Summary summary,
        List<Departure> departures,
        String note) {

    public record RouteInfo(String source, String profile, double distanceKm, double durationMin, boolean estimated,
            String attribution, String safetyNotice) {
    }

    /** Conditions at one sampled point when the traveller passes it. */
    public record PointConditions(int index, String label, double lat, double lon, Instant passAt, Weather.Hour weather,
            Air air, List<AnomalyRef> anomalies) {
    }

    /** PM2.5 of the nearest station: latest reading, and its forecast for the passing hour when there is one. */
    public record Air(Long stationId, String stationName, Double distanceKm, Double value, Instant measuredAt,
            String status, Double forecastAtPass) {
    }

    public record AnomalyRef(long id, Instant time, String category, String description) {
    }

    public record Summary(String text, List<Recommendation> recommendations, List<String> missingTopics,
            String disclaimer) {
    }

    /** US9.2: a suggested departure time with its reason. */
    public record Departure(Instant departAt, Instant arriveAt, double score, String reason) {
    }
}
