package vn.brweather.explain;

/** Something that turns a system prompt and a user message into text (US6.1, T6.1-4). */
public interface LlmClient {

    /** Thrown when the provider says the rate limit or budget is used up (HTTP 429). */
    class QuotaExceededException extends RuntimeException {
        public QuotaExceededException(String message) {
            super(message);
        }
    }

    String generate(String system, String user) throws Exception;

    String model();
}
