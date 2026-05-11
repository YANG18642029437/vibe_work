import { nanoid } from "nanoid";
import { createEvent, type AgentEventEnvelope, type FileChangedPayload } from "../events/agent-event";
import type {
  PermissionMode,
  ProviderAdapter,
  ProviderApprovalDecision,
  ProviderApprovalRequest,
  RuntimeDefaults,
  RuntimeOverrides
} from "../providers/provider-adapter";
import { resolveUploadedFiles, type ResolvedUploadedFile, type UploadedFile } from "../uploads/uploaded-file";
import { WorkspaceObservationStore, type WorkspaceChangedFile } from "../workspace/workspace-observation";
import type { WorkspaceGitStatusFile } from "../workspace/workspace-git-status";
import { EventBus } from "./event-bus";
import { MessageQueue } from "./message-queue";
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
};

export interface DialogProcessView {
  agentDialogSessionId: string;
  projectId: string;
  agentSessionId: string;
  provider: string;
  runnerMode: string;
  workspacePath: string;
  stateRoot: string;
  availableModels: string[];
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
  private interruptRequestedRunId: string | null = null;
  private pendingApprovals = new Map<string, PendingApprovalRecord>();
  private pendingApprovalResolvers = new Map<string, (decision: ProviderApprovalDecision) => void>();
  private readonly workspaceObservation: WorkspaceObservationStore;
  private readonly sessionMetadata: SessionMetadataStore;

  constructor(
    readonly view: Omit<DialogProcessView, "processState" | "externalSessionId" | "defaults" | "modeVersion">,
    private readonly provider: ProviderAdapter,
    defaults: RuntimeDefaults,
    initialExternalSessionId: string | null = null,
    initialModeVersion = 1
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

  loadTranscript(input: { afterSeq?: number; limit?: number }) {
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
      effective
    };

    this.stateStore.appendHistoryInput({
      messageId: queued.messageId,
      runId: queued.runId,
      text: queued.input.text,
      attachments: queued.input.attachments.map(toUploadedFile),
      browserClientId: queued.client?.browserClientId,
      effective: queued.effective,
      queuedAt: new Date().toISOString()
    });
    this.sessionMetadata.recordMessage(this.view.agentDialogSessionId, {
      role: "user",
      text: queued.input.text
    });
    const queuedLength = this.queue.push(queued);
    this.providerChain = this.providerChain.then(() => this.runProvider(queued));
    void this.providerChain;

    return {
      accepted: true,
      runId: queued.runId,
      queuedPosition: Math.max(0, queuedLength - 1),
      effective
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
    this.setProcessState("interrupting", this.activeRunId);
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
            processState: this.processState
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
    this.activeRunAbortController = abortController;
    this.activeRunId = input.runId;
    this.setProcessState("running", input.runId);
    try {
      for await (const event of this.provider.run({
        messageId: input.messageId,
        runId: input.runId,
        text: input.input.text,
        sessionId: this.view.agentDialogSessionId,
        externalSessionId: this.externalSessionId,
        workspacePath: this.view.workspacePath,
        stateRoot: this.view.stateRoot,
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
        this.captureExternalSessionId(event);
        if (event.type === "file_changed") {
          this.recordProviderFileChange(event.payload);
        }
        this.appendEvent(event);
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
        this.setProcessState("waiting_approval");
      } else {
        this.setProcessState("idle");
      }
    } catch (error) {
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
        this.setProcessState("idle");
        return;
      }
      this.setProcessState("failed");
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
      if (this.activeRunId === input.runId) {
        this.activeRunAbortController = null;
        this.activeRunId = null;
      }
      if (this.interruptRequestedRunId === input.runId) {
        this.interruptRequestedRunId = null;
      }
    }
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
      this.stateStore.persistProcessState({
        processState: this.processState,
        externalSessionId: this.externalSessionId
      });
    }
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

  private setProcessState(nextState: string, activeRunId?: string) {
    this.processState = nextState;
    this.stateStore.persistProcessState({
      processState: this.processState,
      externalSessionId: this.externalSessionId,
      activeRunId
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
      gateway: this.view.gateway,
      externalSessionId: this.externalSessionId,
      defaults: this.defaults,
      modeVersion: this.modeVersion
    };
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
      this.setProcessState("waiting_approval", event.runId);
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
