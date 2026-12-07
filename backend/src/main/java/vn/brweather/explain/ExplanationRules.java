package vn.brweather.explain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Production port of data-pipeline/src/brweather_data/explanations.py (US6.1): input validation (T6.1-2),
 * fallback text (T6.1-3) and the output guard (T6.1-5), all driven by rules/explanation_templates.json.
 * The 30 cases of rules/explanation_cases.json must give the same templates and the same pass/block results
 * here as in Python (ExplanationRulesTest). Pure: no Spring, no database.
 */
public final class ExplanationRules {

    public static final String INPUT_VERSION = "explanation-input/1";
    public static final String OUTPUT_VERSION = "explanation-output/1";
    static final ZoneOffset VN = ZoneOffset.ofHours(7);

    static final List<String> REQUIRED = List.of("schema_version", "anomaly_id", "station", "direction", "start_time",
            "duration_hours", "category", "reason");
    static final List<String> NUMBER_FIELDS = List.of("peak_value", "baseline_value", "change_value",
            "neighbour_count", "confirming_count", "identical_hours", "gap_before_hours", "radius_km", "window_hours",
            "duration_hours");
    static final List<String> TIME_FIELDS = List.of("start_time", "end_time", "peak_time");

    private static final int FLAGS = Pattern.UNICODE_CHARACTER_CLASS;
    private static final Pattern UNIT = Pattern.compile("PM\\s?2[.,]5|µg\\s*/\\s*m\\s?[3³]|\\bm[3³]\\b",
            FLAGS | Pattern.CASE_INSENSITIVE);
    private static final Pattern TIME = Pattern.compile("\\b(\\d{1,2})\\s?(?:h|:)\\s?(\\d{2})\\b", FLAGS);
    private static final Pattern DATE = Pattern.compile("\\b(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?\\b", FLAGS);
    private static final Pattern NUMBER = Pattern.compile("\\d+(?:[.,]\\d+)?", FLAGS);
    private static final Pattern SENTENCE = Pattern.compile(
            "[^.!?]*[^.!?\\s][^.!?]*[.!?]+(?=\\s|$)|[^.!?]*[^.!?\\s][^.!?]*$", FLAGS);
    private static final Pattern PLACEHOLDER = Pattern.compile("\\{(\\w+)}");

    private final JsonNode t;

    /** @param templates parsed rules/explanation_templates.json */
    public ExplanationRules(JsonNode templates) {
        this.t = templates;
    }

    // ---------- input (T6.1-2) ----------

    /** Validated copy of an input with defaults (radius_km, window_hours) filled in; IllegalArgumentException. */
    public Map<String, Object> validate(Map<String, Object> data) {
        List<String> missing = REQUIRED.stream().filter(k -> data.get(k) == null).toList();
        if (!missing.isEmpty()) {
            throw new IllegalArgumentException("missing required fields: " + missing);
        }
        if (!INPUT_VERSION.equals(data.get("schema_version"))) {
            throw new IllegalArgumentException("schema_version must be " + INPUT_VERSION);
        }
        if (!(data.get("station") instanceof Map<?, ?> st) || st.get("name") == null || st.get("id") == null
                || String.valueOf(st.get("name")).isEmpty()) {
            throw new IllegalArgumentException("station needs id and name");
        }
        if (!List.of("up", "down").contains(data.get("direction"))) {
            throw new IllegalArgumentException("direction must be 'up' or 'down'");
        }
        String reason = String.valueOf(data.get("reason"));
        JsonNode byReason = t.path("category_by_reason");
        if (!byReason.has(reason)) {
            throw new IllegalArgumentException("unknown reason '" + reason + "'");
        }
        if (!byReason.path(reason).asText().equals(String.valueOf(data.get("category")))) {
            throw new IllegalArgumentException("reason '" + reason + "' does not belong to category '"
                    + data.get("category") + "'");
        }
        for (String f : TIME_FIELDS) {
            if (data.get(f) != null) {
                parseTime(String.valueOf(data.get(f)), f);
            }
        }
        for (String f : NUMBER_FIELDS) {
            Object v = data.get(f);
            if (v != null && !(v instanceof Number)) {
                throw new IllegalArgumentException(f + " must be a number or null");
            }
            if (v != null && ((Number) v).doubleValue() < 0 && !"change_value".equals(f)) {
                throw new IllegalArgumentException(f + " must not be negative");
            }
        }
        Object d = data.get("duration_hours");
        if (!(d instanceof Integer || d instanceof Long) || ((Number) d).intValue() < 1) {
            throw new IllegalArgumentException("duration_hours must be an integer >= 1");
        }
        Map<String, Object> out = new LinkedHashMap<>(data);
        t.path("defaults").fieldNames().forEachRemaining(k -> {
            if (out.get(k) == null) {
                out.put(k, t.path("defaults").path(k).asDouble());
            }
        });
        return out;
    }

    static Instant parseTime(String value, String field) {
        try {
            return OffsetDateTime.parse(value.replace("Z", "+00:00")).toInstant();
        } catch (Exception e) {
            throw new IllegalArgumentException(field + " must be an ISO time with a time zone: " + value);
        }
    }

    // ---------- number guard (T6.1-5) ----------

    /** Vietnamese number like the app: 48.25 -> "48,2" (half-even on the binary value, as Python), 42.0 -> "42". */
    public static String fmt(double v) {
        BigDecimal r = new BigDecimal(v).setScale(1, RoundingMode.HALF_EVEN);
        return r.stripTrailingZeros().scale() <= 0 ? r.toBigInteger().toString() : r.toPlainString().replace('.', ',');
    }

    /** Numbers a correct explanation may contain: input values (absolute) and the parts of the input times. */
    public Set<Double> allowedNumbers(Map<String, Object> data) {
        Set<Double> nums = new HashSet<>();
        for (String f : NUMBER_FIELDS) {
            Object v = data.get(f);
            if (v != null) {
                nums.add(round2(Math.abs(((Number) v).doubleValue())));
            }
        }
        List<Instant> times = new ArrayList<>();
        for (String f : TIME_FIELDS) {
            if (data.get(f) != null) {
                times.add(parseTime(String.valueOf(data.get(f)), f));
            }
        }
        if (data.get("end_time") != null) {
            times.add(parseTime(String.valueOf(data.get("end_time")), "end_time").plusSeconds(3600));
        }
        for (Instant i : times) {
            ZonedDateTime local = i.atZone(VN);
            nums.add((double) local.getHour());
            nums.add((double) local.getDayOfMonth());
            nums.add((double) local.getMonthValue());
            nums.add((double) local.getYear());
        }
        Object name = ((Map<?, ?>) data.get("station")).get("name");
        Matcher m = NUMBER.matcher(UNIT.matcher(String.valueOf(name)).replaceAll(" "));
        while (m.find()) {
            nums.add(Double.parseDouble(m.group().replace(',', '.')));
        }
        return nums;
    }

    private static double round2(double v) {
        return new BigDecimal(v).setScale(2, RoundingMode.HALF_EVEN).doubleValue();
    }

    /** Numbers written in the text, with unit digits removed and "14:00" read as hour 14. */
    public static List<String> extractNumbers(String text) {
        String s = UNIT.matcher(text).replaceAll(" ");
        s = TIME.matcher(s).replaceAll(r -> " " + r.group(1) + " ");
        s = DATE.matcher(s).replaceAll(r -> {
            StringBuilder b = new StringBuilder(" ");
            for (int g = 1; g <= 3; g++) {
                if (r.group(g) != null) {
                    b.append(r.group(g)).append(' ');
                }
            }
            return Matcher.quoteReplacement(b.toString().stripTrailing());
        });
        List<String> out = new ArrayList<>();
        Matcher m = NUMBER.matcher(s);
        while (m.find()) {
            out.add(m.group());
        }
        return out;
    }

    private static boolean matches(String token, Set<Double> allowed) {
        double value = Double.parseDouble(token.replace(',', '.'));
        double tolerance = token.contains(".") || token.contains(",") ? 0.05 : 0.5;
        return allowed.stream().anyMatch(a -> Math.abs(value - a) <= tolerance + 1e-9);
    }

    public static int countSentences(String text) {
        Matcher m = SENTENCE.matcher(text.strip());
        int n = 0;
        while (m.find()) {
            if (!m.group().isBlank()) {
                n++;
            }
        }
        return n;
    }

    /** Issues that block an LLM output; empty = it may be shown. */
    public List<String> check(String text, Map<String, Object> data) {
        if (text == null || text.isBlank()) {
            return List.of("empty");
        }
        List<String> issues = new ArrayList<>();
        int n = countSentences(text);
        if (n < t.path("sentences").path("min").asInt() || n > t.path("sentences").path("max").asInt()) {
            issues.add("sentence_count:" + n);
        }
        Set<Double> allowed = allowedNumbers(data);
        for (String token : extractNumbers(text)) {
            if (!matches(token, allowed)) {
                issues.add("number_not_in_input:" + token);
            }
        }
        String lower = text.toLowerCase(java.util.Locale.ROOT);
        for (JsonNode term : t.path("banned_terms")) {
            String w = term.asText();
            String pattern = Character.isLetterOrDigit(w.charAt(0))
                    ? "(?<!\\w)" + Pattern.quote(w) + "(?!\\w)" : Pattern.quote(w);
            if (Pattern.compile(pattern, FLAGS).matcher(lower).find()) {
                issues.add("banned_term:" + w);
            }
        }
        return issues;
    }

    // ---------- fallback text (T6.1-3) ----------

    /** The fallback explanation: up to 4 sentences, numbers only from the input. */
    public String render(Map<String, Object> input) {
        Map<String, Object> data = validate(input);
        ZonedDateTime start = parseTime(String.valueOf(data.get("start_time")), "start_time").atZone(VN);
        int duration = ((Number) data.get("duration_hours")).intValue();
        Map<String, String> v = new LinkedHashMap<>();
        v.put("station", String.valueOf(((Map<?, ?>) data.get("station")).get("name")));
        v.put("start_hour", String.valueOf(start.getHour()));
        v.put("start_date", start.format(DateTimeFormatter.ofPattern("dd/MM")));
        v.put("duration", String.valueOf(duration));
        v.put("peak", num(data.get("peak_value")));
        v.put("baseline", num(data.get("baseline_value")));
        v.put("radius_km", num(data.get("radius_km")));
        v.put("window_hours", num(data.get("window_hours")));
        v.put("neighbour_count", integer(data.get("neighbour_count")));
        v.put("confirming_count", integer(data.get("confirming_count")));
        v.put("identical_hours", integer(data.get("identical_hours")));
        v.put("gap_hours", integer(data.get("gap_before_hours")));
        v.put("when", format(t.path("when").path(duration == 1 ? "single" : "range").asText(), v));

        String openingKey = v.get("peak") == null ? "no_values"
                : v.get("baseline") == null ? data.get("direction") + "_no_baseline" : String.valueOf(data.get("direction"));
        List<String> sentences = new ArrayList<>();
        sentences.add(format(t.path("opening").path(openingKey).asText(), v));
        for (JsonNode s : t.path("reasons").path(String.valueOf(data.get("reason")))) {
            Matcher m = PLACEHOLDER.matcher(s.asText());
            boolean complete = true;
            while (m.find()) {
                if (v.get(m.group(1)) == null) {
                    complete = false;
                }
            }
            if (complete) {
                sentences.add(format(s.asText(), v));
            }
        }
        return String.join(" ", sentences);
    }

    private static String num(Object o) {
        return o == null ? null : fmt(((Number) o).doubleValue());
    }

    private static String integer(Object o) {
        return o == null ? null : String.valueOf(((Number) o).longValue());
    }

    private static String format(String template, Map<String, String> v) {
        Matcher m = PLACEHOLDER.matcher(template);
        StringBuilder b = new StringBuilder();
        while (m.find()) {
            String value = v.get(m.group(1));
            m.appendReplacement(b, Matcher.quoteReplacement(value == null ? "" : value));
        }
        m.appendTail(b);
        return b.toString();
    }

    // ---------- prompt (T6.1-4) ----------

    /** System prompt and the structured user payload (only input fields, Vietnam time pre-computed). */
    public Map<String, Object> prompt(Map<String, Object> input) {
        Map<String, Object> data = validate(input);
        ZonedDateTime start = parseTime(String.valueOf(data.get("start_time")), "start_time").atZone(VN);
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("trạm", ((Map<?, ?>) data.get("station")).get("name"));
        p.put("hướng", "up".equals(data.get("direction")) ? "tăng" : "giảm");
        p.put("bắt_đầu_giờ_việt_nam", start.format(DateTimeFormatter.ofPattern("HH 'giờ ngày' dd/MM")));
        p.put("số_giờ_kéo_dài", data.get("duration_hours"));
        p.put("giá_trị_đỉnh_µg_m3", data.get("peak_value"));
        p.put("trung_vị_nền_µg_m3", data.get("baseline_value"));
        p.put("chênh_lệch_µg_m3", data.get("change_value"));
        p.put("cửa_sổ_nền_giờ", data.get("window_hours"));
        p.put("phân_loại", data.get("category"));
        p.put("lý_do", data.get("reason"));
        p.put("gợi_ý_lý_do", t.path("prompt").path("reason_hints").path(String.valueOf(data.get("reason"))).asText());
        p.put("số_trạm_lân_cận_có_dữ_liệu", data.get("neighbour_count"));
        p.put("số_trạm_lân_cận_xác_nhận", data.get("confirming_count"));
        p.put("bán_kính_km", data.get("radius_km"));
        p.put("số_giờ_cùng_một_giá_trị", data.get("identical_hours"));
        p.put("số_giờ_mất_tín_hiệu_trước_đó", data.get("gap_before_hours"));
        p.values().removeIf(java.util.Objects::isNull);
        return Map.of("system", t.path("prompt").path("system").asText(), "user", p);
    }

    public String fallbackLabel() {
        return t.path("fallback_label").asText();
    }

    public String templateModel() {
        return t.path("template_model").asText();
    }
}
