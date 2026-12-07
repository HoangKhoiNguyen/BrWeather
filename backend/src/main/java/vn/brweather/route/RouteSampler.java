package vn.brweather.route;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import vn.brweather.util.Geo;

/**
 * Picks 3-5 points along a route, start and end included, evenly by distance along the line, with the time the
 * traveller passes each one (T9.1-2). Pure, for tests.
 */
public final class RouteSampler {

    /** lat/lon of a sampled point, its fraction of the way (0..1) and when the traveller is there. */
    public record Point(int index, double lat, double lon, double fraction, Instant passAt) {
    }

    private RouteSampler() {
    }

    /** 3 points under 5 km, 4 under 15 km, 5 beyond (US9.1: "3-5 điểm trên tuyến"). */
    static int count(double distanceKm) {
        return distanceKm < 5 ? 3 : distanceKm < 15 ? 4 : 5;
    }

    public static List<Point> sample(Route route, Instant departAt) {
        List<double[]> c = route.coordinates();
        double[] cum = new double[c.size()];
        for (int i = 1; i < c.size(); i++) {
            cum[i] = cum[i - 1] + Geo.distanceKm(c.get(i - 1)[1], c.get(i - 1)[0], c.get(i)[1], c.get(i)[0]);
        }
        double total = cum[c.size() - 1];
        int n = count(route.distanceKm());
        List<Point> out = new ArrayList<>();
        for (int k = 0; k < n; k++) {
            double f = (double) k / (n - 1);
            double target = f * total;
            int seg = 1;
            while (seg < c.size() - 1 && cum[seg] < target) {
                seg++;
            }
            double segLen = cum[seg] - cum[seg - 1];
            double t = segLen == 0 ? 0 : (target - cum[seg - 1]) / segLen;
            double lon = c.get(seg - 1)[0] + t * (c.get(seg)[0] - c.get(seg - 1)[0]);
            double lat = c.get(seg - 1)[1] + t * (c.get(seg)[1] - c.get(seg - 1)[1]);
            Instant passAt = departAt.plus(Duration.ofSeconds(Math.round(route.durationMin() * 60 * f)));
            out.add(new Point(k, lat, lon, f, passAt));
        }
        return out;
    }
}
