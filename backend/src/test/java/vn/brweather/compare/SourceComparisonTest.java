package vn.brweather.compare;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;

import vn.brweather.model.StationSummary;
import vn.brweather.rules.JsonValues;
import vn.brweather.rules.RulesStore;

/** US4.3: the Java sentence equals the Python reference on rules/source_comparison_cases.json. */
class SourceComparisonTest {

    static final Path RULES = Path.of("..", "rules");
    static final JsonNode SENTENCES = RulesStore.read(RULES.resolve("source_comparison_sentences.json"));

    @Test
    @SuppressWarnings("unchecked")
    void sharedCaseTable() {
        JsonNode cases = RulesStore.read(RULES.resolve("source_comparison_cases.json")).path("cases");
        assertEquals(12, cases.size());
        for (JsonNode c : cases) {
            List<Map<String, Object>> sources = (List<Map<String, Object>>) JsonValues.toJava(c.path("sources"));
            SourceComparison.Result r = SourceComparison.explain(sources, SENTENCES);
            String id = c.path("case_id").asText();
            assertEquals(JsonValues.toJava(c.path("expected").path("causes")), r.causes(), id + " causes");
            assertEquals(c.path("expected").path("sentence").asText(), r.sentence(), id + " sentence");
        }
    }

    @Test
    void naiveTimeIsRejectedAndGapsAreWritten() {
        assertThrows(IllegalArgumentException.class, () -> SourceComparison.time("2026-12-07T07:00:00"));
        assertEquals("75 phút", SourceComparison.gapText(75));
        assertEquals("2 giờ", SourceComparison.gapText(120));
        assertEquals("2,5 giờ", SourceComparison.gapText(150));
    }

    @Test
    void openMeteoAnswerIsParsedAsModelledUgm3() {
        LiveSources.Source s = LiveSources.parseOpenMeteo(
                "{\"current\":{\"time\":\"2026-12-07T13:00\",\"interval\":3600,\"pm2_5\":45.3}}");
        assertEquals("ok", s.status());
        assertEquals(45.3, s.value());
        assertEquals("modelled", s.kind());
        assertEquals(Instant.parse("2026-12-07T13:00:00Z"), s.measuredAt());
        assertEquals(45.0, s.gridKm());
        assertEquals("unavailable", LiveSources.parseOpenMeteo("{\"current\":{\"time\":\"2026-12-07T13:00\"}}").status());
        assertEquals("unavailable", LiveSources.parseOpenMeteo("not json").status());
    }

    @Test
    void aqicnAnswerIsParsedAsUsAqiWithDistance() {
        String body = "{\"status\":\"ok\",\"data\":{\"aqi\":158,\"idx\":1583,\"city\":{\"geo\":[21.0491,105.8040],"
                + "\"name\":\"Hanoi\"},\"iaqi\":{\"pm25\":{\"v\":158}},\"time\":{\"iso\":\"2026-12-07T20:00:00+07:00\"}}}";
        LiveSources.Source s = LiveSources.parseAqicn(body, 21.0285, 105.8542);
        assertEquals("ok", s.status());
        assertEquals("us_aqi", s.scale());
        assertEquals(158.0, s.value());
        assertEquals("aqicn:1583", s.stationKey());
        assertEquals(Instant.parse("2026-12-07T13:00:00Z"), s.measuredAt());
        assertTrue(s.distanceKm() > 5 && s.distanceKm() < 6, "≈ 5.7 km");
        assertEquals("unavailable", LiveSources.parseAqicn("{\"status\":\"error\",\"data\":\"Invalid key\"}", 21, 105).status());
    }

    static SourceCompareService service() {
        return new SourceCompareService(null, (lat, lon) -> List.of(), new RulesStore("../rules"));
    }

    static StationSummary station(Double pm, String status) {
        return new StationSummary(2161306, "Minh Khai", 21.05, 105.74, 2.4,
                new StationSummary.Latest(pm, "µg/m³", Instant.parse("2026-12-07T07:00:00Z"), "OpenAQ", "observed",
                        "high", null, status));
    }

    @Test
    void appNumberFirstAndOnlySourcesWithAValueAreCompared() {
        List<LiveSources.Source> all = new ArrayList<>();
        all.add(SourceCompareService.openaq(station(40.0, "ok")));
        all.add(LiveSources.Source.unavailable("aqicn", "observed", "us_aqi", "x", "not_configured"));
        all.add(LiveSources.parseOpenMeteo("{\"current\":{\"time\":\"2026-12-07T07:00\",\"pm2_5\":52.0}}"));
        SourceCompareService.Response r = service().build(all);
        assertEquals(3, r.sources().size());
        assertEquals(List.of("coarse_grid"), r.causes());
        assertTrue(r.sentence().startsWith("Số liệu khác nhau chủ yếu vì Open-Meteo là dữ liệu mô hình"));
    }

    @Test
    void staleOrMissingAppNumberGivesTheMissingSentence() {
        LiveSources.Source om = LiveSources.parseOpenMeteo("{\"current\":{\"time\":\"2026-12-07T07:00\",\"pm2_5\":52.0}}");
        for (StationSummary s : List.of(station(40.0, "stale"), station(null, "missing"))) {
            SourceCompareService.Response r = service().build(List.of(SourceCompareService.openaq(s), om));
            assertEquals(List.of(), r.causes());
            assertEquals(SENTENCES.path("missing").asText(), r.sentence());
        }
        assertNull(SourceCompareService.openaq(station(null, "missing")).value());
    }
}
