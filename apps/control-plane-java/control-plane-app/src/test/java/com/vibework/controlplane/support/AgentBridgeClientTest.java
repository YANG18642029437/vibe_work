package com.vibework.controlplane.support;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import com.vibework.controlplane.config.VibeWorkProperties;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class AgentBridgeClientTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void createSessionReadSessionAndSendMessageIncludeBridgeTokenHeader() throws Exception {
        AtomicReference<String> createAuthHeader = new AtomicReference<>();
        AtomicReference<String> messageAuthHeader = new AtomicReference<>();
        AtomicReference<JsonNode> createBody = new AtomicReference<>();
        AtomicReference<JsonNode> messageBody = new AtomicReference<>();

        try (HttpServerHandle handle = startServer(exchange -> {
            String path = exchange.getRequestURI().getPath();
            if ("POST".equals(exchange.getRequestMethod()) && "/v1/sessions".equals(path)) {
                createAuthHeader.set(exchange.getRequestHeaders().getFirst("X-Agent-Bridge-Token"));
                createBody.set(readJson(exchange));
                writeJson(
                    exchange,
                    200,
                    """
                        {"bridgeSessionId":"bridge_1","provider":"codex","runnerMode":"codex_exec_resume","status":"ready","workspacePath":"/workspace"}
                        """
                );
                return;
            }
            if ("GET".equals(exchange.getRequestMethod()) && "/v1/sessions/bridge_1".equals(path)) {
                writeJson(
                    exchange,
                    200,
                    """
                        {"bridgeSessionId":"bridge_1","provider":"codex","runnerMode":"codex_exec_resume","status":"running","workspacePath":"/workspace"}
                        """
                );
                return;
            }
            if ("POST".equals(exchange.getRequestMethod()) && "/v1/sessions/bridge_1/messages".equals(path)) {
                messageAuthHeader.set(exchange.getRequestHeaders().getFirst("X-Agent-Bridge-Token"));
                messageBody.set(readJson(exchange));
                writeJson(exchange, 202, "{\"accepted\":true,\"runId\":\"run-msg_1\"}");
                return;
            }
            writeJson(exchange, 404, "{\"message\":\"not found\"}");
        })) {
            VibeWorkProperties properties = new VibeWorkProperties();
            properties.setAgentBridgeToken("bridge-secret");
            AgentBridgeClient client = new AgentBridgeClient(properties, objectMapper);

            AgentBridgeClient.BridgeSessionView created = client.createSession(
                handle.baseUrl(),
                new AgentBridgeClient.CreateBridgeSessionInput("codex", "codex_exec_resume", "/workspace", "codex-session-1")
            );
            AgentBridgeClient.BridgeSessionView session = client.readSession(handle.baseUrl(), "bridge_1");
            AgentBridgeClient.SendBridgeMessageResult message = client.sendMessage(
                handle.baseUrl(),
                "bridge_1",
                new AgentBridgeClient.SendBridgeMessageInput("msg_1", "hello")
            );

            assertEquals("bridge_1", created.bridgeSessionId());
            assertEquals("running", session.status());
            assertEquals("run-msg_1", message.runId());
            assertEquals("bridge-secret", createAuthHeader.get());
            assertEquals("bridge-secret", messageAuthHeader.get());
            assertEquals("codex", createBody.get().path("provider").asText());
            assertEquals("codex_exec_resume", createBody.get().path("runnerMode").asText());
            assertEquals("/workspace", createBody.get().path("workspacePath").asText());
            assertEquals("codex-session-1", createBody.get().path("externalSessionId").asText());
            assertEquals("msg_1", messageBody.get().path("messageId").asText());
            assertEquals("hello", messageBody.get().path("text").asText());
        }
    }

    @Test
    void openEventStreamReadsBridgeSseBody() throws Exception {
        try (HttpServerHandle handle = startServer(exchange -> {
            if (
                "GET".equals(exchange.getRequestMethod()) &&
                "/v1/sessions/bridge_1/events/stream".equals(exchange.getRequestURI().getPath()) &&
                "afterSeq=7".equals(exchange.getRequestURI().getQuery())
            ) {
                exchange.getResponseHeaders().add("Content-Type", "text/event-stream");
                byte[] response = (
                    "id: 8\n" +
                    "event: assistant_message\n" +
                    "data: {\"seq\":8,\"event\":{\"type\":\"assistant_message\",\"text\":\"hello\"}}\n\n"
                ).getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(200, response.length);
                try (OutputStream outputStream = exchange.getResponseBody()) {
                    outputStream.write(response);
                }
                return;
            }
            writeJson(exchange, 404, "{\"message\":\"not found\"}");
        })) {
            AgentBridgeClient client = new AgentBridgeClient(new VibeWorkProperties(), objectMapper);

            try (InputStream stream = client.openEventStream(handle.baseUrl(), "bridge_1", 7L)) {
                String body = new String(stream.readAllBytes(), StandardCharsets.UTF_8);
                assertEquals(
                    "id: 8\n" +
                        "event: assistant_message\n" +
                        "data: {\"seq\":8,\"event\":{\"type\":\"assistant_message\",\"text\":\"hello\"}}\n\n",
                    body
                );
            }
        }
    }

    private HttpServerHandle startServer(ExchangeHandler handler) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> handler.handle(exchange));
        server.start();
        return new HttpServerHandle(server);
    }

    private JsonNode readJson(HttpExchange exchange) throws IOException {
        try (InputStream body = exchange.getRequestBody()) {
            return objectMapper.readTree(body);
        }
    }

    private void writeJson(HttpExchange exchange, int statusCode, String body) throws IOException {
        byte[] response = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().put("Content-Type", java.util.List.of("application/json"));
        exchange.sendResponseHeaders(statusCode, response.length);
        try (OutputStream outputStream = exchange.getResponseBody()) {
            outputStream.write(response);
        }
    }

    private interface ExchangeHandler {
        void handle(HttpExchange exchange) throws IOException;
    }

    private record HttpServerHandle(HttpServer server) implements AutoCloseable {
        private String baseUrl() {
            return "http://127.0.0.1:" + server.getAddress().getPort();
        }

        @Override
        public void close() {
            server.stop(0);
        }
    }
}
