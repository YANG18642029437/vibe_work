# Java Agent Session Control Plane Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Java control-plane no-task agent session APIs that persist session route metadata and proxy browser requests to container-side `agent-bridge`.

**Architecture:** PostgreSQL stores `vw_agent_sessions` metadata only. `AgentSessionService` creates either a local bridge-backed session or an OpenSandbox-backed session, then calls `AgentBridgeClient`; `AgentSessionController` exposes no-task APIs and forwards SSE through `SseEmitter`.

**Tech Stack:** Java 21, Spring Boot MVC, MyBatis-Plus, Flyway, JDK HttpClient, PostgreSQL.

---

## Task 1: Metadata Schema

**Files:**
- Create `control-plane-postgres-mybatis/src/main/resources/db/migration/V3__add_agent_sessions.sql`
- Create `domain/entity/AgentSessionEntity.java`
- Create `mapper/AgentSessionMapper.java`

- [ ] Add `vw_agent_sessions` migration with unique `agent_session_id`, FK to `vw_projects(project_id)`, indexes on project and updated time.
- [ ] Add MyBatis entity fields matching the table.
- [ ] Add `BaseMapper<AgentSessionEntity>`.

## Task 2: Clients

**Files:**
- Modify `VibeWorkProperties.java`
- Modify `HttpClientSupport.java`
- Create `support/AgentBridgeClient.java`
- Create `support/OpenSandboxClient.java`
- Test `AgentBridgeClientTest.java`
- Test `OpenSandboxClientTest.java`

- [ ] Add config for local bridge, bridge token, OpenSandbox enabled/base URL/API key/image/resources/timeout.
- [ ] Extend HTTP helper with GET and streaming support.
- [ ] Implement `AgentBridgeClient#createSession`, `#sendMessage`, `#readSession`, `#openEventStream`.
- [ ] Implement `OpenSandboxClient#createSandbox`, `#getSandbox`, `#getEndpoint` using official OpenSandbox REST paths.
- [ ] Use local `HttpServer` tests for request paths, headers, and response parsing.

## Task 3: Service

**Files:**
- Create `service/AgentSessionService.java`
- Create `service/impl/AgentSessionServiceImpl.java`
- Create DTOs: `CreateAgentSessionRequest`, `SendAgentSessionMessageRequest`
- Test `AgentSessionServiceImplTest.java`

- [ ] Write service tests for local bridge mode: project exists, bridge session created, row inserted.
- [ ] Write service tests for send message: row loaded, bridge called, status/lastActive updated.
- [ ] Implement local mode first; OpenSandbox mode creates sandbox and endpoint before bridge session.

## Task 4: Controller and SSE Proxy

**Files:**
- Create `controller/AgentSessionController.java`
- Test `AgentSessionControllerTest.java`

- [ ] Add routes: create/list/get/send/stream.
- [ ] Implement response mapper for `agentSession` view.
- [ ] Implement SSE proxy by reading bridge SSE lines and sending Spring `SseEmitter.event()` with name/id/data.
- [ ] Controller tests verify status codes and service calls; SSE proxy covered by client/service tests plus build.

## Task 5: Docs and Verification

**Files:**
- Update `docs/AI_CONTEXT.md`
- Create summary and handover docs

- [ ] Run `bash ./scripts/with-env.sh pnpm run test:control-plane-java`.
- [ ] Run `bash ./scripts/with-env.sh pnpm run build:control-plane-java`.
- [ ] Run local bridge smoke if service is available.
- [ ] Commit and push.
