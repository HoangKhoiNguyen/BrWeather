package vn.brweather.model;

import java.time.Instant;
import java.util.List;

/**
 * How far the station's published PM2.5 forecasts were from the measurements over the last 7 days (US4.2).
 * Computed hourly by the pipeline (forecast_evaluations, migration 012). A horizon with too few pairs has
 * sufficient = false (mae may be null): the app then says "chưa đủ dữ liệu để đánh giá".
 */
public record ForecastAccuracy(String modelVersion, Instant windowStart, Instant windowEnd, Instant computedAt,
        List<Horizon> horizons) {

    public record Horizon(int hours, Double mae, int sampleCount, boolean sufficient) {
    }
}
