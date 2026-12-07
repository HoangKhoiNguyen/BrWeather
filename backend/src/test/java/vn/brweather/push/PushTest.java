package vn.brweather.push;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import vn.brweather.alerts.AlertRepository;
import vn.brweather.alerts.AlertService;
import vn.brweather.alerts.AlertServiceAccess;

/** US7.2: FCM HTTP v1 request pieces, and pushing only alerts that were not suppressed. */
class PushTest {

    static final ObjectMapper JSON = new ObjectMapper();

    static KeyPair keys() throws Exception {
        KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
        g.initialize(2048);
        return g.generateKeyPair();
    }

    @Test
    void serviceAccountIsReadAndTheJwtIsSignedWithIt() throws Exception {
        KeyPair kp = keys();
        String pem = ("-----BEGIN PRIVATE KEY-----\n"
                + Base64.getMimeEncoder(64, "\n".getBytes(StandardCharsets.US_ASCII)).encodeToString(kp.getPrivate().getEncoded())
                + "\n-----END PRIVATE KEY-----\n").replace("\n", "\\n"); // as escaped in the JSON file
        String json = "{\"type\":\"service_account\",\"project_id\":\"brweather-test\",\"client_email\":"
                + "\"push@brweather-test.iam.gserviceaccount.com\",\"private_key\":\"" + pem + "\","
                + "\"token_uri\":\"https://oauth2.googleapis.com/token\"}";
        FcmPushSender.Account a = FcmPushSender.parseAccount(json);
        assertEquals("brweather-test", a.projectId());

        Instant now = Instant.parse("2026-12-07T14:00:00Z");
        String[] parts = FcmPushSender.jwt(a, now).split("\\.");
        assertEquals(3, parts.length);
        JsonNode claims = JSON.readTree(new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8));
        assertEquals("push@brweather-test.iam.gserviceaccount.com", claims.path("iss").asText());
        assertEquals(FcmPushSender.SCOPE, claims.path("scope").asText());
        assertEquals("https://oauth2.googleapis.com/token", claims.path("aud").asText());
        assertEquals(now.getEpochSecond() + 3600, claims.path("exp").asLong());
        Signature v = Signature.getInstance("SHA256withRSA");
        v.initVerify(kp.getPublic());
        v.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        assertTrue(v.verify(Base64.getUrlDecoder().decode(parts[2])), "signature verifies with the public key");
    }

    @Test
    void messageHasNotificationDataAndHighPriority() throws Exception {
        JsonNode m = JSON.readTree(FcmPushSender.message("tok", "Cảnh báo PM2.5: Nhà", "PM2.5 62 µg/m³",
                Map.of("type", "pm25_alert", "alertId", "42"))).path("message");
        assertEquals("tok", m.path("token").asText());
        assertEquals("Cảnh báo PM2.5: Nhà", m.path("notification").path("title").asText());
        assertEquals("42", m.path("data").path("alertId").asText());
        assertEquals("HIGH", m.path("android").path("priority").asText());
    }

    @Test
    void deadTokensAreRecognised() {
        assertEquals(PushSender.Result.SENT, FcmPushSender.classify(200, "{}"));
        assertEquals(PushSender.Result.INVALID_TOKEN, FcmPushSender.classify(404, ""));
        assertEquals(PushSender.Result.INVALID_TOKEN, FcmPushSender.classify(400,
                "{\"error\":{\"status\":\"INVALID_ARGUMENT\",\"message\":\"The registration token is not a valid FCM registration token\"}}"));
        assertEquals(PushSender.Result.INVALID_TOKEN, FcmPushSender.classify(403, "{\"details\":[{\"errorCode\":\"UNREGISTERED\"}]}"));
        assertEquals(PushSender.Result.FAILED, FcmPushSender.classify(500, ""));
        assertEquals(PushSender.Result.DISABLED, new FcmPushSender("").send("t", "a", "b", Map.of()));
    }

    /** Push stub recording what is sent; answers with a fixed result. */
    static final class FakePush implements PushSender {
        final List<String> sent = new ArrayList<>();
        Result answer = Result.SENT;
        boolean on = true;

        public boolean enabled() {
            return on;
        }

        public Result send(String token, String title, String body, Map<String, String> data) {
            sent.add(token + "|" + title + "|" + data.get("alertId"));
            return answer;
        }
    }

    /** Repository stub: one device with a token, records when it is cleared. */
    static final class FakeRepo extends AlertRepository {
        String token = "tok-1";

        FakeRepo() {
            super(null);
        }

        @Override
        public Optional<String> pushToken(UUID deviceId) {
            return Optional.ofNullable(token);
        }

        @Override
        public void clearPushToken(UUID deviceId) {
            token = null;
        }
    }

    static final AlertRepository.Row SUB = new AlertRepository.Row(5, UUID.fromString("00000000-0000-4000-8000-000000000001"),
            "Nhà", 21.03, 105.85, 50, true, true);

    @Test
    void anAlertIsPushedWithItsIdAndADeadTokenIsForgotten() {
        FakePush push = new FakePush();
        FakeRepo repo = new FakeRepo();
        AlertService svc = new AlertService(repo, null, 60, push);
        AlertServiceAccess.notify(svc, SUB, 42, "PM2.5 vượt ngưỡng");
        assertEquals(List.of("tok-1|Cảnh báo PM2.5: Nhà|42"), push.sent);

        push.answer = PushSender.Result.INVALID_TOKEN;
        AlertServiceAccess.notify(svc, SUB, 43, "PM2.5 vượt ngưỡng");
        assertEquals(null, repo.token, "token removed after FCM says it is dead");
        AlertServiceAccess.notify(svc, SUB, 44, "PM2.5 vượt ngưỡng");
        assertEquals(2, push.sent.size(), "no token, nothing sent");
    }

    @Test
    void nothingIsSentWhenPushIsNotConfigured() {
        FakePush push = new FakePush();
        push.on = false;
        AlertService svc = new AlertService(new FakeRepo(), null, 60, push);
        AlertServiceAccess.notify(svc, SUB, 42, "x");
        assertEquals(List.of(), push.sent);
        assertEquals(PushSender.Result.DISABLED, svc.sendTest(SUB.deviceId()));
    }
}
