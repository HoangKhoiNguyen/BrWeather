package vn.brweather.rules;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Reads the shared rule files in the repository's rules/ folder (recommendation rules, explanation templates,
 * planner and alert cases). The pipeline's Python reference reads the same files, so both sides always use
 * one set of thresholds and sentences. In Docker the folder is mounted read-only at RULES_DIR (/app/rules);
 * when running from backend/ the default ../rules points at the repository copy.
 */
@Component
public class RulesStore {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final Path dir;
    private final Map<String, JsonNode> cache = new ConcurrentHashMap<>();

    public RulesStore(@Value("${brweather.rules-dir:../rules}") String dir) {
        this.dir = Path.of(dir);
    }

    /** Parsed content of rules/{name}, cached after the first read. */
    public JsonNode get(String name) {
        return cache.computeIfAbsent(name, n -> read(dir.resolve(n)));
    }

    public static JsonNode read(Path file) {
        try {
            return JSON.readTree(Files.readString(file));
        } catch (IOException e) {
            throw new UncheckedIOException("cannot read rule file " + file.toAbsolutePath(), e);
        }
    }
}
