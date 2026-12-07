package vn.brweather.push;

import java.util.Map;

/** US7.2: sends one notification to one device token. Implementations never throw. */
public interface PushSender {

    enum Result {
        SENT,
        /** The token is no longer valid (app removed, token rotated): forget it. */
        INVALID_TOKEN,
        FAILED,
        /** Push is not configured on the server (no FCM service account). */
        DISABLED
    }

    boolean enabled();

    Result send(String token, String title, String body, Map<String, String> data);
}
