package vn.brweather.model;

import java.time.Instant;
import java.util.List;

/**
 * Everything the station detail screen needs in one call (GET /stations/{id}/detail, F02–F04).
 * forecast, forecastIssuedAt and modelVersion are null when the station has no forecast yet;
 * forecastAccuracy (US4.2) is null until the pipeline has evaluated any forecast of the station.
 */
public record StationDetail(
        List<SeriesPoint> history,
        List<SeriesPoint> forecast,
        Instant forecastIssuedAt,
        String modelVersion,
        List<Anomaly> anomalies,
        ForecastAccuracy forecastAccuracy) {

    /** time = first flagged hour, endTime = last flagged hour (inclusive), both hour starts in UTC. */
    public record Anomaly(long id, Instant time, Instant endTime, String category, String description) {
    }
}
