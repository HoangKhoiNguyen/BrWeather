package vn.brweather.planner;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Ranks outdoor time windows (US8.1, T8.1-1 / T8.1-2). Port of data-pipeline/src/brweather_data/
 * planner_reference.py, checked against the shared case table rules/planner_cases.json:
 * <ul>
 * <li>every hour of the window must have PM2.5, rain probability and temperature (null hour = window skipped,
 * never treated as 0);</li>
 * <li>penalty per hour = 0.5·PM2.5/150 + 0.3·rain%/100 + 0.2·|temperature − 24|/15, averaged over the whole
 * duration; lower is better; at most 3 windows, ties by earlier start.</li>
 * </ul>
 */
public final class PlannerEngine {

    public static final int MAX_OPTIONS = 3;
    static final double COMFORT_TEMP_C = 24.0;

    /** One hour slot; hour is a running index (start of the window + offset), values may be null. */
    public record Slot(int hour, Double pm25, Double rainProbPct, Double temperatureC) {
    }

    public record Option(int startHour, int endHour, double score, double avgPm25, double maxRainProbPct,
            double avgTemperatureC, String reason) {
    }

    /** emptyReason: duration_exceeds_window | no_complete_window, with a Vietnamese message; null when ok. */
    public record Result(List<Option> options, String emptyReason, String message) {
    }

    private PlannerEngine() {
    }

    static double penalty(Slot s) {
        return 0.50 * (s.pm25() / 150.0) + 0.30 * (s.rainProbPct() / 100.0)
                + 0.20 * (Math.abs(s.temperatureC() - COMFORT_TEMP_C) / 15.0);
    }

    public static Result rank(int durationHours, int windowStart, int windowEnd, List<Slot> slots) {
        if (durationHours <= 0 || windowEnd - windowStart < durationHours) {
            return new Result(List.of(), "duration_exceeds_window",
                    "Thời lượng mong muốn dài hơn khoảng giờ rảnh đã chọn.");
        }
        Map<Integer, Slot> byHour = new HashMap<>();
        slots.forEach(s -> byHour.put(s.hour(), s));
        List<Option> candidates = new ArrayList<>();
        for (int start = windowStart; start <= windowEnd - durationHours; start++) {
            List<Slot> hours = new ArrayList<>();
            boolean complete = true;
            for (int k = 0; k < durationHours; k++) {
                Slot s = byHour.get(start + k);
                if (s == null || s.pm25() == null || s.rainProbPct() == null || s.temperatureC() == null) {
                    complete = false;
                    break;
                }
                hours.add(s);
            }
            if (!complete) {
                continue;
            }
            double avgPenalty = hours.stream().mapToDouble(PlannerEngine::penalty).sum() / durationHours;
            double avgPm25 = round(hours.stream().mapToDouble(Slot::pm25).sum() / durationHours, 1);
            double maxRain = round(hours.stream().mapToDouble(Slot::rainProbPct).max().orElse(0), 0);
            double avgTemp = round(hours.stream().mapToDouble(Slot::temperatureC).sum() / durationHours, 1);
            candidates.add(new Option(start, start + durationHours, round(avgPenalty, 4), avgPm25, maxRain, avgTemp,
                    "PM2.5 TB " + py(avgPm25) + " µg/m³, khả năng mưa cao nhất " + (int) maxRain
                            + "%, nhiệt độ TB " + py(avgTemp) + "°C."));
        }
        if (candidates.isEmpty()) {
            return new Result(List.of(), "no_complete_window",
                    "Không còn khung giờ nào đủ dữ liệu PM2.5 và thời tiết trong khoảng đã chọn.");
        }
        candidates.sort(Comparator.comparingDouble(Option::score).thenComparingInt(Option::startHour));
        return new Result(List.copyOf(candidates.subList(0, Math.min(MAX_OPTIONS, candidates.size()))), null, null);
    }

    /** Python's round(): half-even on the exact binary value. */
    static double round(double v, int digits) {
        return new BigDecimal(v).setScale(digits, RoundingMode.HALF_EVEN).doubleValue();
    }

    /** Python str() of a float with one decimal: 20.0 -> "20.0", 27.3 -> "27.3". */
    static String py(double v) {
        return Double.toString(v);
    }
}
