package vn.brweather.alerts;

import java.time.Instant;

/** API shapes for US7.1 (docs/api-contract.md). */
public final class AlertModels {

    private AlertModels() {
    }

    /** A watched place and its PM2.5 threshold (µg/m³), as sent by the app. */
    public record Subscription(Long id, String label, Double lat, Double lon, Double pm25Threshold, Boolean useForecast,
            Boolean enabled) {
    }

    /** An alert shown in the app: why, when, and the value that crossed the threshold. */
    public record AlertEvent(long id, long subscriptionId, Instant time, String label, String kind, Double value,
            Double threshold, Instant dataTime, String stationName, String reason) {
    }
}
