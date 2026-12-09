package vn.brweather.route;

import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

import org.springframework.stereotype.Service;

import vn.brweather.model.PmForecast;
import vn.brweather.model.SeriesPoint;
import vn.brweather.model.StationDetail;
import vn.brweather.model.StationSummary;
import vn.brweather.model.Weather;
import vn.brweather.planner.PlannerEngine;
import vn.brweather.planner.PlannerService;
import vn.brweather.rules.RecommendationEngine;
import vn.brweather.rules.RulesStore;
import vn.brweather.service.StationService;
import vn.brweather.service.WeatherAggregator;
import vn.brweather.service.WeatherService;

/**
 * US9.1 (T9.1-2 … T9.1-4) and US9.2 (T9.2-1, T9.2-2): weather, PM2.5 and ongoing anomalies at 3-5 points of a
 * route when the traveller passes them, a summary for the whole trip with recommendations (US6.2 rules), and
 * optionally the best departure times within a window.
 */
@Service
public class RouteService {

    static final String NOTE = "Chỉ là điều kiện tại vài điểm trên tuyến, không chính xác theo từng đoạn phố.";
    static final Duration ONGOING = Duration.ofHours(3);
    private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm");

    public record Request(Place from, Place to, Instant departAt, String profile, Integer windowStartHour,
            Integer windowEndHour) {
    }

    public record Place(Double lat, Double lon, String label) {
    }

    /** Data sources, injected so the logic can be tested without Spring or a database. */
    public interface Data {
        Optional<StationSummary> nearest(double lat, double lon);

        Optional<PmForecast> forecast(long stationId);

        List<StationDetail.Anomaly> anomaliesSince(long stationId, Instant since);

        Optional<Weather> weather(double lat, double lon);
    }

    private final RouteProvider routes;
    private final Data data;
    private final RulesStore rules;

    @org.springframework.beans.factory.annotation.Autowired
    public RouteService(RouteProvider routes, StationService stations, WeatherService weather, RulesStore rules) {
        this(routes, new Data() {
            public Optional<StationSummary> nearest(double lat, double lon) {
                return stations.nearestWithData(lat, lon);
            }

            public Optional<PmForecast> forecast(long id) {
                return stations.forecast(id);
            }

            public List<StationDetail.Anomaly> anomaliesSince(long id, Instant since) {
                return stations.anomaliesSince(id, since);
            }

            public Optional<Weather> weather(double lat, double lon) {
                return weather.at(lat, lon);
            }
        }, rules);
    }

    RouteService(RouteProvider routes, Data data, RulesStore rules) {
        this.routes = routes;
        this.data = data;
        this.rules = rules;
    }

    static void validate(Request r) {
        if (r == null || r.from() == null || r.to() == null || r.from().lat() == null || r.from().lon() == null
                || r.to().lat() == null || r.to().lon() == null) {
            throw new IllegalArgumentException("from and to with lat, lon are required");
        }
    }

    public RouteConditions conditions(Request req) {
        validate(req);
        Instant now = Instant.now();
        String profile = req.profile() == null || req.profile().isBlank() ? "driving" : req.profile();
        Route route = routes.route(req.from().lat(), req.from().lon(), req.to().lat(), req.to().lon(), profile);
        return conditions(req, route, now);
    }

    RouteConditions conditions(Request req, Route route, Instant now) {
        Instant depart = req.departAt() == null ? now : req.departAt();
        if (depart.isBefore(now.minus(Duration.ofHours(1))) || depart.isAfter(now.plus(Duration.ofHours(20)))) {
            throw new IllegalArgumentException("departAt must be within the next 20 hours");
        }
        List<RouteSampler.Point> pts = RouteSampler.sample(route, depart);
        Map<Integer, StationSummary> station = new HashMap<>();
        Map<Integer, Weather> weather = new HashMap<>();
        Map<Long, PmForecast> forecasts = new HashMap<>();
        for (RouteSampler.Point p : pts) {
            data.nearest(p.lat(), p.lon()).ifPresent(s -> station.put(p.index(), s));
            data.weather(p.lat(), p.lon()).ifPresent(w -> weather.put(p.index(), w));
        }
        station.values().forEach(s -> forecasts.computeIfAbsent(s.id(), id -> data.forecast(id).orElse(null)));

        List<RouteConditions.PointConditions> out = new ArrayList<>();
        for (RouteSampler.Point p : pts) {
            StationSummary s = station.get(p.index());
            RouteConditions.Air air = s == null ? new RouteConditions.Air(null, null, null, null, null, "missing", null)
                    : new RouteConditions.Air(s.id(), s.name(), s.distanceKm(), s.latest().pm25(), s.latest().measuredAt(),
                            s.latest().status(), forecastAt(forecasts.get(s.id()), p.passAt()));
            List<RouteConditions.AnomalyRef> anomalies = s == null ? List.of()
                    : data.anomaliesSince(s.id(), now.minus(Duration.ofDays(1))).stream()
                            .filter(a -> a.endTime() != null && !a.endTime().isBefore(now.minus(ONGOING)))
                            .map(a -> new RouteConditions.AnomalyRef(a.id(), a.time(), a.category(), a.description()))
                            .toList();
            out.add(new RouteConditions.PointConditions(p.index(), label(p.index(), pts.size(), req), p.lat(), p.lon(),
                    p.passAt(), hourAt(weather.get(p.index()), p.passAt()), air, anomalies));
        }
        RouteConditions.Summary summary = summary(out, route, weather.get(0), now);
        List<RouteConditions.Departure> departures = req.windowStartHour() == null || req.windowEndHour() == null
                ? List.of() : departures(req, route, station, weather, forecasts, now);
        return new RouteConditions(new RouteConditions.RouteInfo(route.source(), route.profile(), route.distanceKm(),
                route.durationMin(), route.estimated(), route.attribution(), route.safetyNotice()), depart, out, summary,
                departures, NOTE);
    }

    static String label(int index, int n, Request req) {
        if (index == 0) {
            return req.from().label() == null ? "Điểm đi" : req.from().label();
        }
        if (index == n - 1) {
            return req.to().label() == null ? "Điểm đến" : req.to().label();
        }
        return "Điểm " + (index + 1) + " trên tuyến";
    }

    static Weather.Hour hourAt(Weather w, Instant t) {
        if (w == null) {
            return null;
        }
        Instant h = t.truncatedTo(ChronoUnit.HOURS);
        return w.hourly().stream().filter(x -> x.time().equals(h)).findFirst().orElse(null);
    }

    static Double forecastAt(PmForecast fc, Instant t) {
        if (fc == null || !fc.available() || fc.points() == null) {
            return null;
        }
        Instant h = t.truncatedTo(ChronoUnit.HOURS);
        return fc.points().stream().filter(p -> p.time().equals(h)).map(SeriesPoint::value).filter(Objects::nonNull)
                .findFirst().orElse(null);
    }

    /** The PM2.5 a traveller meets at a point: the forecast for that hour, else a fresh reading, else null. */
    static Double pm25At(RouteConditions.Air a) {
        if (a.forecastAtPass() != null) {
            return a.forecastAtPass();
        }
        return "ok".equals(a.status()) ? a.value() : null;
    }

    RouteConditions.Summary summary(List<RouteConditions.PointConditions> pts, Route route, Weather origin, Instant now) {
        Double maxPm = null;
        String maxPmStation = null;
        Double maxRain = null;
        Instant maxRainAt = null;
        Double minT = null;
        Double maxT = null;
        Boolean storm = null;
        for (RouteConditions.PointConditions p : pts) {
            Double pm = pm25At(p.air());
            if (pm != null && (maxPm == null || pm > maxPm)) {
                maxPm = pm;
                maxPmStation = p.air().stationName();
            }
            Weather.Hour h = p.weather();
            if (h != null) {
                if (h.precipitationProbPct() != null && (maxRain == null || h.precipitationProbPct() > maxRain)) {
                    maxRain = h.precipitationProbPct();
                    maxRainAt = p.passAt();
                }
                if (h.temperatureC() != null) {
                    minT = minT == null ? h.temperatureC() : Math.min(minT, h.temperatureC());
                    maxT = maxT == null ? h.temperatureC() : Math.max(maxT, h.temperatureC());
                }
                if (h.weatherCode() != null) {
                    storm = Boolean.TRUE.equals(storm) || h.weatherCode() >= 95;
                }
            }
        }
        StringBuilder text = new StringBuilder("Tuyến khoảng " + RecommendationEngine.fmt(route.distanceKm()) + " km, đi "
                + "khoảng " + Math.round(route.durationMin()) + " phút" + (route.estimated() ? " (ước lượng)" : "") + ". ");
        text.append(maxPm == null ? "Không đủ dữ liệu PM2.5 dọc tuyến. "
                : "PM2.5 cao nhất dọc tuyến khoảng " + RecommendationEngine.fmt(maxPm) + " µg/m³ (trạm " + maxPmStation
                        + "). ");
        text.append(maxRain == null ? "Không đủ dữ liệu mưa. "
                : "Khả năng mưa cao nhất " + Math.round(maxRain) + "% lúc "
                        + maxRainAt.atZone(WeatherAggregator.VN).format(HM) + ". ");
        if (minT != null) {
            text.append("Nhiệt độ " + Math.round(minT) + "–" + Math.round(maxT) + "°C.");
        }
        Map<String, Object> in = new LinkedHashMap<>();
        in.put("pm25_now", maxPm);
        in.put("rain_prob_max_6h", maxRain);
        in.put("rain_sum_12h", null);
        in.put("thunderstorm_6h", storm);
        in.put("temp_max_today", maxT);
        Weather.Day today = origin == null ? null : origin.daily().stream()
                .filter(d -> d.date().equals(now.atZone(WeatherAggregator.VN).toLocalDate())).findFirst().orElse(null);
        in.put("uv_max_today", today == null ? null : today.uvIndexMax());
        RecommendationEngine.Result r = RecommendationEngine.evaluate(in, rules.get("recommendation_rules.json"), null,
                null);
        // A topic is missing only when none of its inputs exists (rain_sum_12h is never used on a route)
        return new RouteConditions.Summary(text.toString().trim(), r.recommendations(), r.missingTopics(),
                r.disclaimer());
    }

    /**
     * US9.2: score each departure hour in the window like the planner (PM2.5, rain, temperature), using the worst
     * PM2.5 and rain and the mean temperature met along the route; at most 3, each with its reason.
     */
    List<RouteConditions.Departure> departures(Request req, Route route, Map<Integer, StationSummary> station,
            Map<Integer, Weather> weather, Map<Long, PmForecast> forecasts, Instant now) {
        int length = req.windowEndHour() - req.windowStartHour();
        if (length <= 0) {
            length += 24;
        }
        PlannerService.Request asPlanner = new PlannerService.Request(0.0, 0.0, 60, req.windowStartHour(),
                req.windowEndHour());
        Instant first = vn.brweather.planner.PlannerAccess.windowStart(asPlanner.windowStartHour(), length, now);
        int hours = vn.brweather.planner.PlannerAccess.windowHours(asPlanner.windowStartHour(), length, now);
        List<PlannerEngine.Slot> slots = new ArrayList<>();
        for (int i = 0; i < hours; i++) {
            Instant d = first.plus(Duration.ofHours(i));
            Double pm = null;
            Double rain = null;
            double tSum = 0;
            int tN = 0;
            boolean complete = true;
            for (RouteSampler.Point p : RouteSampler.sample(route, d)) {
                StationSummary s = station.get(p.index());
                Double pmHere = s == null ? null : forecastAt(forecasts.get(s.id()), p.passAt());
                if (pmHere == null && s != null && "ok".equals(s.latest().status())
                        && p.passAt().truncatedTo(ChronoUnit.HOURS).equals(now.truncatedTo(ChronoUnit.HOURS))) {
                    pmHere = s.latest().pm25();
                }
                Weather.Hour h = hourAt(weather.get(p.index()), p.passAt());
                if (pmHere == null || h == null || h.precipitationProbPct() == null || h.temperatureC() == null) {
                    complete = false;
                    break;
                }
                pm = pm == null ? pmHere : Math.max(pm, pmHere);
                rain = rain == null ? h.precipitationProbPct() : Math.max(rain, h.precipitationProbPct());
                tSum += h.temperatureC();
                tN++;
            }
            slots.add(complete ? new PlannerEngine.Slot(i, pm, rain, tSum / tN) : new PlannerEngine.Slot(i, null, null, null));
        }
        PlannerEngine.Result r = PlannerEngine.rank(1, 0, hours, slots);
        return r.options().stream().map(o -> {
            Instant d = first.plus(Duration.ofHours(o.startHour()));
            return new RouteConditions.Departure(d, d.plus(Duration.ofSeconds(Math.round(route.durationMin() * 60))),
                    o.score(), o.reason().replace("PM2.5 TB", "PM2.5 cao nhất trên tuyến")
                            .replace("nhiệt độ TB", "nhiệt độ trung bình"));
        }).toList();
    }
}
