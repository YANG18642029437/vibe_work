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
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class OpenSandboxClientTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void createSandboxReadSandboxAndResolveEndpointUseOfficialSdkAndBridgeHealthCheck() throws Exception {
        AtomicReference<String> apiKeyHeader = new AtomicReference<>();
        AtomicReference<JsonNode> createBody = new AtomicReference<>();
        AtomicReference<String> healthPath = new AtomicReference<>();
        List<String> requestedPaths = new ArrayList<>();

        try (HttpServerHandle handle = startServer(exchange -> {
            String path = exchange.getRequestURI().getPath();
            requestedPaths.add(exchange.getRequestMethod() + " " + path + "?" + exchange.getRequestURI().getQuery());
            if ("POST".equals(exchange.getRequestMethod()) && "/v1/sandboxes".equals(path)) {
                apiKeyHeader.set(exchange.getRequestHeaders().getFirst("OPEN-SANDBOX-API-KEY"));
                createBody.set(readJson(exchange));
                writeJson(
                    exchange,
                    200,
                    """
                        {
                          "id": "sbx_1",
                          "image": {
                            "uri": "vibe-work/agent-bridge:local"
                          },
                          "status": {
                            "state": "Running",
                            "reason": "READY",
                            "message": "Sandbox is ready.",
                            "lastTransitionAt": "2026-04-30T05:00:10Z"
                          },
                          "metadata": {
                            "projectId": "project_1"
                          },
                          "expiresAt": "2026-04-30T06:00:00Z",
                          "createdAt": "2026-04-30T05:00:00Z",
                          "entrypoint": ["node", "dist/index.js"]
                        }
                        """
                );
                return;
            }
            if ("GET".equals(exchange.getRequestMethod()) && "/v1/sandboxes/sbx_1".equals(path)) {
                writeJson(
                    exchange,
                    200,
                    """
                        {
                          "id": "sbx_1",
                          "image": {
                            "uri": "vibe-work/agent-bridge:local"
                          },
                          "status": {
                            "state": "Running",
                            "reason": "READY",
                            "message": "Sandbox is ready.",
                            "lastTransitionAt": "2026-04-30T05:00:10Z"
                          },
                          "metadata": {
                            "projectId": "project_1"
                          },
                          "expiresAt": "2026-04-30T06:00:00Z",
                          "createdAt": "2026-04-30T05:00:00Z",
                          "entrypoint": ["node", "dist/index.js"]
                        }
                        """
                );
                return;
            }
            if (
                "GET".equals(exchange.getRequestMethod()) &&
                "/v1/sandboxes/sbx_1/endpoints/44772".equals(path) &&
                "use_server_proxy=true".equals(exchange.getRequestURI().getQuery())
            ) {
                int localPort = exchange.getLocalAddress().getPort();
                writeJson(
                    exchange,
                    200,
                    """
                        {
                          "endpoint": "127.0.0.1:%d/proxy/44772",
                          "headers": {
                            "X-Forwarded-Test": "1"
                          }
                        }
                        """.formatted(localPort)
                );
                return;
            }
            if (
                "GET".equals(exchange.getRequestMethod()) &&
                "/v1/sandboxes/sbx_1/endpoints/18080".equals(path) &&
                "use_server_proxy=true".equals(exchange.getRequestURI().getQuery())
            ) {
                int localPort = exchange.getLocalAddress().getPort();
                writeJson(
                    exchange,
                    200,
                    """
                        {
                          "endpoint": "127.0.0.1:%d/proxy/18080",
                          "headers": {
                            "X-Forwarded-Test": "1"
                          }
                        }
                        """.formatted(localPort)
                );
                return;
            }
            if (
                "GET".equals(exchange.getRequestMethod()) &&
                "/v1/sandboxes/sbx_1/endpoints/8787".equals(path) &&
                "use_server_proxy=true".equals(exchange.getRequestURI().getQuery())
            ) {
                int localPort = exchange.getLocalAddress().getPort();
                writeJson(
                    exchange,
                    200,
                    """
                        {
                          "endpoint": "127.0.0.1:%d/proxy/8787",
                          "url": "http://127.0.0.1:%d/proxy/8787",
                          "headers": {
                            "X-Forwarded-Test": "1"
                          }
                        }
                        """.formatted(localPort, localPort)
                );
                return;
            }
            if ("GET".equals(exchange.getRequestMethod()) && "/proxy/8787/healthz".equals(path)) {
                healthPath.set(path);
                writeJson(exchange, 200, "{\"ok\":true}");
                return;
            }
            writeJson(exchange, 404, "{\"message\":\"not found\"}");
        })) {
            VibeWorkProperties properties = new VibeWorkProperties();
            properties.setOpenSandboxBaseUrl(handle.baseUrl());
            properties.setOpenSandboxApiKey("opensandbox-secret");
            properties.setOpenSandboxUseServerProxy(true);
            properties.setAgentBridgePort(8787);
            OpenSandboxClient client = new OpenSandboxClient(properties, objectMapper);

            OpenSandboxClient.SandboxInfo created = client.createSandbox(
                new OpenSandboxClient.CreateSandboxInput(
                    "vibe-work/agent-bridge:local",
                    List.of("node", "dist/index.js"),
                    3600,
                    Map.of("cpu", "500m", "memory", "1Gi"),
                    Map.of("AGENT_BRIDGE_PORT", "8787"),
                    Map.of("projectId", "project_1")
                )
            );
            OpenSandboxClient.SandboxInfo sandbox = client.getSandbox("sbx_1");
            OpenSandboxClient.SandboxEndpoint endpoint = client.getEndpoint("sbx_1", 8787, true);

            assertEquals("opensandbox-secret", apiKeyHeader.get());
            assertEquals("vibe-work/agent-bridge:local", createBody.get().path("image").path("uri").asText());
            assertEquals("500m", createBody.get().path("resourceLimits").path("cpu").asText());
            assertEquals("project_1", createBody.get().path("metadata").path("projectId").asText());
            assertEquals("Running", created.status().state());
            assertEquals("Running", sandbox.status().state());
            assertEquals("/proxy/8787/healthz", healthPath.get());
            assertEquals("127.0.0.1:" + handle.server().getAddress().getPort() + "/proxy/8787", endpoint.endpoint());
            assertEquals(handle.baseUrl() + "/proxy/8787", endpoint.url());
            assertEquals("1", endpoint.headers().get("X-Forwarded-Test"));
            assertNotNull(sandbox.expiresAt());
            assertEquals(true, requestedPaths.stream().anyMatch(path -> path.startsWith("GET /v1/sandboxes/sbx_1/endpoints/44772")));
            assertEquals(true, requestedPaths.stream().anyMatch(path -> path.startsWith("GET /v1/sandboxes/sbx_1/endpoints/18080")));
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
