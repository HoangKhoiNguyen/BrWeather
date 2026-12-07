package vn.brweather.controller;

import java.util.Map;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import vn.brweather.explain.ExplanationService;

/**
 * US6.1: POST /api/v1/explanations with {"anomalyId": 123}. Returns rules/explanation_output.schema.json; when
 * "fallback" is true the app shows the "Văn bản mẫu" label.
 */
@RestController
@RequestMapping("/api/v1/explanations")
public class ExplanationController {

    public record Request(Long anomalyId) {
    }

    private final ExplanationService explanations;

    public ExplanationController(ExplanationService explanations) {
        this.explanations = explanations;
    }

    @PostMapping
    public Map<String, Object> explain(@RequestBody Request req) {
        if (req == null || req.anomalyId() == null) {
            throw new IllegalArgumentException("anomalyId is required");
        }
        return explanations.forAnomaly(req.anomalyId())
                .orElseThrow(() -> new NotFoundException("anomaly " + req.anomalyId() + " not found"));
    }
}
