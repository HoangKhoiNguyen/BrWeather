package vn.brweather.compare;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.BiFunction;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import vn.brweather.model.StationSummary;
import vn.brweather.rules.RulesStore;
import vn.brweather.service.StationService;
import vn.brweather.util.Geo;

/**
 * US4.3 (T4.3-3): the app's PM2.5 (nearest OpenAQ station) next to 1-2 other sources, each with its kind,
 * distance, measurement time and scale, and one sentence on why they differ. Only sources with a value are
 * compared; the others are listed with their status (unavailable, not_configured).
 */
@Service
public class SourceCompareService {

    static final String NOTE = "Số của aqicn và Open-Meteo được lấy trực tiếp mỗi lần xem, không lưu lại. "
            + "Không nguồn nào được coi là đúng hơn.";

    public record Response(List<LiveSources.Source> sources, List<String> causes, String sentence, String note) {
    }

    private final StationService stations;
    private final BiFunction<Double, Double, List<LiveSources.Source>> live;
    private final RulesStore rules;

    @Autowired
    public SourceCompareService(StationService stations, LiveSources live, RulesStore rules) {
        this(stations, live::fetch, rules);
    }

    SourceCompareService(StationService stations, BiFunction<Double, Double, List<LiveSources.Source>> live,
            RulesStore rules) {
        this.stations = stations;
        this.live = live;
        this.rules = rules;
    }

    public Response compare(double lat, double lon) {
        Geo.requireValid(lat, lon);
        List<LiveSources.Source> all = new ArrayList<>();
        all.add(stations.nearest(lat, lon).map(SourceCompareService::openaq)
                .orElse(LiveSources.Source.unavailable("OpenAQ", "observed", "ugm3", "OpenAQ", "unavailable")));
        all.addAll(live.apply(lat, lon));
        return build(all);
    }

    Response build(List<LiveSources.Source> all) {
        List<Map<String, Object>> compared = new ArrayList<>();
        for (LiveSources.Source s : all) {
            if ("ok".equals(s.status())) {
                compared.add(asRuleInput(s));
            }
        }
        // The app's number must come first; without it there is nothing to explain
        if (!"ok".equals(all.get(0).status())) {
            compared.clear();
        }
        SourceComparison.Result r = SourceComparison.explain(compared, rules.get("source_comparison_sentences.json"));
        return new Response(all, r.causes(), r.sentence(), NOTE);
    }

    static LiveSources.Source openaq(StationSummary s) {
        StationSummary.Latest l = s.latest();
        // A missing or stale reading is still shown, but only a fresh one is compared
        String status = l.pm25() != null && "ok".equals(l.status()) ? "ok" : l.pm25() == null ? "unavailable" : "stale";
        return new LiveSources.Source("OpenAQ", "observed", "ugm3", l.pm25(), "µg/m³", s.distanceKm(), l.measuredAt(),
                "openaq:" + s.id(), s.name(), null, "OpenAQ", status);
    }

    static Map<String, Object> asRuleInput(LiveSources.Source s) {
        Map<String, Object> m = new HashMap<>();
        m.put("name", s.name());
        m.put("kind", s.kind());
        m.put("scale", s.scale());
        m.put("distance_km", s.distanceKm());
        m.put("measured_at", s.measuredAt() == null ? null : s.measuredAt().toString());
        m.put("station_key", s.stationKey());
        m.put("grid_km", s.gridKm());
        return m;
    }
}
