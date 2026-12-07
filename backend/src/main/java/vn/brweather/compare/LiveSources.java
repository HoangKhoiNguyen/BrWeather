package vn.brweather.compare;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CompletableFuture;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import vn.brweather.util.Geo;

/**
 * US4.3 (T4.3-1): PM2.5 of the comparison sources, fetched live at request time and never stored.
 * <ul>
 * <li>Open-Meteo Air Quality: modelled PM2.5 (µg/m³) on a ~45 km grid, no key.</li>
 * <li>aqicn (World Air Quality Index): nearest station; the PM2.5 value is an AQI sub-index (US EPA scale).
 * Terms forbid caching or storing the data, so nothing is kept, not even in memory. Needs AQICN_TOKEN.</li>
 * </ul>
 * Failures return an "unavailable" source; the token is never put in an error or a log.
 */
@Component
public class LiveSources {

    static final String OPEN_METEO_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
            + "?latitude=%s&longitude=%s&current=pm2_5&timezone=GMT";
    static final String AQICN_URL = "https://api.waqi.info/feed/geo:%s;%s/?token=%s";
    static final double OPEN_METEO_GRID_KM = 45;
    static final Duration TIMEOUT = Duration.ofSeconds(5);
    private static final ObjectMapper JSON = new ObjectMapper();

    /** A source as shown on the card, with the fields the comparison rules need. */
    public record Source(String name, String kind, String scale, Double value, String unit, Double distanceKm,
            Instant measuredAt, String stationKey, String stationName, Double gridKm, String attribution,
            String status) {

        static Source unavailable(String name, String kind, String scale, String attribution, String status) {
            return new Source(name, kind, scale, null, null, null, null, null, null, null, attribution, status);
        }
    }

    private final String aqicnToken;
    private final HttpClient http;

    public LiveSources(@Value("${AQICN_TOKEN:}") String aqicnToken) {
        this.aqicnToken = aqicnToken == null ? "" : aqicnToken.trim();
        this.http = HttpClient.newBuilder().connectTimeout(TIMEOUT).build();
    }

    /** Both sources, fetched in parallel; at most about TIMEOUT in total. */
    public List<Source> fetch(double lat, double lon) {
        CompletableFuture<Source> om = get(String.format(Locale.ROOT, OPEN_METEO_URL, lat, lon))
                .thenApply(body -> parseOpenMeteo(body))
                .exceptionally(e -> Source.unavailable("Open-Meteo", "modelled", "ugm3", OPEN_METEO_ATTRIBUTION,
                        "unavailable"));
        CompletableFuture<Source> aq = aqicnToken.isEmpty()
                ? CompletableFuture.completedFuture(Source.unavailable("aqicn", "observed", "us_aqi",
                        AQICN_ATTRIBUTION, "not_configured"))
                : get(String.format(Locale.ROOT, AQICN_URL, lat, lon, URLEncoder.encode(aqicnToken, StandardCharsets.UTF_8)))
                        .thenApply(body -> parseAqicn(body, lat, lon))
                        .exceptionally(e -> Source.unavailable("aqicn", "observed", "us_aqi", AQICN_ATTRIBUTION,
                                "unavailable"));
        List<Source> out = new ArrayList<>();
        out.add(aq.join());
        out.add(om.join());
        return out;
    }

    static final String OPEN_METEO_ATTRIBUTION = "Open-Meteo Air Quality (CAMS), CC BY 4.0";
    static final String AQICN_ATTRIBUTION = "World Air Quality Index Project (aqicn.org) và cơ quan gốc";

    private CompletableFuture<String> get(String url) {
        HttpRequest req = HttpRequest.newBuilder(URI.create(url)).timeout(TIMEOUT).GET().build();
        return http.sendAsync(req, HttpResponse.BodyHandlers.ofString()).thenApply(res -> {
            if (res.statusCode() / 100 != 2) {
                throw new IllegalStateException("HTTP " + res.statusCode());
            }
            return res.body();
        });
    }

    /** {"current": {"time": "2026-12-07T13:00", "pm2_5": 45.3}} with timezone=GMT. */
    static Source parseOpenMeteo(String body) {
        try {
            JsonNode cur = JSON.readTree(body).path("current");
            JsonNode v = cur.path("pm2_5");
            if (!v.isNumber() || cur.path("time").asText("").isEmpty()) {
                return Source.unavailable("Open-Meteo", "modelled", "ugm3", OPEN_METEO_ATTRIBUTION, "unavailable");
            }
            Instant t = LocalDateTime.parse(cur.path("time").asText()).toInstant(ZoneOffset.UTC);
            return new Source("Open-Meteo", "modelled", "ugm3", v.doubleValue(), "µg/m³", null, t, null, null,
                    OPEN_METEO_GRID_KM, OPEN_METEO_ATTRIBUTION, "ok");
        } catch (Exception e) {
            return Source.unavailable("Open-Meteo", "modelled", "ugm3", OPEN_METEO_ATTRIBUTION, "unavailable");
        }
    }

    /** aqicn feed: {"status": "ok", "data": {"idx", "city": {"geo": [lat, lon], "name"}, "iaqi": {"pm25": {"v"}}, "time": {"iso"}}}. */
    static Source parseAqicn(String body, double lat, double lon) {
        try {
            JsonNode root = JSON.readTree(body);
            JsonNode d = root.path("data");
            JsonNode v = d.path("iaqi").path("pm25").path("v");
            if (!"ok".equals(root.path("status").asText()) || !v.isNumber()) {
                return Source.unavailable("aqicn", "observed", "us_aqi", AQICN_ATTRIBUTION, "unavailable");
            }
            JsonNode geo = d.path("city").path("geo");
            Double km = geo.size() == 2 && geo.get(0).isNumber() && geo.get(1).isNumber()
                    ? Geo.roundKm(Geo.distanceKm(lat, lon, geo.get(0).doubleValue(), geo.get(1).doubleValue()))
                    : null;
            String iso = d.path("time").path("iso").asText("");
            Instant t = iso.isEmpty() ? null : OffsetDateTime.parse(iso).toInstant();
            String key = d.path("idx").isNumber() ? "aqicn:" + d.path("idx").asLong() : null;
            return new Source("aqicn", "observed", "us_aqi", v.doubleValue(), "AQI", km, t, key,
                    d.path("city").path("name").asText(null), null, AQICN_ATTRIBUTION, "ok");
        } catch (Exception e) {
            return Source.unavailable("aqicn", "observed", "us_aqi", AQICN_ATTRIBUTION, "unavailable");
        }
    }
}
