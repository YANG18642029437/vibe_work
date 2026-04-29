package com.vibework.controlplane.support;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.domain.entity.TaskEntity;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class AiPlanningSupportTest {

    @Test
    void buildsHtmlPlanningWhenPromptContainsHtmlKeyword() {
        ObjectMapper objectMapper = new ObjectMapper();
        VibeWorkProperties properties = new VibeWorkProperties();
        AiPlanningSupport support = new AiPlanningSupport(properties, objectMapper, new PiAgentPlanningClient(properties, objectMapper));
        AiPlanningSupport.AiPlanning planning = support.build("请生成一个 html 页面");
        assertEquals("html_scaffold", planning.strategy());
        assertEquals("rule-based", planning.mode());
    }

    @Test
    void buildsReadmePlanningAsFallback() {
        ObjectMapper objectMapper = new ObjectMapper();
        VibeWorkProperties properties = new VibeWorkProperties();
        AiPlanningSupport support = new AiPlanningSupport(properties, objectMapper, new PiAgentPlanningClient(properties, objectMapper));
        AiPlanningSupport.AiPlanning planning = support.build("do something");
        assertEquals("readme_seed", planning.strategy());
        assertEquals("rule-based", planning.mode());
    }

    @Test
    void usesPiAgentPlanningWhenEnabled() throws IOException {
        ObjectMapper objectMapper = new ObjectMapper();
        AtomicReference<String> requestBody = new AtomicReference<>("");
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/planning/build", exchange -> {
            requestBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] response = """
                {
                  "mode": "pi-rule-based",
                  "prompt": "生成一个 html 页面",
                  "strategy": "html_scaffold",
                  "steps": ["pi-agent 规划"],
                  "command": "printf '<!doctype html><html><body><h1>PI Agent</h1></body></html>' > index.html",
                  "codeReferences": [
                    { "path": "index.html", "source": "pi_agent_planning" }
                  ],
                  "provider": "pi-agent",
                  "model": "rule-based",
                  "latencyMs": 3
                }
                """.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("content-type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        server.start();

        try {
            VibeWorkProperties properties = new VibeWorkProperties();
            properties.setPiAgentEnabled(true);
            properties.setPiAgentBaseUrl("http://127.0.0.1:" + server.getAddress().getPort());
            AiPlanningSupport support = new AiPlanningSupport(properties, objectMapper, new PiAgentPlanningClient(properties, objectMapper));
            TaskEntity task = TaskEntity.builder()
                .projectId("project_1")
                .taskId("task_1")
                .title("首页生成")
                .build();

            AiPlanningSupport.AiPlanning planning = support.build(task, "生成一个 html 页面");

            assertEquals("pi-rule-based", planning.mode());
            assertEquals("html_scaffold", planning.strategy());
            assertEquals("printf '<!doctype html><html><body><h1>PI Agent</h1></body></html>' > index.html", planning.command());
            assertEquals(1, planning.codeReferences().size());
            assertEquals("index.html", planning.codeReferences().get(0).path());
            assertEquals("project_1", objectMapper.readTree(requestBody.get()).path("projectId").asText());
            assertEquals("task_1", objectMapper.readTree(requestBody.get()).path("taskId").asText());
            assertEquals("project_project_1__task_task_1", objectMapper.readTree(requestBody.get()).path("sessionKey").asText());
            assertEquals("首页生成", objectMapper.readTree(requestBody.get()).path("context").path("taskTitle").asText());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void fallsBackToRuleBasedWhenPiAgentFails() throws IOException {
        ObjectMapper objectMapper = new ObjectMapper();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/planning/build", exchange -> {
            byte[] response = "{\"error\":{\"code\":\"PI_PLANNING_FAILED\",\"message\":\"boom\"}}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("content-type", "application/json");
            exchange.sendResponseHeaders(500, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        server.start();

        try {
            VibeWorkProperties properties = new VibeWorkProperties();
            properties.setPiAgentEnabled(true);
            properties.setPiAgentBaseUrl("http://127.0.0.1:" + server.getAddress().getPort());
            AiPlanningSupport support = new AiPlanningSupport(properties, objectMapper, new PiAgentPlanningClient(properties, objectMapper));

            AiPlanningSupport.AiPlanning planning = support.build("生成一个 html 页面");

            assertEquals("rule-based", planning.mode());
            assertEquals("html_scaffold", planning.strategy());
        } finally {
            server.stop(0);
        }
    }
}
