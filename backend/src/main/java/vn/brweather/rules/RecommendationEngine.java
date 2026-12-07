package vn.brweather.rules;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Production rule engine for US6.2 / US6.3 (T6.2-2, T6.3-3). Same semantics as the Python reference
 * data-pipeline/src/brweather_data/recommendations.py, checked against the shared case tables
 * rules/recommendation_cases.json and rules/recommendation_sensitive_cases.json:
 * <ul>
 * <li>an input that is missing or null is never 0: rules using it are skipped and reported;</li>
 * <li>within a group only the matching rule with the highest severity is returned (on a tie the first);</li>
 * <li>output follows rule order; with a profile the sensitive rules are inserted after their group.</li>
 * </ul>
 * Pure: takes parsed JSON, so it is unit tested without Spring or a database.
 */
public final class RecommendationEngine {

    /** One recommendation shown in the app; evidence quotes the input value that triggered it. */
    public record Recommendation(String id, String topic, String message, String evidence, List<String> sources) {
    }

    public record Result(List<Recommendation> recommendations, List<String> missingInputs, List<String> missingTopics,
            String profile, String disclaimer) {
    }

    private RecommendationEngine() {
    }

    /** Evaluate the general rules, plus the sensitive-group rules when {@code profile} is not null. */
    public static Result evaluate(Map<String, Object> inputs, JsonNode rules, JsonNode sensitive, String profile) {
        List<JsonNode> ordered = new ArrayList<>();
        rules.path("rules").forEach(ordered::add);
        if (profile != null) {
            if (sensitive == null || !sensitive.path("profiles").has(profile)) {
                throw new IllegalArgumentException("unknown profile '" + profile + "'");
            }
            for (JsonNode rule : sensitive.path("rules")) {
                ordered.add(insertAt(ordered, rule) + 1, rule);
            }
        }

        Map<String, JsonNode> best = new HashMap<>();
        Map<String, Object> bestValue = new HashMap<>();
        Set<String> missingInputs = new TreeSet<>();
        Map<String, Set<String>> topicInputs = new LinkedHashMap<>();
        for (JsonNode rule : ordered) {
            JsonNode when = rule.path("when");
            String name = when.path("input").asText();
            topicInputs.computeIfAbsent(rule.path("topic").asText(), k -> new TreeSet<>()).add(name);
            Object value = inputs.get(name);
            if (value == null) {
                missingInputs.add(name);
                continue;
            }
            if (!matches(value, when.path("op").asText(), when.path("value"))) {
                continue;
            }
            String group = rule.path("group").asText();
            JsonNode current = best.get(group);
            if (current == null || rule.path("severity").asInt() > current.path("severity").asInt()) {
                best.put(group, rule);
                bestValue.put(group, value);
            }
        }

        List<Recommendation> recs = new ArrayList<>();
        for (JsonNode rule : ordered) {
            String group = rule.path("group").asText();
            if (best.get(group) == rule) {
                List<String> sources = new ArrayList<>();
                rule.path("sources").forEach(s -> sources.add(s.asText()));
                recs.add(new Recommendation(rule.path("id").asText(), rule.path("topic").asText(),
                        rule.path("message").asText(),
                        rule.path("evidence").asText().replace("{value}", fmt(bestValue.get(group))), sources));
            }
        }
        List<String> missingTopics = topicInputs.entrySet().stream()
                .filter(e -> missingInputs.containsAll(e.getValue())).map(Map.Entry::getKey).sorted().toList();
        return new Result(recs, List.copyOf(missingInputs), missingTopics, profile,
                rules.path("disclaimer").asText());
    }

    /** Index of the last rule in the same group, else the same topic, else the end. */
    private static int insertAt(List<JsonNode> ordered, JsonNode rule) {
        int at = -1;
        for (int i = 0; i < ordered.size(); i++) {
            if (ordered.get(i).path("group").asText().equals(rule.path("group").asText())) {
                at = i;
            }
        }
        if (at < 0) {
            for (int i = 0; i < ordered.size(); i++) {
                if (ordered.get(i).path("topic").asText().equals(rule.path("topic").asText())) {
                    at = i;
                }
            }
        }
        return at < 0 ? ordered.size() - 1 : at;
    }

    private static boolean matches(Object value, String op, JsonNode threshold) {
        if (threshold.isBoolean() || value instanceof Boolean) {
            boolean v = Boolean.TRUE.equals(value);
            return "==".equals(op) && v == threshold.asBoolean();
        }
        double v = ((Number) value).doubleValue();
        double t = threshold.asDouble();
        return switch (op) {
            case ">" -> v > t;
            case ">=" -> v >= t;
            case "<" -> v < t;
            case "<=" -> v <= t;
            case "==" -> v == t;
            default -> throw new IllegalArgumentException("unknown operator " + op);
        };
    }

    /**
     * Vietnamese number as in the Python reference: one decimal, rounded half-even on the exact binary value
     * (as Python's round), whole numbers without decimals, decimal comma; booleans as "có"/"không".
     */
    public static String fmt(Object value) {
        if (value instanceof Boolean b) {
            return b ? "có" : "không";
        }
        BigDecimal r = new BigDecimal(((Number) value).doubleValue()).setScale(1, RoundingMode.HALF_EVEN);
        if (r.stripTrailingZeros().scale() <= 0) {
            return r.toBigInteger().toString();
        }
        return r.toPlainString().replace('.', ',');
    }
}
