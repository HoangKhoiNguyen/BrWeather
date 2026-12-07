package vn.brweather.controller;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import vn.brweather.route.RouteConditions;
import vn.brweather.route.RouteService;

/** US9.1 / US9.2: conditions at a few points of a trip A -> B, and the best departure times. */
@RestController
@RequestMapping("/api/v1/route-conditions")
public class RouteController {

    private final RouteService routes;

    public RouteController(RouteService routes) {
        this.routes = routes;
    }

    @PostMapping
    public RouteConditions conditions(@RequestBody RouteService.Request req) {
        return routes.conditions(req);
    }
}
