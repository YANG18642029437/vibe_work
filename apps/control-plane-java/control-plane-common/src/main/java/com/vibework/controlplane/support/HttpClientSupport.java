package com.vibework.controlplane.support;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpHeaders;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class HttpClientSupport {

    private static final Duration DEFAULT_CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration DEFAULT_REQUEST_TIMEOUT = Duration.ofSeconds(30);

    private static final HttpClient HTTP_CLIENT = HttpClient.newBuilder()
        .connectTimeout(DEFAULT_CONNECT_TIMEOUT)
        .build();

    public static HttpResponsePayload postJson(
        String endpoint,
        String requestBody,
        Duration timeout,
        Map<String, String> headers
    ) throws IOException, InterruptedException {
        HttpRequest.Builder builder = baseBuilder(endpoint, timeout, headers)
            .header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(requestBody == null ? "" : requestBody, StandardCharsets.UTF_8));
        HttpResponse<String> response = HTTP_CLIENT.send(
            builder.build(),
            HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)
        );
        return new HttpResponsePayload(response.statusCode(), response.body() == null ? "" : response.body());
    }

    public static HttpResponsePayload get(
        String endpoint,
        Duration timeout,
        Map<String, String> headers
    ) throws IOException, InterruptedException {
        HttpRequest.Builder builder = baseBuilder(endpoint, timeout, headers).GET();
        HttpResponse<String> response = HTTP_CLIENT.send(
            builder.build(),
            HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)
        );
        return new HttpResponsePayload(response.statusCode(), response.body() == null ? "" : response.body());
    }

    public static StreamingHttpResponse openGetStream(
        String endpoint,
        Duration timeout,
        Map<String, String> headers
    ) throws IOException, InterruptedException {
        HttpRequest.Builder builder = baseBuilder(endpoint, timeout, headers).GET();
        HttpResponse<InputStream> response = HTTP_CLIENT.send(builder.build(), HttpResponse.BodyHandlers.ofInputStream());
        return new StreamingHttpResponse(response.statusCode(), response.body(), response.headers());
    }

    private static HttpRequest.Builder baseBuilder(
        String endpoint,
        Duration timeout,
        Map<String, String> headers
    ) {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(endpoint))
            .timeout(resolveTimeout(timeout));
        if (headers != null) {
            headers.forEach((name, value) -> {
                if (name != null && !name.isBlank() && value != null && !value.isBlank()) {
                    builder.header(name, value);
                }
            });
        }
        return builder;
    }

    private static Duration resolveTimeout(Duration timeout) {
        if (timeout == null || timeout.isNegative() || timeout.isZero()) {
            return DEFAULT_REQUEST_TIMEOUT;
        }
        return timeout;
    }

    public record HttpResponsePayload(
        int statusCode,
        String body
    ) {
    }

    public record StreamingHttpResponse(
        int statusCode,
        InputStream body,
        HttpHeaders headers
    ) implements AutoCloseable {

        public Map<String, List<String>> headerMap() {
            return headers.map();
        }

        @Override
        public void close() throws IOException {
            if (body != null) {
                body.close();
            }
        }
    }
}
