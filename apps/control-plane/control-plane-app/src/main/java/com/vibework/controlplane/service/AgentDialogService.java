package com.vibework.controlplane.service;

import com.vibework.controlplane.session.domain.dto.AgentDialogSessionResult;
import com.vibework.controlplane.session.domain.dto.CreateAgentDialogSessionRequest;

public interface AgentDialogService {
  AgentDialogSessionResult createSession(CreateAgentDialogSessionRequest input);
}
