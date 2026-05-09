package com.vibework.controlplane.service.impl;

import com.vibework.controlplane.agentdialog.HttpAgentDialogClient;
import com.vibework.controlplane.service.AgentDialogService;
import com.vibework.controlplane.session.interfaces.AgentDialogClient;
import com.vibework.controlplane.session.domain.dto.AgentDialogSessionResult;
import com.vibework.controlplane.session.domain.dto.CreateAgentDialogSessionRequest;
import org.springframework.stereotype.Service;

@Service
public class AgentDialogServiceImpl implements AgentDialogService, AgentDialogClient {
  private final HttpAgentDialogClient httpAgentDialogClient;

  public AgentDialogServiceImpl(HttpAgentDialogClient httpAgentDialogClient) {
    this.httpAgentDialogClient = httpAgentDialogClient;
  }

  @Override
  public AgentDialogSessionResult createSession(CreateAgentDialogSessionRequest input) {
    return httpAgentDialogClient.createSession(input);
  }
}
