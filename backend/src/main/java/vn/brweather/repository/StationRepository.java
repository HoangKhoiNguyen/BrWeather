package vn.brweather.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import vn.brweather.model.SeriesPoint;
import vn.brweather.model.StationDetail;
import vn.brweather.model.StationSummary;

/** Read access to stations, their PM2.5 readings, forecasts and anomalies. */
@Repository
public class StationRepository {

    private static final String LATEST_SQL = """
            SELECT s.id, s.name, s.lat, s.lon, m.value, m.unit, m.measured_at, m.kind,
                   rl.level AS reliability,
                   rl.details ->> 'summary' AS reliability_reason
            FROM stations s
            -- US4.1: level and the one-line reason already written by the compute_reliability job (T4.1-4)
            LEFT JOIN v_reliability_latest rl ON rl.station_id = s.id
            LEFT JOIN LATERAL (
                SELECT value, unit, measured_at, kind FROM air_measurements
                WHERE station_id = s.id AND parameter = 'pm25' AND source = 'openaq'
                ORDER BY measured_at DESC LIMIT 1
            ) m ON TRUE
            WHERE s.is_active
            ORDER BY s.name
            """;

    /** Hourly mean, so a station that reports more often than hourly still gives one value per hour. */
    private static final String HOURLY_SQL = """
            SELECT date_trunc('hour', measured_at) AS hour, avg(value) AS value
            FROM air_measurements
            WHERE station_id = ? AND parameter = 'pm25' AND source = 'openaq'
              AND measured_at >= ? AND measured_at < ?
            GROUP BY 1
            """;

    private static final String LATEST_ISSUE_SQL = """
            SELECT issued_at, model_version FROM pm25_forecasts
            WHERE station_id = ? ORDER BY issued_at DESC LIMIT 1
            """;

    private static final String FORECAST_POINTS_SQL = """
            SELECT target_time, value FROM pm25_forecasts
            WHERE station_id = ? AND issued_at = ? AND target_time >= ?
            ORDER BY target_time
            """;

    private static final String ANOMALIES_SQL = """
            SELECT id, start_time, end_time, category, description FROM anomalies
            WHERE station_id = ? AND start_time >= ?
            ORDER BY start_time DESC
            """;

    /** One anomaly with its station name and details, for the explanation input (US6.1). */
    private static final String ANOMALY_SQL = """
            SELECT a.id, a.station_id, s.name, a.start_time, a.end_time, a.peak_time, a.peak_value,
                   a.baseline_value, a.category, a.direction, a.details::text AS details, a.updated_at
            FROM anomalies a JOIN stations s ON s.id = a.station_id
            WHERE a.id = ?
            """;

    /** Latest 7-day evaluation of a station's forecasts (US4.2, migration 012). */
    private static final String ACCURACY_SQL = """
            SELECT model_version, horizon_hours, window_start, window_end, mae, sample_count, sufficient, computed_at
            FROM v_forecast_evaluation_latest
            WHERE station_id = ?
            ORDER BY model_version, horizon_hours
            """;

    private final JdbcTemplate jdbc;
    private final Duration staleAfter;

    public StationRepository(JdbcTemplate jdbc, @Value("${brweather.stale-after-hours}") long staleAfterHours) {
        this.jdbc = jdbc;
        this.staleAfter = Duration.ofHours(staleAfterHours);
    }

    /** Active stations with their latest reading; distanceKm is 0 here and filled in by the service. */
    public List<StationSummary> findActiveWithLatest() {
        Instant now = Instant.now();
        return jdbc.query(LATEST_SQL, (rs, i) -> map(rs, now));
    }

    public boolean exists(long stationId) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM stations WHERE id = ?", Integer.class, stationId);
        return n != null && n > 0;
    }

    /** PM2.5 hourly means in [from, to), keyed by the start of the hour (UTC). */
    public Map<Instant, Double> findHourlyPm25(long stationId, Instant from, Instant to) {
        Map<Instant, Double> out = new HashMap<>();
        jdbc.query(HOURLY_SQL, rs -> {
            out.put(rs.getTimestamp("hour").toInstant(), rs.getDouble("value"));
        }, stationId, Timestamp.from(from), Timestamp.from(to));
        return out;
    }

    public record ForecastIssue(Instant issuedAt, String modelVersion) {
    }

    public Optional<ForecastIssue> findLatestForecastIssue(long stationId) {
        List<ForecastIssue> rows = jdbc.query(LATEST_ISSUE_SQL,
                (rs, i) -> new ForecastIssue(rs.getTimestamp("issued_at").toInstant(), rs.getString("model_version")),
                stationId);
        return rows.stream().findFirst();
    }

    /** Points of one forecast issue whose target time is at or after {@code from}. */
    public List<SeriesPoint> findForecastPoints(long stationId, Instant issuedAt, Instant from) {
        return jdbc.query(FORECAST_POINTS_SQL,
                (rs, i) -> new SeriesPoint(
                        rs.getTimestamp("target_time").toInstant(), rs.getDouble("value")),
                stationId, Timestamp.from(issuedAt), Timestamp.from(from));
    }

    public List<StationDetail.Anomaly> findAnomaliesSince(long stationId, Instant since) {
        return jdbc.query(ANOMALIES_SQL,
                (rs, i) -> new StationDetail.Anomaly(rs.getLong("id"), rs.getTimestamp("start_time").toInstant(),
                        rs.getTimestamp("end_time").toInstant(), rs.getString("category"), rs.getString("description")),
                stationId, Timestamp.from(since));
    }

    /** Latest evaluation for {@code modelVersion} (or any model when null); empty when none was computed yet. */
    public Optional<vn.brweather.model.ForecastAccuracy> findForecastAccuracy(long stationId, String modelVersion) {
        record Row(String model, int hours, Instant from, Instant to, Double mae, int n, boolean ok, Instant at) {
        }
        List<Row> rows = jdbc.query(ACCURACY_SQL, (rs, i) -> new Row(rs.getString("model_version"),
                rs.getInt("horizon_hours"), instant(rs, "window_start"), instant(rs, "window_end"), dbl(rs, "mae"),
                rs.getInt("sample_count"), rs.getBoolean("sufficient"), instant(rs, "computed_at")), stationId);
        String model = modelVersion != null ? modelVersion : rows.isEmpty() ? null : rows.get(0).model();
        List<Row> mine = rows.stream().filter(r -> r.model().equals(model)).toList();
        if (mine.isEmpty()) {
            return Optional.empty();
        }
        Row first = mine.get(0);
        return Optional.of(new vn.brweather.model.ForecastAccuracy(model, first.from(), first.to(), first.at(),
                mine.stream().map(r -> new vn.brweather.model.ForecastAccuracy.Horizon(r.hours(), r.mae(), r.n(), r.ok()))
                        .toList()));
    }

    public Optional<vn.brweather.explain.ExplanationInputs.AnomalyRow> findAnomalyForExplanation(long id) {
        return jdbc.query(ANOMALY_SQL, (rs, i) -> new vn.brweather.explain.ExplanationInputs.AnomalyRow(
                rs.getLong("id"), rs.getLong("station_id"), rs.getString("name"),
                instant(rs, "start_time"), instant(rs, "end_time"), instant(rs, "peak_time"),
                dbl(rs, "peak_value"), dbl(rs, "baseline_value"), rs.getString("category"), rs.getString("direction"),
                details(rs.getString("details")), instant(rs, "updated_at")), id).stream().findFirst();
    }

    private static Instant instant(ResultSet rs, String col) throws SQLException {
        Timestamp t = rs.getTimestamp(col);
        return t == null ? null : t.toInstant();
    }

    private static Double dbl(ResultSet rs, String col) throws SQLException {
        double v = rs.getDouble(col);
        return rs.wasNull() ? null : v;
    }

    private static Map<String, Object> details(String json) {
        if (json == null) {
            return Map.of();
        }
        try {
            return vn.brweather.rules.JsonValues.toMap(new com.fasterxml.jackson.databind.ObjectMapper().readTree(json));
        } catch (Exception e) {
            return Map.of();
        }
    }

    private StationSummary map(ResultSet rs, Instant now) throws SQLException {
        Timestamp ts = rs.getTimestamp("measured_at");
        Instant measuredAt = ts == null ? null : ts.toInstant();
        Double value = rs.getObject("value") == null ? null : rs.getDouble("value");
        String status;
        if (measuredAt == null || value == null) {
            status = "missing";
        } else if (Duration.between(measuredAt, now).compareTo(staleAfter) > 0) {
            status = "stale";
        } else {
            status = "ok";
        }
        StationSummary.Latest latest = new StationSummary.Latest(
                value, rs.getString("unit"), measuredAt, "OpenAQ", rs.getString("kind"),
                rs.getString("reliability"), rs.getString("reliability_reason"), status);
        return new StationSummary(rs.getLong("id"), rs.getString("name"),
                rs.getDouble("lat"), rs.getDouble("lon"), 0, latest);
    }
}
