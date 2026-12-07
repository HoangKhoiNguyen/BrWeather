package vn.brweather.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import vn.brweather.fires.FireService;

/** US10.1: satellite fire hotspots around Hanoi in the last 24 or 48 hours. */
@RestController
@RequestMapping("/api/v1/fires")
public class FireController {

    private final FireService fires;

    public FireController(FireService fires) {
        this.fires = fires;
    }

    @GetMapping
    public FireService.Response recent(@RequestParam(required = false) Integer hours,
            @RequestParam(required = false) Double lat, @RequestParam(required = false) Double lon) {
        return fires.recent(hours, lat, lon);
    }
}
