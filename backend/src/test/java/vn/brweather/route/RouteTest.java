package vn.brweather.route;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import vn.brweather.model.PmForecast;
import vn.brweather.model.SeriesPoint;
import vn.brweather.model.StationDetail;
import vn.brweather.model.StationSummary;
import vn.brweather.model.Weather;
import vn.brweather.rules.RulesStore;

/** US9.1 / US9.2: sampling a route and the conditions met along it. */
class RouteTest {

    // 01:00 UTC = 08:00 in Vietnam
    static final Instant NOW = Instant.parse("2026-12-08T01:05:00Z");
    static final Instant H = Instant.parse("2026-12-08T01:00:00Z");

    // Hoàn Kiếm -> Cầu Giấy along a three-point line, ~7 km
    static final Route ROUTE = new Route("Mapbox Directions", "driving", 7.0, 21.0,
            List.of(new double[] {105.8542, 21.0285}, new double[] {105.82, 21.033}, new double[] {105.7906, 21.0362}),
            false, "Directions powered by Mapbox", Route.SAFETY_NOTICE);

    @Test
    void threeToFivePointsWithStartEndAndPassTimes() {
        assertEquals(3, RouteSampler.count(4.9));
        assertEquals(4, RouteSampler.count(7.0));
        assertEquals(5, RouteSampler.count(30));
        List<RouteSampler.Point> p = RouteSampler.sample(ROUTE, NOW);
        assertEquals(4, p.size());
        assertEquals(21.0285, p.get(0).lat(), 1e-9);
        assertEquals(105.7906, p.get(3).lon(), 1e-9);
        assertEquals(NOW, p.get(0).passAt());
        assertEquals(NOW.plus(Duration.ofMinutes(21)), p.get(3).passAt());
        assertEquals(NOW.plus(Duration.ofMinutes(7)), p.get(1).passAt());
    }

    @Test
    void straightLineEstimateWhenNoRoutingService() {
        Route r = RouteProvider.estimate(21.0285, 105.8542, 21.0362, 105.7906, "cycling");
        assertTrue(r.estimated());
        assertEquals(2, r.coordinates().size());
        assertTrue(r.distanceKm() > 6 && r.distanceKm() < 9, "≈ 6.6 km × 1.3");
        assertEquals(r.distanceKm() / 12.0 * 60, r.durationMin(), 0.5); // 12 km/h by bicycle
    }

    @Test
    void mapboxAnswerIsParsed() throws Exception {
        String body = "{\"code\":\"Ok\",\"routes\":[{\"distance\":7234.5,\"duration\":1260,"
                + "\"geometry\":{\"coordinates\":[[105.85,21.02],[105.80,21.03]]}}]}";
        Route r = RouteProvider.parse(body, "driving");
        assertEquals(7.2, r.distanceKm());
        assertEquals(21.0, r.durationMin());
        assertEquals(false, r.estimated());
        assertThrows(IllegalStateException.class, () -> RouteProvider.parse("{\"code\":\"NoRoute\",\"routes\":[]}", "driving"));
    }

    /** Fixed data: one station per call, weather 08:00-12:00 VN, rain at 10:00, forecast PM2.5 rising. */
    static final class FakeData implements RouteService.Data {
        @Override
        public Optional<StationSummary> nearest(double lat, double lon) {
            return Optional.of(new StationSummary(lon > 105.83 ? 1 : 2, lon > 105.83 ? "Hoàn Kiếm" : "Cầu Giấy", lat,
                    lon, 1.2, new StationSummary.Latest(40.0, "µg/m³", H, "OpenAQ", "observed", "high", null, "ok")));
        }

        @Override
        public Optional<PmForecast> forecast(long stationId) {
            List<SeriesPoint> pts = new ArrayList<>();
            for (int i = 1; i <= 24; i++) {
                pts.add(new SeriesPoint(H.plus(Duration.ofHours(i)), stationId == 1 ? 40.0 + i : 30.0));
            }
            return Optional.of(new PmForecast(stationId, true, H, "persistence-v1", "forecast", pts));
        }

        @Override
        public List<StationDetail.Anomaly> anomaliesSince(long stationId, Instant since) {
            return stationId == 2 ? List.of(new StationDetail.Anomaly(9, H.minus(Duration.ofHours(2)), H, "environment",
                    "PM2.5 tăng bất thường.")) : List.of();
        }

        @Override
        public Optional<Weather> weather(double lat, double lon) {
            List<Weather.Hour> h = new ArrayList<>();
            for (int i = 0; i < 24; i++) {
                h.add(new Weather.Hour(H.plus(Duration.ofHours(i)), 24.0 + i, i == 2 ? 80.0 : 10.0, 0.0, 6.0, 90.0, 3,
                        List.of()));
            }
            return Optional.of(new Weather(H, H, "Open-Meteo", "modelled", 0.5, null, h, List.of()));
        }
    }

    static RouteService svc() {
        return new RouteService(null, new FakeData(), new RulesStore("../rules"));
    }

    static RouteService.Request req(Integer ws, Integer we) {
        return new RouteService.Request(new RouteService.Place(21.0285, 105.8542, "Nhà"),
                new RouteService.Place(21.0362, 105.7906, "Chỗ làm"), NOW, "driving", ws, we);
    }

    @Test
    void conditionsAtEachPointAndTripSummary() {
        RouteConditions c = svc().conditions(req(null, null), ROUTE, NOW);
        assertEquals(4, c.points().size());
        assertEquals("Nhà", c.points().get(0).label());
        assertEquals("Chỗ làm", c.points().get(3).label());
        assertEquals("Điểm 2 trên tuyến", c.points().get(1).label());
        assertEquals(24.0, c.points().get(0).weather().temperatureC());
        assertEquals("Hoàn Kiếm", c.points().get(0).air().stationName());
        assertNull(c.points().get(0).air().forecastAtPass(), "08:05 is the current hour: no forecast point");
        assertEquals(1, c.points().get(3).anomalies().size(), "ongoing anomaly at the destination station");
        assertTrue(c.summary().text().startsWith("Tuyến khoảng 7 km, đi khoảng 21 phút. PM2.5 cao nhất dọc tuyến"));
        assertEquals("Chỉ là điều kiện tại vài điểm trên tuyến, không chính xác theo từng đoạn phố.", c.note());
        assertEquals(List.of(), c.departures());
    }

    @Test
    void bestDeparturesAvoidTheRainyHour() {
        // window 09-12h VN: departures 09, 10, 11; 10:00 VN (03:00 UTC) is rainy at every point
        RouteConditions c = svc().conditions(req(9, 12), ROUTE, NOW);
        List<Instant> starts = c.departures().stream().map(RouteConditions.Departure::departAt).toList();
        assertEquals(3, starts.size());
        assertEquals(Instant.parse("2026-12-08T03:00:00Z"), starts.get(2), "the rainy hour ranks last");
        assertTrue(c.departures().get(0).reason().startsWith("PM2.5 cao nhất trên tuyến"));
    }

    @Test
    void departureTooFarAheadIsRejected() {
        RouteService.Request far = new RouteService.Request(new RouteService.Place(21.0, 105.8, null),
                new RouteService.Place(21.1, 105.9, null), NOW.plus(Duration.ofDays(2)), "driving", null, null);
        assertThrows(IllegalArgumentException.class, () -> svc().conditions(far, ROUTE, NOW));
        assertThrows(IllegalArgumentException.class, () -> RouteService.validate(new RouteService.Request(null,
                new RouteService.Place(21.1, 105.9, null), null, null, null, null)));
    }
}
