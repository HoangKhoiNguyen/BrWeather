package vn.brweather.explain;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Google Gemini API, generateContent (docs/llm-provider-options.md, option A). The key is read from the server's
 * environment (LLM_API_KEY) and sent in the x-goog-api-key header; it never reaches the app.
 */
public class GeminiClient implements LlmClient {

    static final String ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent";
    private static final ObjectMapper JSON = new ObjectMapper();

    private final HttpClient http;
    private final String apiKey;
    private final String model;
    private final Duration timeout;
    private final int maxOutputTokens;

    public GeminiClient(HttpClient http, String apiKey, String model, Duration timeout, int maxOutputTokens) {
        this.http = http;
        this.apiKey = apiKey;
        this.model = model;
        this.timeout = timeout;
        this.maxOutputTokens = maxOutputTokens;
    }

    @Override
    public String model() {
        return model;
    }

    /** Request body; separated so it can be tested without the network. */
    String body(String system, String user) throws Exception {
        return JSON.writeValueAsString(Map.of(
                "systemInstruction", Map.of("parts", List.of(Map.of("text", system))),
                "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", user)))),
                "generationConfig", Map.of("temperature", 0.2, "maxOutputTokens", maxOutputTokens)));
    }

    /** Text of the first candidate; IllegalStateException when the answer has none. */
    static String text(String responseBody) throws Exception {
        JsonNode parts = JSON.readTree(responseBody).path("candidates").path(0).path("content").path("parts");
        StringBuilder b = new StringBuilder();
        for (JsonNode p : parts) {
            b.append(p.path("text").asText(""));
        }
        if (b.isEmpty()) {
            throw new IllegalStateException("LLM answer has no text");
        }
        return b.toString();
    }

    @Override
    public String generate(String system, String user) throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(String.format(ENDPOINT, model)))
                .timeout(timeout)
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(body(system, user)))
                .build();
        HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() == 429) {
            throw new QuotaExceededException("provider rate limit or quota (HTTP 429)");
        }
        if (res.statusCode() / 100 != 2) {
            throw new IllegalStateException("LLM HTTP " + res.statusCode());
        }
        return text(res.body());
    }
}
