package vn.brweather.fires;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import vn.brweather.util.Geo;

/**
 * US10.1 (T10.1-3 API): NASA FIRMS hotspots around Hanoi in the last 24-48 hours, stored by the pipeline job
 * ingest_fires (table fire_hotspots). A hotspot is a satellite detection, not a confirmed fire and never a cause
 * of PM2.5; the response says so.
 */
@Service
public class FireService {

    static final String SOURCE = "NASA FIRMS (VIIRS 375 m, NOAA-20 và NOAA-21)";
    static final String ATTRIBUTION = "NASA FIRMS / LANCE / ESDIS";
    static final String NOTE = "Điểm cháy phát hiện từ vệ tinh: là điểm nóng vệ tinh ghi nhận lúc bay qua, chưa được "
            + "xác nhận là đám cháy và không phải nguyên nhân chắc chắn của bụi mịn. Mây che có thể làm sót điểm.";
    static final int MAX_POINTS = 200;

    public record Hotspot(Instant acqTime, double lat, double lon, String satellite, String confidence, Double frpMw,
            Double distanceKm) {
    }

    public record Response(int hours, String source, String attribution, String note, Instant latestFetchedAt,
            List<Hotspot> hotspots) {
    }

    private static final String SQL = """
            SELECT acq_time, lat, lon, satellite, confidence, frp_mw FROM fire_hotspots
            WHERE acq_time >= ? ORDER BY acq_time DESC LIMIT ?
            """;
    private static final String FETCHED_SQL = "SELECT max(fetched_at) FROM fire_hotspots";

    private final JdbcTemplate jdbc;

    public FireService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    static int validHours(Integer hours) {
        int h = hours == null ? 48 : hours;
        if (h != 24 && h != 48) {
            throw new IllegalArgumentException("hours must be 24 or 48");
        }
        return h;
    }

    public Response recent(Integer hours, Double lat, Double lon) {
        int h = validHours(hours);
        if (lat != null && lon != null) {
            Geo.requireValid(lat, lon);
        }
        List<Hotspot> rows = jdbc.query(SQL, (rs, i) -> new Hotspot(rs.getTimestamp("acq_time").toInstant(),
                rs.getDouble("lat"), rs.getDouble("lon"), rs.getString("satellite"), rs.getString("confidence"),
                (Double) rs.getObject("frp_mw"), null),
                Timestamp.from(Instant.now().minus(Duration.ofHours(h))), MAX_POINTS);
        Timestamp fetched = jdbc.queryForObject(FETCHED_SQL, Timestamp.class);
        return build(h, rows, fetched == null ? null : fetched.toInstant(), lat, lon);
    }

    /** Adds the distance to the chosen place and sorts nearest first when a place is given. */
    static Response build(int hours, List<Hotspot> rows, Instant fetched, Double lat, Double lon) {
        List<Hotspot> out = rows;
        if (lat != null && lon != null) {
            out = rows.stream()
                    .map(p -> new Hotspot(p.acqTime(), p.lat(), p.lon(), p.satellite(), p.confidence(), p.frpMw(),
                            Geo.roundKm(Geo.distanceKm(lat, lon, p.lat(), p.lon()))))
                    .sorted(Comparator.comparing(Hotspot::distanceKm))
                    .toList();
        }
        return new Response(hours, SOURCE, ATTRIBUTION, NOTE, fetched, out);
    }
}
