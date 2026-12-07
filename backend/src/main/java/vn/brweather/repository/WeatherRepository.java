package vn.brweather.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Open-Meteo snapshots written by the pipeline (one snapshot = one 7-day hourly forecast for one point). */
@Repository
public class WeatherRepository {

    /** Latest snapshot of every point fetched since {@code since}. */
    private static final String LATEST_PER_POINT_SQL = """
            SELECT DISTINCT ON (lat, lon) snapshot_id, lat, lon, fetched_at, source
            FROM weather_snapshots
            WHERE fetched_at >= ?
            ORDER BY lat, lon, fetched_at DESC
            """;

    private static final String HOURS_SQL = """
            SELECT valid_time, temperature_c, apparent_temperature_c, humidity_pct, precipitation_mm,
                   precipitation_prob_pct, weather_code, wind_speed_kmh, wind_direction_deg, uv_index
            FROM weather_hourly
            WHERE snapshot_id = ?
            ORDER BY valid_time
            """;

    /**
     * Open-Meteo "current" block stored with the snapshot (migrations 001-002), read through
     * v_weather_current_latest. Empty when that snapshot has no current block (bug #176).
     */
    private static final String CURRENT_SQL = """
            SELECT valid_time, temperature_c, apparent_temperature_c, humidity_pct, precipitation_mm,
                   weather_code, wind_speed_kmh, wind_direction_deg, uv_index
            FROM v_weather_current_latest
            WHERE snapshot_id = ?
            """;

    /** Sunrise and sunset instants of the snapshot's daily rows (Open-Meteo days are UTC days). */
    private static final String SUN_SQL = """
            SELECT sunrise, sunset FROM weather_daily WHERE snapshot_id = ? ORDER BY day
            """;

    /** SP-04 threshold flags written by the flag_weather job (migration 010); NULL when not computed yet. */
    private static final String FLAGS_SQL = """
            SELECT threshold_flags::text AS flags FROM weather_snapshots WHERE snapshot_id = ?
            """;

    public record Snapshot(long id, double lat, double lon, Instant fetchedAt, String source) {
    }

    /** One row of weather_hourly; every value may be null. */
    public record HourRow(
            Instant validTime,
            Double temperatureC,
            Double apparentC,
            Double humidityPct,
            Double precipitationMm,
            Double precipitationProbPct,
            Integer weatherCode,
            Double windKmh,
            Double windDirectionDeg,
            Double uvIndex) {
    }

    private final JdbcTemplate jdbc;

    public WeatherRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<Snapshot> findLatestPerPoint(Instant since) {
        return jdbc.query(LATEST_PER_POINT_SQL,
                (rs, i) -> new Snapshot(rs.getLong("snapshot_id"), rs.getDouble("lat"), rs.getDouble("lon"),
                        rs.getTimestamp("fetched_at").toInstant(), rs.getString("source")),
                Timestamp.from(since));
    }

    public List<HourRow> findHours(long snapshotId) {
        return jdbc.query(HOURS_SQL, (rs, i) -> new HourRow(
                rs.getTimestamp("valid_time").toInstant(),
                dbl(rs, "temperature_c"),
                dbl(rs, "apparent_temperature_c"),
                dbl(rs, "humidity_pct"),
                dbl(rs, "precipitation_mm"),
                dbl(rs, "precipitation_prob_pct"),
                rs.getObject("weather_code") == null ? null : rs.getInt("weather_code"),
                dbl(rs, "wind_speed_kmh"),
                dbl(rs, "wind_direction_deg"),
                dbl(rs, "uv_index")), snapshotId);
    }

    /** The snapshot's own "current" block, as a row without precipitation probability. */
    public Optional<HourRow> findCurrent(long snapshotId) {
        return jdbc.query(CURRENT_SQL, (rs, i) -> new HourRow(
                rs.getTimestamp("valid_time").toInstant(),
                dbl(rs, "temperature_c"),
                dbl(rs, "apparent_temperature_c"),
                dbl(rs, "humidity_pct"),
                dbl(rs, "precipitation_mm"),
                null,
                rs.getObject("weather_code") == null ? null : rs.getInt("weather_code"),
                dbl(rs, "wind_speed_kmh"),
                dbl(rs, "wind_direction_deg"),
                dbl(rs, "uv_index")), snapshotId).stream().findFirst();
    }

    /** Every sunrise and sunset instant stored with the snapshot; nulls are left out. */
    public List<Instant> findSunEvents(long snapshotId, boolean sunrise) {
        String col = sunrise ? "sunrise" : "sunset";
        return jdbc.query(SUN_SQL, (rs, i) -> {
            Timestamp t = rs.getTimestamp(col);
            return t == null ? null : t.toInstant();
        }, snapshotId).stream().filter(java.util.Objects::nonNull).toList();
    }

    /** Raw JSON of weather_snapshots.threshold_flags, empty when the job has not flagged this snapshot yet. */
    public Optional<String> findThresholdFlags(long snapshotId) {
        return jdbc.query(FLAGS_SQL, (rs, i) -> rs.getString("flags"), snapshotId).stream()
                .filter(java.util.Objects::nonNull).findFirst();
    }

    /** getDouble returns 0 for SQL NULL; the contract wants null. */
    private static Double dbl(ResultSet rs, String col) throws SQLException {
        double v = rs.getDouble(col);
        return rs.wasNull() ? null : v;
    }
}
