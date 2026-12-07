package vn.brweather.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import vn.brweather.compare.SourceCompareService;

/** US4.3: why the app's PM2.5 differs from other sources. */
@RestController
@RequestMapping("/api/v1/sources")
public class SourceController {

    private final SourceCompareService service;

    public SourceController(SourceCompareService service) {
        this.service = service;
    }

    @GetMapping("/compare")
    public SourceCompareService.Response compare(@RequestParam double lat, @RequestParam double lon) {
        return service.compare(lat, lon);
    }
}
