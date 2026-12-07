package vn.brweather.model;

import java.util.List;

/**
 * PM2.5 history of one station for the last 1, 3 or 7 days (US2.3, GET /stations/{id}/history?days=).
 * One point per hour, oldest first; an hour without a measurement has value null (drawn as a gap, never 0).
 * All values are measurements (kind "observed") from OpenAQ.
 */
public record StationHistory(long stationId, int days, String unit, String source, String kind,
        List<SeriesPoint> points) {
}
