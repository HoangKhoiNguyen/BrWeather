package vn.brweather.explain;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.Deque;

/**
 * Server-side limits on LLM calls (docs/llm-provider-options.md §4): at most perMinute calls in any 60 s and
 * perDay calls per calendar day (Vietnam time). Kept in memory: a restart resets the counters, which is
 * acceptable at this scale because the provider-side spending cap is the hard limit.
 */
public class QuotaGuard {

    private final int perMinute;
    private final int perDay;
    private final Clock clock;
    private final Deque<Instant> lastMinute = new ArrayDeque<>();
    private LocalDate day;
    private int usedToday;

    public QuotaGuard(int perMinute, int perDay, Clock clock) {
        this.perMinute = perMinute;
        this.perDay = perDay;
        this.clock = clock;
    }

    /** Take one call if allowed; false means "use the template instead". */
    public synchronized boolean tryAcquire() {
        Instant now = clock.instant();
        LocalDate today = now.atZone(ZoneOffset.ofHours(7)).toLocalDate();
        if (!today.equals(day)) {
            day = today;
            usedToday = 0;
        }
        while (!lastMinute.isEmpty() && lastMinute.peekFirst().isBefore(now.minusSeconds(60))) {
            lastMinute.pollFirst();
        }
        if (usedToday >= perDay || lastMinute.size() >= perMinute) {
            return false;
        }
        usedToday++;
        lastMinute.addLast(now);
        return true;
    }
}
