package vn.brweather.planner;

import java.time.Instant;

/** Exposes the planner's window rule (next 24 hours, Vietnam time) to the route feature (US9.2). */
public final class PlannerAccess {

    private PlannerAccess() {
    }

    public static Instant windowStart(int startHour, int length, Instant now) {
        return PlannerService.window(startHour, length, now).start();
    }

    public static int windowHours(int startHour, int length, Instant now) {
        return PlannerService.window(startHour, length, now).hours();
    }
}
