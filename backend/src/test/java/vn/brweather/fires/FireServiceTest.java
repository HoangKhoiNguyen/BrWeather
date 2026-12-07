package vn.brweather.fires;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;

/** US10.1: hotspot list, distance to the chosen place, and the "phát hiện từ vệ tinh" wording. */
class FireServiceTest {

    static final Instant T = Instant.parse("2026-12-06T00:58:00Z");
    static final List<FireService.Hotspot> ROWS = List.of(
            new FireService.Hotspot(T, 21.2521, 105.6460, "NOAA-20", "nominal", 13.46, null),
            new FireService.Hotspot(T, 21.1929, 105.7639, "NOAA-21", null, null, null));

    @Test
    void onlyTwentyFourOrFortyEightHours() {
        assertEquals(48, FireService.validHours(null));
        assertEquals(24, FireService.validHours(24));
        assertThrows(IllegalArgumentException.class, () -> FireService.validHours(72));
    }

    @Test
    void nearestFirstWithDistanceWhenAPlaceIsGiven() {
        FireService.Response r = FireService.build(48, ROWS, T, 21.0285, 105.8542);
        assertEquals("NOAA-21", r.hotspots().get(0).satellite());
        assertTrue(r.hotspots().get(0).distanceKm() < r.hotspots().get(1).distanceKm());
        assertTrue(r.note().startsWith("Điểm cháy phát hiện từ vệ tinh"));
        assertTrue(r.note().contains("không phải nguyên nhân chắc chắn"));
    }

    @Test
    void withoutAPlaceTheOrderIsKeptAndNoDistance() {
        FireService.Response r = FireService.build(24, ROWS, null, null, null);
        assertEquals("NOAA-20", r.hotspots().get(0).satellite());
        assertNull(r.hotspots().get(0).distanceKm());
        assertNull(r.latestFetchedAt());
    }
}
