package vn.brweather.explain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;

import org.junit.jupiter.api.Test;

import vn.brweather.rules.JsonValues;
import vn.brweather.rules.RulesStore;

/** T6.1-3 / T6.1-5 / T6.1-6: the Java port gives the same results as Python on the 30 shared cases. */
class ExplanationRulesTest {

    private static final Path RULES = Path.of("..", "rules");
    static final ExplanationRules R = new ExplanationRules(RulesStore.read(RULES.resolve("explanation_templates.json")));
    static final JsonNode CASES = RulesStore.read(RULES.resolve("explanation_cases.json")).path("cases");

    static Map<String, Object> input(String caseId) {
        for (JsonNode c : CASES) {
            if (c.path("case_id").asText().equals(caseId)) {
                return JsonValues.toMap(c.path("input"));
            }
        }
        throw new IllegalArgumentException(caseId);
    }

    @Test
    void thirtyCasesTemplatesAreIdenticalAndPassTheGuard() {
        int n = 0;
        for (JsonNode c : CASES) {
            String id = c.path("case_id").asText();
            Map<String, Object> in = JsonValues.toMap(c.path("input"));
            String text = R.render(in);
            assertEquals(c.path("expected_template").asText(), text, id);
            assertEquals(List.of(), R.check(text, R.validate(in)), id + " template must pass the guard");
            n++;
        }
        assertEquals(30, n);
    }

    @Test
    void llmSamplesArePassedOrBlockedLikePython() {
        int checked = 0;
        for (JsonNode c : CASES) {
            Map<String, Object> in = R.validate(JsonValues.toMap(c.path("input")));
            for (JsonNode s : c.path("llm_samples")) {
                List<String> issues = R.check(s.path("text").asText(), in);
                String where = c.path("case_id").asText() + ": " + s.path("text").asText();
                if ("pass".equals(s.path("expect").asText())) {
                    assertEquals(List.of(), issues, where);
                } else {
                    assertTrue(issues.contains(s.path("blocked_by").asText()), where + " -> " + issues);
                }
                checked++;
            }
        }
        assertEquals(48, checked);
    }

    @Test
    void unitsDatesAndClockTimes() {
        assertEquals(List.of("48,3"), ExplanationRules.extractNumbers("PM2.5 lên 48,3 µg/m³ (PM 2,5; µg/m3)"));
        assertEquals(List.of("14", "07", "12", "2026"), ExplanationRules.extractNumbers("từ 14:00 ngày 07/12/2026"));
        assertEquals(List.of("9"), ExplanationRules.extractNumbers("lúc 9h30"));
    }

    @Test
    void invalidInputsAreRejected() {
        Map<String, Object> good = input("E01");
        for (Map.Entry<String, Object> bad : List.of(
                Map.entry("category", (Object) "data"),
                Map.entry("reason", (Object) "weather"),
                Map.entry("direction", (Object) "sideways"),
                Map.entry("start_time", (Object) "2026-12-07T07:00:00"),
                Map.entry("peak_value", (Object) (-5.0)),
                Map.entry("duration_hours", (Object) 0L))) {
            Map<String, Object> in = new LinkedHashMap<>(good);
            in.put(bad.getKey(), bad.getValue());
            assertThrows(IllegalArgumentException.class, () -> R.validate(in));
        }
    }

    @Test
    void promptHasVietnamTimeAndNoNulls() {
        @SuppressWarnings("unchecked")
        Map<String, Object> user = (Map<String, Object>) R.prompt(input("E11")).get("user");
        assertEquals("00 giờ ngày 08/12", user.get("bắt_đầu_giờ_việt_nam"));
        assertTrue(!user.containsValue(null));
        assertTrue(String.valueOf(R.prompt(input("E01")).get("system")).contains("Không nêu hay đoán nguồn"));
    }
}
