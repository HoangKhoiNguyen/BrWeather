package vn.brweather.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import vn.brweather.advice.Advice;
import vn.brweather.advice.AdviceService;
import vn.brweather.util.Geo;

/**
 * US6.2 / US6.3: recommendations for a place. profile (optional) is the sensitive group chosen in the app's
 * settings; it is the only health-related value the app sends, and it is not stored.
 */
@RestController
@RequestMapping("/api/v1/advice")
public class AdviceController {

    private final AdviceService advice;

    public AdviceController(AdviceService advice) {
        this.advice = advice;
    }

    @GetMapping
    public Advice get(
            @RequestParam(defaultValue = "" + Geo.DEFAULT_LAT) double lat,
            @RequestParam(defaultValue = "" + Geo.DEFAULT_LON) double lon,
            @RequestParam(required = false) String profile) {
        Geo.requireValid(lat, lon);
        return advice.at(lat, lon, profile == null || profile.isBlank() ? null : profile);
    }
}
