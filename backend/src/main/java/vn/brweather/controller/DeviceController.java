package vn.brweather.controller;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import vn.brweather.alerts.AlertModels;
import vn.brweather.alerts.AlertRepository;
import vn.brweather.alerts.AlertService;
import vn.brweather.util.Geo;

/**
 * US7.1: watched places, thresholds and in-app alerts of an anonymous device (no login). The device id is a
 * random UUID the app creates and keeps on the phone.
 */
@RestController
@RequestMapping("/api/v1/devices/{deviceId}")
public class DeviceController {

    static final int MAX_SUBSCRIPTIONS = 5;

    private final AlertRepository repo;
    private final AlertService alerts;

    public DeviceController(AlertRepository repo, AlertService alerts) {
        this.repo = repo;
        this.alerts = alerts;
    }

    @GetMapping("/subscriptions")
    public List<AlertModels.Subscription> subscriptions(@PathVariable UUID deviceId) {
        return repo.subscriptions(deviceId).stream().map(DeviceController::toApi).toList();
    }

    /** Replace the device's watched places with the given list (ids keep existing entries and their alerts). */
    @PutMapping("/subscriptions")
    public List<AlertModels.Subscription> replace(@PathVariable UUID deviceId,
            @RequestBody List<AlertModels.Subscription> body) {
        validate(body);
        repo.replaceSubscriptions(deviceId, body);
        return subscriptions(deviceId);
    }

    @GetMapping("/alerts")
    public List<AlertModels.AlertEvent> alerts(@PathVariable UUID deviceId, @RequestParam(defaultValue = "7") int days) {
        if (days < 1 || days > 30) {
            throw new IllegalArgumentException("days must be 1..30");
        }
        return alerts.recent(deviceId, days);
    }

    /** Evaluate this device's subscriptions now (demo and acceptance tests); normal checks run every hour. */
    @PostMapping("/alerts/check")
    public Map<String, Integer> checkNow(@PathVariable UUID deviceId) {
        return Map.of("sent", alerts.checkDevice(deviceId));
    }

    /** Delete everything stored for this device (subscriptions and alerts). */
    @DeleteMapping
    public ResponseEntity<Void> delete(@PathVariable UUID deviceId) {
        repo.deleteDevice(deviceId);
        return ResponseEntity.noContent().build();
    }

    static void validate(List<AlertModels.Subscription> body) {
        if (body == null) {
            throw new IllegalArgumentException("body must be a list of subscriptions");
        }
        if (body.size() > MAX_SUBSCRIPTIONS) {
            throw new IllegalArgumentException("at most " + MAX_SUBSCRIPTIONS + " watched places");
        }
        for (AlertModels.Subscription s : body) {
            if (s.label() == null || s.label().isBlank() || s.label().length() > 40) {
                throw new IllegalArgumentException("label is required (max 40 characters)");
            }
            if (s.lat() == null || s.lon() == null) {
                throw new IllegalArgumentException("lat and lon are required");
            }
            Geo.requireValid(s.lat(), s.lon());
            if (s.pm25Threshold() == null || s.pm25Threshold() < 5 || s.pm25Threshold() > 500) {
                throw new IllegalArgumentException("pm25Threshold must be 5..500 µg/m³");
            }
        }
    }

    static AlertModels.Subscription toApi(AlertRepository.Row r) {
        return new AlertModels.Subscription(r.id(), r.label(), r.lat(), r.lon(), r.pm25Threshold(), r.useForecast(),
                r.enabled());
    }
}
