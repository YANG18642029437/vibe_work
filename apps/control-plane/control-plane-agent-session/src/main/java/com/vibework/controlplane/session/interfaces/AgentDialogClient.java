package com.vibework.controlplane.session.interfaces;

import com.vibework.controlplane.session.domain.dto.AgentDialogSessionResult;
import com.vibework.controlplane.session.domain.dto.CreateAgentDialogSessionRequest;

public interface AgentDialogClient {
  AgentDialogSessionResult createSession(CreateAgentDialogSessionRequest input);
}
