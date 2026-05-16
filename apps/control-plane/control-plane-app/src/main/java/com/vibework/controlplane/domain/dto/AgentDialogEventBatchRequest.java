package com.vibework.controlplane.domain.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public record AgentDialogEventBatchRequest(
    int schemaVersion,
    Source source,
    List<Event> events
) {
  public record Source(String projectId, String sandboxId, String agentDialogInstanceId) {}

  public record Event(
      String eventId,
      String eventType,
      Instant occurredAt,
      Map<String, Object> payload
  ) {}
}
