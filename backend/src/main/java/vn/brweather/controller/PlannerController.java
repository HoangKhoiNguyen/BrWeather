package vn.brweather.controller;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import vn.brweather.planner.PlannerService;
import vn.brweather.util.Geo;

/** US8.1: up to 3 windows to go out within the next 24 hours, each with its reason. */
@RestController
@RequestMapping("/api/v1/recommendations")
public class PlannerController {

    private final PlannerService planner;

    public PlannerController(PlannerService planner) {
        this.planner = planner;
    }

    @PostMapping
    public PlannerService.Response plan(@RequestBody PlannerService.Request req) {
        if (req != null && req.lat() != null && req.lon() != null) {
            Geo.requireValid(req.lat(), req.lon());
        }
        return planner.plan(req);
    }
}
