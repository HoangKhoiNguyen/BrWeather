package vn.brweather.alerts;

import java.time.Duration;
import java.time.Instant;

/**
 * One alert check for one subscription (US7.1, T7.1-3). Port of data-pipeline/src/brweather_data/
 * alert_reference.py, checked against rules/alert_cases.json (T7.1-5):
 * <ul>
 * <li>observed: a reading with quality "ok", not older than 3 h, strictly above the threshold;</li>
 * <li>otherwise forecast (only when the subscription asks for it): max forecast of the next hours above it;</li>
 * <li>a trigger less than 60 minutes after the last alert that was sent is kept but marked suppressed.</li>
 * </ul>
 */
public final class AlertEvaluator {

    public static final double STALE_HOURS = 3.0;

    /** What one check saw; any value may be null (no data is never 0). */
    public record Check(Instant evaluatedAt, Double observedPm25, Double observedAgeHours, String observedQualityFlag,
            Double forecastMaxPm25) {
    }

    public record Decision(boolean emitted, boolean suppressed, String triggerKind) {
        static final Decision NONE = new Decision(false, false, null);
    }

    private AlertEvaluator() {
    }

    /** @param lastSentAt time of the last non-suppressed alert of this subscription, null when none */
    public static Decision decide(boolean enabled, double threshold, boolean useForecast, Check c, Instant lastSentAt,
            Duration dedup) {
        if (!enabled) {
            return Decision.NONE;
        }
        String kind = null;
        boolean validObserved = c.observedPm25() != null && c.observedAgeHours() != null
                && "ok".equals(c.observedQualityFlag()) && c.observedAgeHours() <= STALE_HOURS;
        if (validObserved && c.observedPm25() > threshold) {
            kind = "observed";
        } else if (useForecast && c.forecastMaxPm25() != null && c.forecastMaxPm25() > threshold) {
            kind = "forecast";
        }
        if (kind == null) {
            return Decision.NONE;
        }
        boolean suppressed = lastSentAt != null && Duration.between(lastSentAt, c.evaluatedAt()).compareTo(dedup) < 0;
        return new Decision(true, suppressed, kind);
    }
}
