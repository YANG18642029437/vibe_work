import { nanoid } from "nanoid";
import { upsertWorkspaceSystemPromptConfigSync } from "../agent-instructions/agent-instruction-sync";
import { ensureWorkspaceSystemPromptSync } from "../agent-instructions/workspace-system-prompt";
import { createEvent, type AgentEventEnvelope, type FileChangedPayload } from "../events/agent-event";
import type {
  PermissionMode,
  ProviderAdapter,
  ProviderApprovalDecision,
  ProviderApprovalRequest,
  ProviderName,
  RuntimeDefaults,
  RuntimeOverrides,
  RunnerMode
} from "../providers/provider-adapter";
import type { ProviderModelOption } from "../providers/provider-registry";
import { SkillRegistryStore } from "../skills/skill-registry-store";
import { resolveUploadedFiles, type ResolvedUploadedFile, type UploadedFile } from "../uploads/uploaded-file";
import { WorkspaceObservationStore, type WorkspaceChangedFile } from "../workspace/workspace-observation";
import { getWorkspaceGitStatus } from "../workspace/workspace-git-status";
import type { WorkspaceGitStatusFile } from "../workspace/workspace-git-status";
import { EventBus } from "./event-bus";
import { MessageQueue } from "./message-queue";
import {
  buildQueueSnapshot,
  cancelQueuedRun as cancelQueuedRunState,
  type ActiveRunSnapshot,
  type LastRunSnapshot,
  type ProcessQueueItem,
  type ProcessQueueSnapshot
} from "./process-queue-state";
import { ReplayBuffer } from "./replay-buffer";
import { RuntimeStateStore, type PendingApprovalRecord } from "./runtime-state-store";
import { SessionMetadataStore } from "./session-metadata-store";

export interface QueueMessageInput {
  messageId?: string;
  input: {
    text: string;
    attachments?: UploadedFile[];
  };
  overrides?: RuntimeOverrides;
  client?: {
    browserClientId?: string;
  };
}

type QueuedMessage = Omit<QueueMessageInput, "input"> & {
  input: {
    text: string;
    attachments: ResolvedUploadedFile[];
  };
  runId: string;
  messageId: string;
  effective: RuntimeDefaults;
  queuedAt: string;
  isGitGovernance?: boolean;
};

const GIT_GOVERNANCE_MESSAGE = [
  "请使用 $vibe-work-git-governance 处理本轮 AI 会话结束后的 workspace Git 状态。",
  "必须检查 git status 和 diff，排除运行态、密钥、依赖和构建产物，只提交可确认属于本次任务的变更；如果远程可用且权限允许，请 push。",
  "如果无法提交或 push，请说明具体原因。"
].join("\n");
const GIT_GOVERNANCE_SKILL_CODE = "vibe-work-git-governance";

export interface DialogProcessView {
  agentDialogSessionId: string;
  projectId: string;
  agentSessionId: string;
  provider: string;
  runnerMode: string;
  workspacePath: string;
  stateRoot: string;
  availableModels: string[];
  availableModelOptions?: ProviderModelOption[];
  gateway: {
    enabled: boolean;
    source: string;
    baseUrl?: string;
  };
  processState: string;
  externalSessionId: string | null;
  defaults: RuntimeDefaults;
  modeVersion: number;
}

export interface DialogProcessOptions {
  activeRunTimeoutMs?: number;
}

export class DialogProcess {
  readonly queue = new MessageQueue<QueuedMessage>();
  readonly replayBuffer: ReplayBuffer;
  readonly eventBus = new EventBus();
  private processState = "idle";
  private externalSessionId: string | null;
  private readonly defaults: RuntimeDefaults;
  private modeVersion = 1;
  private readonly stateStore: RuntimeStateStore;
  private providerChain: Promise<void> = Promise.resolve();
  private activeRunAbortController: AbortController | null = null;
  private activeRunId: string | null = null;
  private activeRun: ActiveRunSnapshot | null = null;
  private lastRun: LastRunSnapshot | null = null;
  private interruptRequestedRunId: string | null = null;
  private timedOutRunIds = new Set<string>();
  private pendingApprovals = new Map<string, PendingApprovalRecord>();
  private pendingApprovalResolvers = new Map<string, (decision: ProviderApprovalDecision) => void>();
  private readonly workspaceObservation: WorkspaceObservationStore;
  private readonly sessionMetadata: SessionMetadataStore;

  constructor(
    readonly view: Omit<DialogProcessView, "processState" | "externalSessionId" | "defaults" | "modeVersion">,
    private readonly provider: ProviderAdapter,
    defaults: RuntimeDefaults,
    initialExternalSessionId: string | null = null,
    initialModeVersion = 1,
    private readonly processOptions: DialogProcessOptions = {}
  ) {
    this.defaults = defaults;
    this.externalSessionId = initialExternalSessionId;
    this.modeVersion = initialModeVersion;
    this.stateStore = new RuntimeStateStore(this.view.stateRoot);
    this.sessionMetadata = new SessionMetadataStore(this.view.stateRoot);
    this.workspaceObservation = new WorkspaceObservationStore({
      workspacePath: this.view.workspacePath,
      stateRoot: this.view.stateRoot
    });
    this.workspaceObservation.refreshSnapshot();
    this.stateStore.initialize(this.toSessionRecord());
    this.ensureWorkspaceSystemPrompt();
    const latestPersistedSeq = this.stateStore.loadTranscript({
      sessionId: this.view.agentDialogSessionId
    }).latestSeq;
    this.replayBuffer = new ReplayBuffer(200, latestPersistedSeq + 1);
    for (const pending of this.stateStore.loadPendingApprovals()) {
      this.pendingApprovals.set(pending.approvalId, pending);
    }
  }

  snapshot(): DialogProcessView {
    return {
      ...this.view,
      processState: this.processState,
      externalSessionId: this.externalSessionId,
      defaults: this.defaults,
      modeVersion: this.modeVersion
    };
  }

  appendEvent(event: Omit<AgentEventEnvelope, "seq">): AgentEventEnvelope {
    const envelope = this.replayBuffer.append(event);
    this.syncPendingApprovals(envelope);
    this.stateStore.appendTranscriptEvent(envelope);
    this.updateMetadataFromEvent(envelope);
    this.eventBus.broadcast(envelope);
    return envelope;
  }

  loadTranscript(input: { direction?: "backward" | "forward"; beforeSeq?: number; afterSeq?: number; limit?: number }) {
    const transcript = this.stateStore.loadTranscript({
      ...input,
      sessionId: this.view.agentDialogSessionId
    });
    return {
      sessionId: this.view.agentDialogSessionId,
      ...transcript
    };
  }

  listWorkspaceChanges() {
    return this.workspaceObservation.listChanges();
  }

  getQueueSnapshot(): ProcessQueueSnapshot {
    return buildQueueSnapshot({
      processState: toQueueProcessState(this.processState),
      activeRun: this.activeRun,
      queuedMessages: this.queue.snapshot().map((message, index) => toQueueItem(message, index)),
      lastRun: this.lastRun,
      updatedAt: new Date().toISOString()
    });
  }

  cancelQueuedRun(runId: string):
    | { cancelled: true; runId: string; reason: "QUEUED_MESSAGE_CANCELLED" }
    | { cancelled: false; reason: "ACTIVE_RUN_REQUIRES_INTERRUPT" | "RUN_NOT_FOUND" } {
    const result = cancelQueuedRunState(
      this.queue.snapshot().map((message, index) => toQueueItem(message, index)),
      runId,
      this.activeRun
    );
    if (!result.cancelled) {
      return result;
    }
    const removed = this.queue.remove((message) => message.runId === runId);
    if (!removed) {
      return {
        cancelled: false,
        reason: "RUN_NOT_FOUND"
      };
    }
    this.lastRun = {
      runId: removed.runId,
      messageId: removed.messageId,
      status: "cancelled",
      finishedAt: new Date().toISOString(),
      reason: "QUEUED_MESSAGE_CANCELLED"
    };
    this.appendEvent(
      createEvent({
        sessionId: this.view.agentDialogSessionId,
        runId,
        type: "turn.completed",
        payload: {
          status: "cancelled"
        }
      })
    );
    this.persistQueueState();
    this.emitQueueChanged();
    return {
      cancelled: true,
      runId,
      reason: "QUEUED_MESSAGE_CANCELLED"
    };
  }

  recordWorkspaceGitStatus(files: WorkspaceGitStatusFile[]): WorkspaceChangedFile[] {
    const changes = this.workspaceObservation.recordGitStatus(files);
    for (const change of changes) {
      this.appendEvent(
        createEvent({
          sessionId: this.view.agentDialogSessionId,
          type: "file_changed",
          payload: toFileChangedPayload(change)
        })
      );
    }
    return changes;
  }

  recordWorkspaceFileMutation(input: {
    path: string;
    changeType: FileChangedPayload["changeType"];
    sizeBytes?: number;
    modifiedAt?: string;
  }): WorkspaceChangedFile | null {
    const change = this.workspaceObservation.recordFileChange({
      path: input.path,
      changeType: input.changeType ?? "updated",
      source: "observer",
      sizeBytes: input.sizeBytes,
      modifiedAt: input.modifiedAt
    });
    if (!change) {
      return null;
    }
    this.appendEvent(
      createEvent({
        sessionId: this.view.agentDialogSessionId,
        type: "file_changed",
        payload: toFileChangedPayload(change)
      })
    );
    return change;
  }

  resolveApproval(
    approvalId: string,
    input: {
      decision: "approved" | "denied" | "approve_accept_edits";
      comment?: string;
      client?: { browserClientId?: string };
    }
  ) {
    const pending = this.pendingApprovals.get(approvalId);
    if (!pending) {
      throw new Error("APPROVAL_NOT_FOUND");
    }
    this.pendingApprovals.delete(approvalId);
    this.persistPendingApprovals();
    const runId = pending.runId;
    this.appendEvent(
      createEvent({
        sessionId: this.view.agentDialogSessionId,
        runId,
        type: "approval.resolved",
        payload: {
          approvalId,
          decision: input.decision,
          comment: input.comment,
          browserClientId: input.client?.browserClientId
        }
      })
    );
    const resolver = this.pendingApprovalResolvers.get(approvalId);
    if (resolver) {
      this.pendingApprovalResolvers.delete(approvalId);
      resolver(input.decision === "denied" ? "denied" : "approved");
    }
    if (input.decision === "approve_accept_edits") {
      this.setPermissionMode("acceptEdits");
    }
    if (this.pendingApprovals.size === 0 && this.processState === "waiting_approval") {
      this.setProcessState("idle");
    }
    return {
      accepted: true,
      approvalId,
      decision: input.decision,
      permissionMode: this.defaults.permissionMode,
      modeVersion: this.modeVersion
    };
  }

  async queueMessage(input: QueueMessageInput) {
    const attachments = await resolveUploadedFiles(this.view.stateRoot, input.input.attachments ?? []);
    const effective = applyOverrides(this.defaults, input.overrides);
    const queued = {
      ...input,
      input: {
        ...input.input,
        attachments
      },
      messageId: input.messageId ?? `msg_${nanoid(10)}`,
      runId: `run_${nanoid(10)}`,
      effective,
      queuedAt: new Date().toISOString()
    };

    this.stateStore.appendHistoryInput({
      messageId: queued.messageId,
      runId: queued.runId,
      text: queued.input.text,
      attachments: queued.input.attachments.map(toUploadedFile),
      browserClientId: queued.client?.browserClientId,
      effective: queued.effective,
      queuedAt: queued.queuedAt
    });
    this.sessionMetadata.recordMessage(this.view.agentDialogSessionId, {
      role: "user",
      text: queued.input.text
    });
    const queuedLength = this.queue.push(queued);
    this.persistQueueState();
    this.emitQueueChanged();
    this.providerChain = this.providerChain.then(() => this.runQueuedProvider(queued.runId));
    void this.providerChain;

    return {
      accepted: true,
      runId: queued.runId,
      queuedPosition: Math.max(0, queuedLength - 1),
      effective,
      queue: {
        queuedCount: this.queue.size(),
        processState: this.processState
      }
    };
  }

  interruptActiveRun(): { interrupted: boolean; runId?: string; reason?: string } {
    if (!this.activeRunAbortController || !this.activeRunId) {
      return {
        interrupted: false,
        reason: "NO_ACTIVE_RUN"
      };
    }

    if (this.processState === "interrupting") {
      return {
        interrupted: true,
        runId: this.activeRunId
      };
    }

    this.interruptRequestedRunId = this.activeRunId;
    this.setProcessState("interrupting", this.activeRunId, this.activeRun?.messageId, this.activeRun ?? undefined);
    this.appendEvent(
      createEvent({
        sessionId: this.view.agentDialogSessionId,
        runId: this.activeRunId,
        type: "status",
        payload: {
          processState: "interrupting"
        }
      })
    );
    this.activeRunAbortController.abort();
    return {
      interrupted: true,
      runId: this.activeRunId
    };
  }

  setPermissionMode(permissionMode: PermissionMode): { permissionMode: PermissionMode; modeVersion: number } {
    if (this.defaults.permissionMode !== permissionMode) {
      this.defaults.permissionMode = permissionMode;
      this.modeVersion += 1;
      this.stateStore.persistRuntimeDefaults(this.defaults);
      this.stateStore.persistSession(this.toSessionRecord());
      this.appendEvent(
        createEvent({
          sessionId: this.view.agentDialogSessionId,
          type: "mode-change",
          payload: {
            permissionMode: this.defaults.permissionMode,
            modeVersion: this.modeVersion,
            processState: this.processState
          }
        })
      );
      this.appendEvent(
        createEvent({
          sessionId: this.view.agentDialogSessionId,
          type: "status",
          payload: {
            permissionMode: this.defaults.permissionMode,
            processState: this.processState
          }
        })
      );
    }
    return {
      permissionMode: this.defaults.permissionMode,
      modeVersion: this.modeVersion
    };
  }

  setModel(model: string): { model: string } {
    const nextModel = model.trim();
    if (nextModel.length === 0) {
      throw new Error("MODEL_REQUIRED");
    }
    if (this.view.availableModels.length > 0 && !this.view.availableModels.includes(nextModel)) {
      throw new Error("MODEL_NOT_AVAILABLE");
    }
    if (this.defaults.model !== nextModel) {
      this.defaults.model = nextModel;
      this.stateStore.persistRuntimeDefaults(this.defaults);
      this.stateStore.persistSession(this.toSessionRecord());
      this.appendEvent(
        createEvent({
          sessionId: this.view.agentDialogSessionId,
          type: "status",
          payload: {
            model: this.defaults.model,
            processState: this.processState,
            availableModels: this.view.availableModels,
            availableModelOptions: this.availableModelOptions()
          }
        })
      );
    }
    return {
      model: this.defaults.model
    };
  }

  private async runProvider(input: QueuedMessage) {
    const abortController = new AbortController();
    const startedAt = new Date().toISOString();
    const deadlineAt = this.deadlineFrom(startedAt);
    this.activeRunAbortController = abortController;
    this.activeRunId = input.runId;
    this.activeRun = {
      runId: input.runId,
      messageId: input.messageId,
      status: "running",
      startedAt,
      ...(deadlineAt ? { deadlineAt } : {})
    };
    this.setProcessState("running", input.runId, input.messageId, this.activeRun);
    this.emitQueueChanged();
    const timeout = this.startActiveRunTimeout(input, abortController);
    try {
      for await (const event of this.provider.run({
        messageId: input.messageId,
        runId: input.runId,
        text: input.input.text,
        sessionId: this.view.agentDialogSessionId,
        externalSessionId: this.externalSessionId,
        workspacePath: this.view.workspacePath,
        stateRoot: this.view.stateRoot,
        workspaceSystemPrompt: this.ensureWorkspaceSystemPrompt(),
        model: input.effective.model,
        permissionMode: input.effective.permissionMode,
        thinkingEnabled: input.effective.thinkingEnabled,
        attachments: input.input.attachments ?? [],
        browserClientId: input.client?.browserClientId,
        abortSignal: abortController.signal,
        requestApproval: async (approvalInput) =>
          await this.requestProviderApproval({
            runId: input.runId,
            permissionMode: input.effective.permissionMode,
            approval: approvalInput
          })
      })) {
        if (this.timedOutRunIds.has(input.runId)) {
          break;
        }
        this.captureExternalSessionId(event);
        if (event.type === "file_changed") {
          this.recordProviderFileChange(event.payload);
        }
        this.appendEvent(event);
      }
      if (this.timedOutRunIds.has(input.runId)) {
        return;
      }
      for (const change of this.workspaceObservation.refreshSnapshot()) {
        this.appendEvent(
          createEvent({
            sessionId: this.view.agentDialogSessionId,
            runId: input.runId,
            type: "file_changed",
            payload: toFileChangedPayload(change)
          })
        );
      }
      if (this.hasPendingApprovalForRun(input.runId)) {
        this.activeRun = this.activeRun ? { ...this.activeRun, status: "waiting_approval" } : null;
        this.setProcessState("waiting_approval", input.runId, input.messageId, this.activeRun ?? undefined);
      } else {
        await this.maybeQueueGitGovernanceAfterRun(input);
        this.markLastRun(input, "completed");
        this.setProcessState("idle");
      }
    } catch (error) {
      if (this.timedOutRunIds.has(input.runId)) {
        return;
      }
      if (this.interruptRequestedRunId === input.runId && isAbortError(error)) {
        this.appendEvent(
          createEvent({
            sessionId: this.view.agentDialogSessionId,
            runId: input.runId,
            type: "turn.completed",
            payload: {
              status: "interrupted",
              externalSessionId: this.externalSessionId
            }
          })
        );
        this.markLastRun(input, "interrupted");
        this.setProcessState("idle");
        return;
      }
      this.setProcessState("failed");
      this.markLastRun(input, "failed", error instanceof Error ? error.message : "provider failed");
      this.appendEvent(
        createEvent({
          sessionId: this.view.agentDialogSessionId,
          runId: input.runId,
          type: "error",
          payload: {
            message: error instanceof Error ? error.message : "provider failed"
          }
        })
      );
    } finally {
      if (timeout) {
        clearTimeout(timeout);
      }
      if (this.activeRunId === input.runId) {
        this.activeRunAbortController = null;
        this.activeRunId = null;
        this.activeRun = null;
      }
      if (this.interruptRequestedRunId === input.runId) {
        this.interruptRequestedRunId = null;
      }
      this.timedOutRunIds.delete(input.runId);
      this.persistQueueState();
      this.emitQueueChanged();
    }
  }

  private async runQueuedProvider(runId: string) {
    const queued = this.queue.remove((message) => message.runId === runId);
    if (!queued) {
      return;
    }
    await this.runProvider(queued);
  }

  private async maybeQueueGitGovernanceAfterRun(input: QueuedMessage): Promise<void> {
    if (input.isGitGovernance) {
      return;
    }
    if (this.hasQueuedGitGovernance()) {
      return;
    }
    if (!(await this.hasInstalledSkill(GIT_GOVERNANCE_SKILL_CODE))) {
      this.emitGitGovernanceStatus("skipped", "GIT_GOVERNANCE_SKILL_NOT_INSTALLED");
      return;
    }

    try {
      const status = await getWorkspaceGitStatus({ workspacePath: this.view.workspacePath });
      if (!status.git.available) {
        this.emitGitGovernanceStatus("skipped", "GIT_NOT_AVAILABLE");
        return;
      }
      if (!status.git.isRepo) {
        this.emitGitGovernanceStatus("skipped", "WORKSPACE_NOT_GIT_REPO");
        return;
      }
      if (status.files.length === 0) {
        return;
      }
      this.queueGitGovernanceMessage();
    } catch (error) {
      this.emitGitGovernanceStatus(
        "skipped",
        error instanceof Error ? error.message : "WORKSPACE_GIT_STATUS_FAILED"
      );
    }
  }

  private queueGitGovernanceMessage(): void {
    const queued: QueuedMessage = {
      messageId: `msg_git_${nanoid(10)}`,
      runId: `run_git_${nanoid(10)}`,
      input: {
        text: GIT_GOVERNANCE_MESSAGE,
        attachments: []
      },
      effective: { ...this.defaults },
      queuedAt: new Date().toISOString(),
      isGitGovernance: true
    };

    this.stateStore.appendHistoryInput({
      messageId: queued.messageId,
      runId: queued.runId,
      text: queued.input.text,
      attachments: [],
      effective: queued.effective,
      queuedAt: queued.queuedAt
    });
    this.queue.push(queued);
    this.persistQueueState();
    this.emitQueueChanged();
    this.emitGitGovernanceStatus("queued", "WORKSPACE_HAS_GIT_CHANGES", queued.runId);
    this.providerChain = this.providerChain.then(() => this.runQueuedProvider(queued.runId));
    void this.providerChain;
  }

  private hasQueuedGitGovernance(): boolean {
    return this.queue.snapshot().some((message) => message.isGitGovernance);
  }

  private async hasInstalledSkill(skillCode: string): Promise<boolean> {
    const installed = await new SkillRegistryStore(this.view.stateRoot).list();
    return installed.some((skill) => skill.skillCode === skillCode);
  }

  private emitGitGovernanceStatus(status: "queued" | "skipped", reason: string, runId?: string): void {
    this.appendEvent(
      createEvent({
        sessionId: this.view.agentDialogSessionId,
        type: "status",
        payload: {
          processState: this.processState,
          gitGovernance: {
            status,
            reason,
            runId
          }
        }
      })
    );
  }

  private recordProviderFileChange(payload: unknown): void {
    if (!isFileChangedPayload(payload)) {
      return;
    }
    this.workspaceObservation.recordFileChange({
      path: payload.path,
      changeType: payload.changeType ?? "updated",
      source: payload.source ?? "provider",
      gitStatus: payload.gitStatus,
      sizeBytes: payload.sizeBytes,
      modifiedAt: payload.modifiedAt
    });
  }

  private async requestProviderApproval(input: {
    runId: string;
    permissionMode: PermissionMode;
    approval: ProviderApprovalRequest;
  }): Promise<ProviderApprovalDecision> {
    if (shouldAutoApprove(input.permissionMode, input.approval)) {
      return "approved";
    }
    const approvalId = `appr_${nanoid(10)}`;
    this.appendEvent(
      createEvent({
        sessionId: this.view.agentDialogSessionId,
        runId: input.runId,
        type: "approval.requested",
        payload: {
          approvalId,
          title: input.approval.title,
          body: input.approval.body,
          kind: input.approval.kind,
          metadata: input.approval.metadata
        }
      })
    );
    return await new Promise<ProviderApprovalDecision>((resolve) => {
      this.pendingApprovalResolvers.set(approvalId, resolve);
    });
  }

  recordBrowserLease(browserClientId: string, replacedPrevious: boolean): void {
    this.stateStore.persistBrowserLease({
      browserClientId,
      replacedPrevious
    });
  }

  private captureExternalSessionId(event: Omit<AgentEventEnvelope, "seq">) {
    const payload = event.payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return;
    }

    const externalSessionId = (payload as Record<string, unknown>).externalSessionId;
    if (typeof externalSessionId === "string" && externalSessionId.length > 0) {
      this.externalSessionId = externalSessionId;
      this.stateStore.persistSession(this.toSessionRecord());
      this.persistQueueState();
    }
  }

  private ensureWorkspaceSystemPrompt(): string {
    const prompt = ensureWorkspaceSystemPromptSync(this.view.stateRoot);
    upsertWorkspaceSystemPromptConfigSync(this.view.stateRoot, prompt);
    return prompt.content;
  }

  private updateMetadataFromEvent(event: AgentEventEnvelope): void {
    if (event.type !== "assistant.message") {
      return;
    }
    const payload = toRecord(event.payload);
    const text = stringOrUndefined(payload?.text);
    if (!text) {
      return;
    }
    this.sessionMetadata.recordMessage(this.view.agentDialogSessionId, {
      role: "assistant",
      text
    });
  }

  private setProcessState(
    nextState: string,
    activeRunId?: string,
    activeMessageId?: string,
    activeRun?: ActiveRunSnapshot
  ) {
    this.processState = nextState;
    this.stateStore.persistProcessState({
      processState: this.processState,
      externalSessionId: this.externalSessionId,
      activeRunId,
      activeMessageId,
      activeStartedAt: activeRun?.startedAt,
      activeDeadlineAt: activeRun?.deadlineAt,
      queuedCount: this.queue.size(),
      queueUpdatedAt: new Date().toISOString(),
      lastRun: this.lastRun
    });
  }

  private toSessionRecord() {
    return {
      agentDialogSessionId: this.view.agentDialogSessionId,
      projectId: this.view.projectId,
      agentSessionId: this.view.agentSessionId,
      provider: this.view.provider,
      runnerMode: this.view.runnerMode,
      workspacePath: this.view.workspacePath,
      stateRoot: this.view.stateRoot,
      availableModels: this.view.availableModels,
      availableModelOptions: this.availableModelOptions(),
      gateway: this.view.gateway,
      externalSessionId: this.externalSessionId,
      defaults: this.defaults,
      modeVersion: this.modeVersion
    };
  }

  private availableModelOptions(): ProviderModelOption[] {
    if (Array.isArray(this.view.availableModelOptions) && this.view.availableModelOptions.length > 0) {
      return this.view.availableModelOptions;
    }
    return this.view.availableModels.map((id) => ({
      id,
      provider: this.view.provider as ProviderName,
      runnerMode: this.view.runnerMode as RunnerMode
    }));
  }

  private hasPendingApprovalForRun(runId: string): boolean {
    for (const pending of this.pendingApprovals.values()) {
      if (pending.runId === runId) {
        return true;
      }
    }
    return false;
  }

  private syncPendingApprovals(event: AgentEventEnvelope): void {
    if (event.type === "approval.requested") {
      const payload = toRecord(event.payload);
      const approvalId = stringOrUndefined(payload?.approvalId) ?? `approval-${event.seq}`;
      const pending: PendingApprovalRecord = {
        approvalId,
        runId: event.runId,
        title: stringOrUndefined(payload?.title) ?? "需要确认",
        body: stringOrUndefined(payload?.body),
        createdAt: event.timestamp
      };
      this.pendingApprovals.set(approvalId, pending);
      this.persistPendingApprovals();
      this.activeRun = this.activeRun && event.runId === this.activeRun.runId
        ? { ...this.activeRun, status: "waiting_approval" }
        : this.activeRun;
      this.setProcessState("waiting_approval", event.runId, this.activeRun?.messageId, this.activeRun ?? undefined);
      return;
    }
    if (event.type === "approval.resolved") {
      const payload = toRecord(event.payload);
      const approvalId = stringOrUndefined(payload?.approvalId);
      if (approvalId) {
        this.pendingApprovals.delete(approvalId);
        this.persistPendingApprovals();
      }
    }
  }

  private persistPendingApprovals() {
    this.stateStore.persistPendingApprovals(Array.from(this.pendingApprovals.values()));
  }

  private startActiveRunTimeout(input: QueuedMessage, abortController: AbortController): NodeJS.Timeout | null {
    const timeoutMs = this.processOptions.activeRunTimeoutMs ?? 0;
    if (timeoutMs <= 0) {
      return null;
    }
    return setTimeout(() => {
      if (this.activeRunId !== input.runId || this.timedOutRunIds.has(input.runId)) {
        return;
      }
      this.timedOutRunIds.add(input.runId);
      this.appendEvent(
        createEvent({
          sessionId: this.view.agentDialogSessionId,
          runId: input.runId,
          type: "turn.completed",
          payload: {
            status: "timeout"
          }
        })
      );
      this.markLastRun(input, "timeout", "ACTIVE_RUN_TIMEOUT");
      this.activeRunAbortController = null;
      this.activeRunId = null;
      this.activeRun = null;
      this.setProcessState("idle");
      this.emitQueueChanged();
      abortController.abort();
    }, timeoutMs);
  }

  private deadlineFrom(startedAt: string): string | undefined {
    const timeoutMs = this.processOptions.activeRunTimeoutMs ?? 0;
    if (timeoutMs <= 0) {
      return undefined;
    }
    return new Date(Date.parse(startedAt) + timeoutMs).toISOString();
  }

  private markLastRun(
    input: Pick<QueuedMessage, "runId" | "messageId">,
    status: LastRunSnapshot["status"],
    reason?: string
  ) {
    this.lastRun = {
      runId: input.runId,
      messageId: input.messageId,
      status,
      finishedAt: new Date().toISOString(),
      ...(reason ? { reason } : {})
    };
  }

  private persistQueueState() {
    const snapshot = this.getQueueSnapshot();
    this.stateStore.persistProcessState({
      processState: this.processState,
      externalSessionId: this.externalSessionId,
      activeRunId: snapshot.activeRun?.runId,
      activeMessageId: snapshot.activeRun?.messageId,
      activeStartedAt: snapshot.activeRun?.startedAt,
      activeDeadlineAt: snapshot.activeRun?.deadlineAt,
      queuedCount: snapshot.queuedCount,
      queueUpdatedAt: snapshot.updatedAt,
      lastRun: snapshot.lastRun
    });
  }

  private emitQueueChanged() {
    const snapshot = this.getQueueSnapshot();
    this.appendEvent(
      createEvent({
        sessionId: this.view.agentDialogSessionId,
        type: "queue_changed",
        payload: {
          processState: snapshot.processState,
          activeRunId: snapshot.activeRun?.runId ?? null,
          queuedCount: snapshot.queuedCount,
          queuedRunIds: snapshot.queuedMessages.map((message) => message.runId),
          updatedAt: snapshot.updatedAt
        }
      })
    );
  }
}

function toQueueItem(message: QueuedMessage, position: number): ProcessQueueItem {
  return {
    runId: message.runId,
    messageId: message.messageId,
    textPreview: previewText(message.input.text),
    status: "queued",
    queuedAt: message.queuedAt,
    position
  };
}

function previewText(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= 120) {
    return normalized;
  }
  return `${normalized.slice(0, 117)}...`;
}

function toQueueProcessState(processState: string): ProcessQueueSnapshot["processState"] {
  if (processState === "interrupting") {
    return "cancelling";
  }
  if (
    processState === "idle" ||
    processState === "queued" ||
    processState === "running" ||
    processState === "waiting_approval" ||
    processState === "cancelling" ||
    processState === "failed"
  ) {
    return processState;
  }
  return "idle";
}

function isAbortError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const message = error.message.toLowerCase();
  return message === "aborted" || message.includes("abort");
}

function applyOverrides(defaults: RuntimeDefaults, overrides?: RuntimeOverrides): RuntimeDefaults {
  if (!overrides) {
    return defaults;
  }
  return {
    model: overrides.model ?? defaults.model,
    permissionMode: overrides.permissionMode ?? defaults.permissionMode,
    thinkingEnabled: overrides.thinkingEnabled ?? defaults.thinkingEnabled
  };
}

function toUploadedFile(attachment: UploadedFile & { absolutePath?: string }): UploadedFile {
  return {
    uploadId: attachment.uploadId,
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
    sizeBytes: attachment.sizeBytes,
    sha256: attachment.sha256,
    storage: attachment.storage,
    createdAt: attachment.createdAt
  };
}

function toFileChangedPayload(change: WorkspaceChangedFile): FileChangedPayload {
  return {
    path: change.path,
    changeType: change.changeType,
    source: change.source,
    gitStatus: change.gitStatus,
    sizeBytes: change.sizeBytes,
    modifiedAt: change.modifiedAt
  };
}

function isFileChangedPayload(payload: unknown): payload is FileChangedPayload {
  return typeof payload === "object" && payload !== null && typeof (payload as FileChangedPayload).path === "string";
}

function shouldAutoApprove(
  permissionMode: PermissionMode,
  approval: ProviderApprovalRequest
): boolean {
  if (permissionMode === "bypassPermissions") {
    return true;
  }
  if (permissionMode === "acceptEdits") {
    return approval.kind === "file_change";
  }
  if (permissionMode === "plan") {
    if (approval.kind !== "file_change") {
      return false;
    }
    const changedPaths = extractChangedPaths(approval.metadata);
    return changedPaths.length > 0 && changedPaths.every((path) => isPlanPath(path));
  }
  return false;
}

function extractChangedPaths(metadata: Record<string, unknown> | undefined): string[] {
  if (!metadata) {
    return [];
  }
  const candidates = new Set<string>();
  const directPath = stringOrUndefined(metadata.path);
  if (directPath) {
    candidates.add(directPath);
  }

  for (const current of arrayOfUnknown(metadata.paths)) {
    const value = stringOrUndefined(current);
    if (value) {
      candidates.add(value);
    }
  }

  for (const change of arrayOfUnknown(metadata.changes)) {
    const record = toRecord(change);
    const path = stringOrUndefined(record?.path);
    if (path) {
      candidates.add(path);
    }
  }

  return Array.from(candidates);
}

function isPlanPath(path: string): boolean {
  const normalized = path.replaceAll("\\", "/").replace(/^\.?\//, "");
  return normalized === ".claude/plans" || normalized.startsWith(".claude/plans/");
}

function arrayOfUnknown(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function toRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
