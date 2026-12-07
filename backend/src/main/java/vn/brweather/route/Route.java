package vn.brweather.route;

import java.util.List;

/**
 * A route A -> B. coordinates are [lon, lat] pairs (GeoJSON order). estimated = true when no routing service
 * was available and the route is a straight line with an assumed speed (the app says so).
 */
public record Route(String source, String profile, double distanceKm, double durationMin, List<double[]> coordinates,
        boolean estimated, String attribution, String safetyNotice) {

    public static final String SAFETY_NOTICE =
            "Thông tin tuyến chỉ mang tính tham khảo; luôn tuân thủ biển báo, luật giao thông và điều kiện thực tế.";
}
