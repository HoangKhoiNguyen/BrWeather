package vn.brweather.model;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * Weather for a place (GET /weather, F09). Values come from the Open-Meteo model, so kind is always
 * "modelled"; any missing value is null, never 0.
 *
 * @param fetchedAt when the pipeline fetched this forecast from Open-Meteo; Open-Meteo gives no model run
 *                  time, so this is also the forecast's issue time shown in the app (US1.3)
 * @param validTime the hour the "current" block describes
 */
public record Weather(
        Instant fetchedAt,
        Instant validTime,
        String source,
        String kind,
        double distanceKm,
        Current current,
        List<Hour> hourly,
        List<Day> daily) {

    public record Current(
            Double temperatureC,
            Double apparentC,
            Double humidityPct,
            Double precipitationMm,
            Double windKmh,
            Double windDirectionDeg,
            Double uvIndex,
            Integer weatherCode) {
    }

    /** One forecast hour (US1.2). flags: SP-04 thresholds this hour exceeds (US5.3), empty when none. */
    public record Hour(
            Instant time,
            Double temperatureC,
            Double precipitationProbPct,
            Double precipitationMm,
            Double windKmh,
            Double windDirectionDeg,
            Integer weatherCode,
            List<Flag> flags) {
    }

    /**
     * One calendar day in Vietnam time (US1.3). sunrise and sunset are instants (UTC); null when the source
     * gave none. flags: SP-04 thresholds this day exceeds (US5.3).
     */
    public record Day(
            LocalDate date,
            Double maxC,
            Double minC,
            Double precipitationMm,
            Double precipitationProbMaxPct,
            Double uvIndexMax,
            Integer weatherCode,
            Instant sunrise,
            Instant sunset,
            List<Flag> flags) {
    }

    /**
     * A forecast value above a SP-04 weather threshold (docs/weather-thresholds.md). Always "according to the
     * source's forecast", never an official warning.
     */
    public record Flag(String code, String label, String threshold, String note) {
    }
}
