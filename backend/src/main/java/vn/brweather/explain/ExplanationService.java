package vn.brweather.explain;

import java.net.http.HttpClient;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import com.fasterxml.jackson.databind.ObjectMapper;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import vn.brweather.repository.StationRepository;
import vn.brweather.rules.RulesStore;

/**
 * POST /api/v1/explanations (US6.1, T6.1-4): explanation of one anomaly. The LLM answer is shown only when it
 * passes the guard (T6.1-5); otherwise, and whenever the LLM is off, fails or is over quota, the labelled
 * template is returned. Answers are cached per anomaly and its updated_at, so one event costs one call.
 */
@Service
public class ExplanationService {

    static final String TEMPLATES = "explanation_templates.json";
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final int CACHE_MAX = 500;

    private final StationRepository repo;
    private final RulesStore rules;
    private final LlmClient llm;
    private final QuotaGuard quota;
    private final Clock clock;
    private final Map<String, Map<String, Object>> cache = new ConcurrentHashMap<>();

    @Autowired
    public ExplanationService(StationRepository repo, RulesStore rules,
            @Value("${brweather.llm.enabled:false}") boolean enabled,
            @Value("${brweather.llm.api-key:}") String apiKey,
            @Value("${brweather.llm.model:gemini-flash-lite-latest}") String model,
            @Value("${brweather.llm.per-minute:10}") int perMinute,
            @Value("${brweather.llm.per-day:200}") int perDay) {
        this(repo, rules,
                enabled && !apiKey.isBlank()
                        ? new GeminiClient(HttpClient.newHttpClient(), apiKey, model, Duration.ofSeconds(10), 400)
                        : null,
                new QuotaGuard(perMinute, perDay, Clock.systemUTC()), Clock.systemUTC());
    }

    ExplanationService(StationRepository repo, RulesStore rules, LlmClient llm, QuotaGuard quota, Clock clock) {
        this.repo = repo;
        this.rules = rules;
        this.llm = llm;
        this.quota = quota;
        this.clock = clock;
    }

    /** Explanation of anomaly {@code id}; empty when there is no such anomaly. */
    public Optional<Map<String, Object>> forAnomaly(long id) {
        return repo.findAnomalyForExplanation(id).map(row -> {
            String key = row.id() + "@" + row.updatedAt();
            Map<String, Object> cached = cache.get(key);
            if (cached != null) {
                return cached;
            }
            Map<String, Object> out = explain(ExplanationInputs.from(row));
            if (cache.size() >= CACHE_MAX) {
                cache.clear();
            }
            // Fallbacks caused by a passing problem (LLM down, quota) are not cached, so a later call can retry
            if (!Boolean.TRUE.equals(out.get("fallback")) || "validation_failed".equals(out.get("fallback_reason"))
                    || "llm_disabled".equals(out.get("fallback_reason"))) {
                cache.put(key, out);
            }
            return out;
        });
    }

    /** Output (rules/explanation_output.schema.json) for one input. */
    public Map<String, Object> explain(Map<String, Object> input) {
        ExplanationRules r = new ExplanationRules(rules.get(TEMPLATES));
        Map<String, Object> data = r.validate(input);
        String text = null;
        String reason = null;
        List<String> issues = List.of();
        if (llm == null) {
            reason = "llm_disabled";
        } else if (!quota.tryAcquire()) {
            reason = "quota_exceeded";
        } else {
            try {
                Map<String, Object> prompt = r.prompt(data);
                text = llm.generate(String.valueOf(prompt.get("system")), JSON.writeValueAsString(prompt.get("user")));
                issues = r.check(text, data);
                if (!issues.isEmpty()) {
                    reason = "validation_failed";
                }
            } catch (LlmClient.QuotaExceededException e) {
                reason = "quota_exceeded";
            } catch (Exception e) {
                reason = "llm_error";
            }
        }
        boolean fallback = reason != null;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("schema_version", ExplanationRules.OUTPUT_VERSION);
        out.put("anomaly_id", data.get("anomaly_id"));
        out.put("text", fallback ? r.render(data) : text.strip());
        out.put("fallback", fallback);
        out.put("fallback_reason", reason);
        out.put("label", fallback ? r.fallbackLabel() : null);
        out.put("model", fallback ? r.templateModel() : llm.model());
        out.put("issues", issues);
        out.put("generated_at", Instant.now(clock).toString());
        return out;
    }
}
