package vn.brweather.explain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import vn.brweather.repository.StationRepository;
import vn.brweather.rules.RulesStore;

/** T6.1-4 / T6.1-5: LLM answer only when it passes the guard; labelled template otherwise; one call per event. */
class ExplanationServiceTest {

    static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-07T09:00:00Z"), ZoneOffset.UTC);
    static final RulesStore RULES = new RulesStore("../rules");

    // Mirrors what detect_anomalies stores for a confirmed rise (E01 in rules/explanation_cases.json)
    static final ExplanationInputs.AnomalyRow ROW = new ExplanationInputs.AnomalyRow(1001, 2161306, "Hoàn Kiếm",
            Instant.parse("2026-12-07T07:00:00Z"), Instant.parse("2026-12-07T09:00:00Z"),
            Instant.parse("2026-12-07T07:00:00Z"), 92.4, 38.1, "environment", "up",
            Map.of("duration_hours", 3L, "change", 54.3, "reason", "neighbour_confirms", "neighbour_count", 2L,
                    "confirming_neighbours", List.of("4946812", "6123215"),
                    "parameters", Map.of("window_hours", 72L)),
            Instant.parse("2026-12-07T09:10:00Z"));

    static final class FakeLlm implements LlmClient {
        final String answer;
        final RuntimeException error;
        int calls;

        FakeLlm(String answer, RuntimeException error) {
            this.answer = answer;
            this.error = error;
        }

        @Override
        public String generate(String system, String user) {
            calls++;
            if (error != null) {
                throw error;
            }
            return answer;
        }

        @Override
        public String model() {
            return "fake-llm";
        }
    }

    static final class Repo extends StationRepository {
        Repo() {
            super(null, 3);
        }

        @Override
        public Optional<ExplanationInputs.AnomalyRow> findAnomalyForExplanation(long id) {
            return id == ROW.id() ? Optional.of(ROW) : Optional.empty();
        }
    }

    static ExplanationService svc(LlmClient llm, QuotaGuard quota) {
        return new ExplanationService(new Repo(), RULES, llm, quota, CLOCK);
    }

    static final String GOOD = "Tại trạm Hoàn Kiếm, PM2.5 tăng lên 92,4 µg/m³ từ 14 giờ ngày 07/12 và kéo dài 3 giờ. "
            + "Mức nền 72 giờ trước đó là 38,1 µg/m³. Cả 2 trạm lân cận trong bán kính 10 km cũng tăng cùng lúc, "
            + "nên nhiều khả năng đây là biến động thật của không khí khu vực.";

    @Test
    void inputBuiltFromTheAnomalyRowMatchesCaseE01() {
        Map<String, Object> in = ExplanationInputs.from(ROW);
        assertEquals("2026-12-07T07:00:00Z", in.get("start_time"));
        assertEquals(3L, in.get("duration_hours"));
        assertEquals(2L, in.get("confirming_count"));
        assertEquals(54.3, in.get("change_value"));
        String expected = ExplanationRulesTest.R.render(ExplanationRulesTest.input("E01"));
        assertEquals(expected, new ExplanationRules(RULES.get("explanation_templates.json")).render(in));
    }

    @Test
    void goodLlmAnswerIsShownAndCached() {
        FakeLlm llm = new FakeLlm(GOOD, null);
        ExplanationService s = svc(llm, new QuotaGuard(10, 200, CLOCK));
        Map<String, Object> out = s.forAnomaly(1001).orElseThrow();
        assertEquals(GOOD, out.get("text"));
        assertEquals(false, out.get("fallback"));
        assertNull(out.get("label"));
        assertEquals("fake-llm", out.get("model"));
        s.forAnomaly(1001);
        assertEquals(1, llm.calls, "same anomaly and updated_at: one LLM call");
    }

    @Test
    void inventedNumberFallsBackToTheLabelledTemplate() {
        FakeLlm llm = new FakeLlm("PM2.5 tăng 80% lên 92,4 µg/m³. Trạm lân cận cũng tăng. Đây là biến động thật.", null);
        Map<String, Object> out = svc(llm, new QuotaGuard(10, 200, CLOCK)).forAnomaly(1001).orElseThrow();
        assertEquals(true, out.get("fallback"));
        assertEquals("validation_failed", out.get("fallback_reason"));
        assertEquals("Văn bản mẫu", out.get("label"));
        assertTrue(((List<?>) out.get("issues")).contains("number_not_in_input:80"));
        assertTrue(String.valueOf(out.get("text")).startsWith("Tại trạm Hoàn Kiếm, PM2.5 tăng bất thường lên 92,4"));
    }

    @Test
    void disabledErrorAndQuotaAllGiveTheTemplate() {
        assertEquals("llm_disabled", svc(null, new QuotaGuard(10, 200, CLOCK)).forAnomaly(1001).orElseThrow()
                .get("fallback_reason"));
        assertEquals("llm_error", svc(new FakeLlm(null, new IllegalStateException("down")),
                new QuotaGuard(10, 200, CLOCK)).forAnomaly(1001).orElseThrow().get("fallback_reason"));
        assertEquals("quota_exceeded", svc(new FakeLlm(null, new LlmClient.QuotaExceededException("429")),
                new QuotaGuard(10, 200, CLOCK)).forAnomaly(1001).orElseThrow().get("fallback_reason"));
        FakeLlm unused = new FakeLlm(GOOD, null);
        assertEquals("quota_exceeded", svc(unused, new QuotaGuard(10, 0, CLOCK)).forAnomaly(1001).orElseThrow()
                .get("fallback_reason"));
        assertEquals(0, unused.calls, "over the daily limit: the LLM is not called at all");
    }

    @Test
    void unknownAnomalyIsEmpty() {
        assertTrue(svc(null, new QuotaGuard(10, 200, CLOCK)).forAnomaly(5).isEmpty());
    }

    @Test
    void quotaPerMinuteAndPerDay() {
        QuotaGuard q = new QuotaGuard(2, 3, CLOCK);
        assertTrue(q.tryAcquire());
        assertTrue(q.tryAcquire());
        assertEquals(false, q.tryAcquire(), "third call in the same minute");
    }

    @Test
    void geminiAnswerParsing() throws Exception {
        String body = "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Câu một. \"},{\"text\":\"Câu hai.\"}]}}]}";
        assertEquals("Câu một. Câu hai.", GeminiClient.text(body));
        String req = new GeminiClient(null, "k", "m", java.time.Duration.ofSeconds(1), 400).body("sys", "user");
        assertTrue(req.contains("\"maxOutputTokens\":400") && req.contains("\"text\":\"sys\""));
    }
}
