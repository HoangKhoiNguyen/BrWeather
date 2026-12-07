package vn.brweather.service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import vn.brweather.model.Weather;

/**
 * Reads the SP-04 flag summary that the pipeline's flag_weather job stores in
 * weather_snapshots.threshold_flags (US5.3). Pure, so it can be unit tested without a database.
 */
public final class WeatherFlags {

    private static final ObjectMapper JSON = new ObjectMapper();

    /** Flags per forecast hour (UTC hour start) and per Vietnam calendar day. */
    public record Parsed(Map<Instant, List<Weather.Flag>> byHour, Map<LocalDate, List<Weather.Flag>> byDay) {
        public static Parsed empty() {
            return new Parsed(Map.of(), Map.of());
        }
    }

    private WeatherFlags() {
    }

    /** Parse the column value; null, blank or unreadable JSON gives no flags rather than an error. */
    public static Parsed parse(String json) {
        if (json == null || json.isBlank()) {
            return Parsed.empty();
        }
        try {
            JsonNode root = JSON.readTree(json);
            Map<Instant, List<Weather.Flag>> byHour = new HashMap<>();
            for (JsonNode h : root.path("hourly_flagged")) {
                byHour.put(OffsetDateTime.parse(h.path("valid_time").asText()).toInstant(), flags(h.path("flags")));
            }
            Map<LocalDate, List<Weather.Flag>> byDay = new HashMap<>();
            for (JsonNode d : root.path("daily_flagged")) {
                byDay.put(LocalDate.parse(d.path("day").asText()), flags(d.path("flags")));
            }
            return new Parsed(byHour, byDay);
        } catch (Exception e) {
            return Parsed.empty();
        }
    }

    private static List<Weather.Flag> flags(JsonNode arr) {
        List<Weather.Flag> out = new ArrayList<>();
        for (JsonNode f : arr) {
            out.add(new Weather.Flag(f.path("code").asText(), f.path("label").asText(),
                    f.path("threshold").asText(), f.path("advice_note").asText()));
        }
        return List.copyOf(out);
    }
}
