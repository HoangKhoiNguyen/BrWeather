package vn.brweather.rules;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;

import org.junit.jupiter.api.Test;

/**
 * T6.2-2 / T6.3-3: the Java engine gives exactly the results of the shared case tables that the Python
 * reference also runs (rules/recommendation_cases.json, rules/recommendation_sensitive_cases.json).
 */
class RecommendationEngineTest {

    private static final Path RULES = Path.of("..", "rules");
    private static final JsonNode GENERAL = RulesStore.read(RULES.resolve("recommendation_rules.json"));
    private static final JsonNode SENSITIVE = RulesStore.read(RULES.resolve("recommendation_rules_sensitive.json"));

    static Map<String, Object> inputs(JsonNode node) {
        Map<String, Object> m = new HashMap<>();
        node.fieldNames().forEachRemaining(k -> {
            JsonNode v = node.get(k);
            m.put(k, v.isNull() ? null : v.isBoolean() ? (Object) v.asBoolean() : (Object) v.asDouble());
        });
        return m;
    }

    static List<String> texts(JsonNode arr) {
        List<String> out = new ArrayList<>();
        arr.forEach(n -> out.add(n.asText()));
        return out;
    }

    private static void runTable(String file) {
        JsonNode cases = RulesStore.read(RULES.resolve(file)).path("cases");
        int n = 0;
        for (JsonNode c : cases) {
            String profile = c.path("profile").isMissingNode() || c.path("profile").isNull()
                    ? null : c.path("profile").asText();
            RecommendationEngine.Result r = RecommendationEngine.evaluate(inputs(c.path("inputs")), GENERAL, SENSITIVE,
                    profile);
            String id = c.path("case_id").asText();
            assertEquals(texts(c.path("expected_ids")), r.recommendations().stream().map(x -> x.id()).toList(), id);
            assertEquals(texts(c.path("expected_missing_topics")), r.missingTopics(), id);
            n++;
        }
        assertTrue(n >= 10, "case table " + file + " has cases");
    }

    @Test
    void generalCaseTable() {
        runTable("recommendation_cases.json");
    }

    @Test
    void sensitiveCaseTable() {
        runTable("recommendation_sensitive_cases.json");
    }

    @Test
    void evidenceQuotesTheValueLikeThePythonReference() {
        Map<String, Object> in = new HashMap<>();
        in.put("pm25_now", 62.5);
        in.put("rain_prob_max_6h", 70.0);
        RecommendationEngine.Result r = RecommendationEngine.evaluate(in, GENERAL, SENSITIVE, null);
        assertEquals("PM2.5 hiện tại 62,5 µg/m³, trên mức 50 µg/m³.", r.recommendations().get(0).evidence());
        assertEquals("Khả năng có mưa trong 6 giờ tới lên tới 70%.", r.recommendations().get(1).evidence());
        assertEquals("Khuyến cáo chung, không thay thế tư vấn y tế.", r.disclaimer());
    }

    @Test
    void numberFormatMatchesPythonRound() {
        assertEquals("30,2", RecommendationEngine.fmt(30.25));
        assertEquals("30,3", RecommendationEngine.fmt(30.3));
        assertEquals("42", RecommendationEngine.fmt(42.0));
        assertEquals("0,1", RecommendationEngine.fmt(0.15));
        assertEquals("có", RecommendationEngine.fmt(true));
    }

    @Test
    void unknownProfileIsRejected() {
        assertThrows(IllegalArgumentException.class,
                () -> RecommendationEngine.evaluate(new HashMap<>(), GENERAL, SENSITIVE, "pregnant"));
    }
}
