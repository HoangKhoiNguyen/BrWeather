package vn.brweather.push;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * US7.2 (T7.2-3): Firebase Cloud Messaging HTTP v1 sender, without the Firebase Admin SDK.
 *
 * Reads the service account JSON from FCM_SERVICE_ACCOUNT_FILE (a file mounted into the backend container, never
 * committed), signs a short JWT with its private key (RS256), exchanges it for an OAuth access token (cached ~55
 * minutes) and posts the message. Without the file the sender is disabled and alerts stay in-app only.
 * Tokens, keys and access tokens are never logged.
 */
@Component
public class FcmPushSender implements PushSender {

    static final String SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
    static final String SEND_URL = "https://fcm.googleapis.com/v1/projects/%s/messages:send";
    static final Duration TIMEOUT = Duration.ofSeconds(10);
    private static final Logger log = LoggerFactory.getLogger(FcmPushSender.class);
    private static final ObjectMapper JSON = new ObjectMapper();

    /** The fields of a service account file that are used. */
    record Account(String projectId, String clientEmail, PrivateKey key, String tokenUri) {
    }

    private final Account account;
    private final HttpClient http;
    private String accessToken;
    private Instant accessTokenExpires = Instant.EPOCH;

    public FcmPushSender(@Value("${FCM_SERVICE_ACCOUNT_FILE:}") String file) {
        this.account = load(file);
        this.http = HttpClient.newBuilder().connectTimeout(TIMEOUT).build();
        log.info("push notifications: {}", account == null ? "disabled (no FCM_SERVICE_ACCOUNT_FILE)"
                : "enabled for Firebase project " + account.projectId());
    }

    static Account load(String file) {
        if (file == null || file.isBlank()) {
            return null;
        }
        try {
            return parseAccount(Files.readString(Path.of(file.trim())));
        } catch (Exception e) {
            log.warn("push notifications disabled: cannot read FCM_SERVICE_ACCOUNT_FILE ({})", e.getClass().getSimpleName());
            return null;
        }
    }

    static Account parseAccount(String json) throws Exception {
        JsonNode n = JSON.readTree(json);
        String pem = n.path("private_key").asText("");
        String base64 = pem.replace("-----BEGIN PRIVATE KEY-----", "").replace("-----END PRIVATE KEY-----", "")
                .replaceAll("\\s", "");
        PrivateKey key = KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(base64)));
        String tokenUri = n.path("token_uri").asText("");
        return new Account(n.path("project_id").asText(), n.path("client_email").asText(), key,
                tokenUri.isEmpty() ? "https://oauth2.googleapis.com/token" : tokenUri);
    }

    private static String b64(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /** Signed JWT asking for an FCM access token (RFC 7523 grant). */
    static String jwt(Account a, Instant now) throws Exception {
        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("iss", a.clientEmail());
        claims.put("scope", SCOPE);
        claims.put("aud", a.tokenUri());
        claims.put("iat", now.getEpochSecond());
        claims.put("exp", now.getEpochSecond() + 3600);
        String head = b64("{\"alg\":\"RS256\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
        String body = b64(JSON.writeValueAsString(claims).getBytes(StandardCharsets.UTF_8));
        Signature s = Signature.getInstance("SHA256withRSA");
        s.initSign(a.key());
        s.update((head + "." + body).getBytes(StandardCharsets.US_ASCII));
        return head + "." + body + "." + b64(s.sign());
    }

    /** FCM v1 message: a visible notification plus data the app uses to open the alerts tab. */
    static String message(String token, String title, String body, Map<String, String> data) throws Exception {
        Map<String, Object> msg = new LinkedHashMap<>();
        msg.put("token", token);
        msg.put("notification", Map.of("title", title, "body", body));
        msg.put("data", data);
        msg.put("android", Map.of("priority", "HIGH"));
        return JSON.writeValueAsString(Map.of("message", msg));
    }

    /** 404, or 400 naming the token, means the token is dead; anything else non-2xx is a failure. */
    static Result classify(int status, String body) {
        if (status / 100 == 2) {
            return Result.SENT;
        }
        String b = body == null ? "" : body;
        if (status == 404 || b.contains("UNREGISTERED")
                || (status == 400 && b.toLowerCase().contains("registration token"))) {
            return Result.INVALID_TOKEN;
        }
        return Result.FAILED;
    }

    @Override
    public boolean enabled() {
        return account != null;
    }

    private synchronized String accessToken() throws Exception {
        Instant now = Instant.now();
        if (accessToken != null && now.isBefore(accessTokenExpires)) {
            return accessToken;
        }
        String form = "grant_type=" + URLEncoder.encode("urn:ietf:params:oauth:grant-type:jwt-bearer", StandardCharsets.UTF_8)
                + "&assertion=" + jwt(account, now);
        HttpResponse<String> res = http.send(HttpRequest.newBuilder(URI.create(account.tokenUri())).timeout(TIMEOUT)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form)).build(), HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() / 100 != 2) {
            throw new IllegalStateException("OAuth token HTTP " + res.statusCode());
        }
        JsonNode n = JSON.readTree(res.body());
        accessToken = n.path("access_token").asText();
        accessTokenExpires = now.plusSeconds(Math.max(60, n.path("expires_in").asLong(3600) - 300));
        return accessToken;
    }

    @Override
    public Result send(String token, String title, String body, Map<String, String> data) {
        if (account == null) {
            return Result.DISABLED;
        }
        try {
            HttpResponse<String> res = http.send(HttpRequest.newBuilder(
                    URI.create(String.format(SEND_URL, account.projectId()))).timeout(TIMEOUT)
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + accessToken())
                    .POST(HttpRequest.BodyPublishers.ofString(message(token, title, body, data))).build(),
                    HttpResponse.BodyHandlers.ofString());
            Result r = classify(res.statusCode(), res.body());
            if (r == Result.FAILED) {
                log.warn("push failed: HTTP {}", res.statusCode());
            }
            return r;
        } catch (Exception e) {
            log.warn("push failed: {}", e.getClass().getSimpleName());
            return Result.FAILED;
        }
    }
}
