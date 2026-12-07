package vn.brweather.route;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import vn.brweather.util.Geo;

/**
 * Route A -> B (T9.1-1, SP-03): Mapbox Directions API v5 when MAPBOX_ACCESS_TOKEN is set (same request as
 * data-pipeline/.../connectors/mapbox_routing.py), otherwise a straight-line estimate. The token is never
 * logged or returned.
 */
@Component
public class RouteProvider {

    static final Set<String> PROFILES = Set.of("driving", "driving-traffic", "walking", "cycling");
    static final String URL = "https://api.mapbox.com/directions/v5/mapbox/%s/%s,%s;%s,%s"
            + "?geometries=geojson&overview=full&steps=false&access_token=%s";
    /** Straight-line estimate: road distance ≈ 1.3 × straight line; city speeds in km/h. */
    static final double ROAD_FACTOR = 1.3;
    private static final ObjectMapper JSON = new ObjectMapper();

    private final String token;
    private final HttpClient http;

    public RouteProvider(@Value("${MAPBOX_ACCESS_TOKEN:}") String token) {
        this.token = token == null ? "" : token.trim();
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    }

    public Route route(double fromLat, double fromLon, double toLat, double toLon, String profile) {
        Geo.requireValid(fromLat, fromLon);
        Geo.requireValid(toLat, toLon);
        if (!PROFILES.contains(profile)) {
            throw new IllegalArgumentException("profile must be one of " + PROFILES);
        }
        if (!token.isEmpty()) {
            try {
                return mapbox(fromLat, fromLon, toLat, toLon, profile);
            } catch (Exception e) {
                // Fall through to the estimate; the response says it is estimated
            }
        }
        return estimate(fromLat, fromLon, toLat, toLon, profile);
    }

    static double speedKmh(String profile) {
        return switch (profile) {
            case "walking" -> 4.5;
            case "cycling" -> 12.0;
            default -> 25.0;
        };
    }

    static Route estimate(double fromLat, double fromLon, double toLat, double toLon, String profile) {
        double km = Geo.distanceKm(fromLat, fromLon, toLat, toLon) * ROAD_FACTOR;
        double min = km / speedKmh(profile) * 60.0;
        return new Route("Ước lượng đường thẳng", profile, Math.round(km * 10) / 10.0, Math.round(min * 10) / 10.0,
                List.of(new double[] {fromLon, fromLat}, new double[] {toLon, toLat}), true, null, Route.SAFETY_NOTICE);
    }

    Route mapbox(double fromLat, double fromLon, double toLat, double toLon, String profile) throws Exception {
        String url = String.format(Locale.ROOT, URL, profile, fromLon, fromLat, toLon, toLat, token);
        HttpResponse<String> res = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20))
                .GET().build(), HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() / 100 != 2) {
            throw new IllegalStateException("Mapbox HTTP " + res.statusCode());
        }
        return parse(res.body(), profile);
    }

    /** Parse a Directions v5 answer; IllegalStateException when it has no usable route. */
    static Route parse(String body, String profile) throws Exception {
        JsonNode root = JSON.readTree(body);
        JsonNode best = root.path("routes").path(0);
        if (!"Ok".equals(root.path("code").asText()) || best.isMissingNode()) {
            throw new IllegalStateException("no route");
        }
        List<double[]> coords = new ArrayList<>();
        for (JsonNode c : best.path("geometry").path("coordinates")) {
            coords.add(new double[] {c.path(0).asDouble(), c.path(1).asDouble()});
        }
        if (coords.size() < 2) {
            throw new IllegalStateException("empty geometry");
        }
        return new Route("Mapbox Directions", profile, Math.round(best.path("distance").asDouble() / 100.0) / 10.0,
                Math.round(best.path("duration").asDouble() / 6.0) / 10.0, coords, false,
                "Directions powered by Mapbox", Route.SAFETY_NOTICE);
    }
}
