package vn.brweather.rules;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;

/** JSON tree to plain Java values: Map, List, String, Boolean, Long (whole numbers), Double, null. */
public final class JsonValues {

    private JsonValues() {
    }

    public static Object toJava(JsonNode n) {
        if (n == null || n.isNull() || n.isMissingNode()) {
            return null;
        }
        if (n.isObject()) {
            Map<String, Object> m = new LinkedHashMap<>();
            n.fieldNames().forEachRemaining(k -> m.put(k, toJava(n.get(k))));
            return m;
        }
        if (n.isArray()) {
            List<Object> l = new ArrayList<>();
            n.forEach(x -> l.add(toJava(x)));
            return l;
        }
        if (n.isBoolean()) {
            return n.booleanValue();
        }
        if (n.isIntegralNumber()) {
            return n.longValue();
        }
        if (n.isNumber()) {
            return n.doubleValue();
        }
        return n.asText();
    }

    @SuppressWarnings("unchecked")
    public static Map<String, Object> toMap(JsonNode n) {
        return (Map<String, Object>) toJava(n);
    }
}
