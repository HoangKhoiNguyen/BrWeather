package vn.brweather.advice;

import java.time.Instant;
import java.util.Map;

import org.springframework.stereotype.Service;

import vn.brweather.model.StationSummary;
import vn.brweather.model.Weather;
import vn.brweather.rules.RecommendationEngine;
import vn.brweather.rules.RulesStore;
import vn.brweather.service.StationService;
import vn.brweather.service.WeatherService;

/** Recommendations for a place (T6.2-2), optionally for a sensitive group (T6.3-3). */
@Service
public class AdviceService {

    static final String RULES = "recommendation_rules.json";
    static final String SENSITIVE_RULES = "recommendation_rules_sensitive.json";

    private final StationService stations;
    private final WeatherService weather;
    private final RulesStore rules;

    public AdviceService(StationService stations, WeatherService weather, RulesStore rules) {
        this.stations = stations;
        this.weather = weather;
        this.rules = rules;
    }

    /** @param profile null for the general rules, or elderly | child | cardio_respiratory */
    public Advice at(double lat, double lon, String profile) {
        Instant now = Instant.now();
        StationSummary nearest = stations.nearest(lat, lon).orElse(null);
        Weather w = weather.at(lat, lon).orElse(null);
        return build(nearest, w, profile, now);
    }

    Advice build(StationSummary nearest, Weather w, String profile, Instant now) {
        Map<String, Object> inputs = AdviceInputs.build(nearest, w, now);
        RecommendationEngine.Result r = RecommendationEngine.evaluate(inputs, rules.get(RULES),
                rules.get(SENSITIVE_RULES), profile);
        Advice.StationRef ref = nearest == null ? null
                : new Advice.StationRef(nearest.id(), nearest.name(), nearest.distanceKm(),
                        nearest.latest().measuredAt(), nearest.latest().status());
        return new Advice(profile, inputs, ref, w == null ? null : w.fetchedAt(), r.recommendations(),
                r.missingTopics(), r.disclaimer());
    }
}
