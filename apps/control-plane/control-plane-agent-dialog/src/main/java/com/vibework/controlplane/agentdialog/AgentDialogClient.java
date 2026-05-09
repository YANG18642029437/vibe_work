package com.vibework.controlplane.agentdialog;

import com.vibework.controlplane.domain.dto.AgentDialogSessionResult;
import com.vibework.controlplane.domain.dto.CreateAgentDialogSessionRequest;

public interface AgentDialogClient {
  AgentDialogSessionResult createSession(CreateAgentDialogSessionRequest input);
}
