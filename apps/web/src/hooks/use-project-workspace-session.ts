import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { createProjectRuntime, getProject, getProjectPreview, type ProjectSessionView } from "@/lib/api/control-plane-client"
import { createAgentDialogSession, listSessionMetadata, listWorkspaceChanges, listWorkspaceFiles } from "@/lib/api/agent-dialog-client"
import { getBrowserClientId } from "@/lib/browser-client-id"

export function useProjectWorkspaceSession(projectId: string, options: { showHiddenFiles?: boolean } = {}) {
  const browserClientId = useMemo(() => getBrowserClientId(), [])
  const showHiddenFiles = options.showHiddenFiles ?? false

  const projectQuery = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject(projectId),
    enabled: projectId.length > 0,
  })

  const runtimeQuery = useQuery({
    queryKey: ["project-runtime", projectId, browserClientId],
    queryFn: () =>
      createProjectRuntime(projectId, {
        browserClientId,
      }),
    enabled: projectId.length > 0,
    retry: false,
  })

  const sessionQuery = useQuery({
    queryKey: ["agent-dialog-session", projectId, browserClientId, runtimeQuery.data?.sandbox.agentDialogPublicBaseUrl],
    queryFn: async () => {
      const runtime = runtimeQuery.data!
      const session = await createAgentDialogSession({
        agentDialogBaseUrl: runtime.sandbox.agentDialogPublicBaseUrl,
        projectId,
        agentSessionId: `web_${browserClientId}`,
        provider: runtime.project.provider,
        runnerMode: runtime.project.runnerMode,
        workspacePath: runtime.sandbox.workspacePath,
        stateRoot: `${runtime.sandbox.workspacePath}/.agent-state`,
        defaults: {
          model: "gpt-5.5",
          permissionMode: "acceptEdits",
          thinkingEnabled: true,
        },
        restorePolicy: "restore_or_create",
        accessToken: runtime.runtimeAccess.accessToken ?? undefined,
      })
      return toProjectSessionView(runtime, session, browserClientId)
    },
    enabled: runtimeQuery.isSuccess,
    retry: (failureCount, error) => failureCount < 12 && isAgentDialogStartupError(error),
    retryDelay: (failureCount) => Math.min(500 * (failureCount + 1), 2500),
  })

  const filesQuery = useQuery({
    queryKey: ["project-files", projectId, sessionQuery.data?.session.agentDialogSessionId, showHiddenFiles],
    queryFn: () =>
      listWorkspaceFiles({
        agentDialogBaseUrl: sessionQuery.data!.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionQuery.data!.session.agentDialogSessionId,
        accessToken: sessionQuery.data!.runtimeAccess.accessToken ?? undefined,
        showHiddenFiles,
      }),
    enabled: sessionQuery.isSuccess,
  })

  const previewQuery = useQuery({
    queryKey: ["project-preview", projectId],
    queryFn: () => getProjectPreview(projectId),
    enabled: runtimeQuery.isSuccess,
    retry: false,
  })

  const changesQuery = useQuery({
    queryKey: ["project-workspace-changes", projectId, sessionQuery.data?.session.agentDialogSessionId],
    queryFn: () =>
      listWorkspaceChanges({
        agentDialogBaseUrl: sessionQuery.data!.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionQuery.data!.session.agentDialogSessionId,
        accessToken: sessionQuery.data!.runtimeAccess.accessToken ?? undefined,
      }),
    enabled: sessionQuery.isSuccess,
  })

  const sessionHistoryQuery = useQuery({
    queryKey: ["project-session-history", projectId, sessionQuery.data?.sandbox.agentDialogPublicBaseUrl],
    queryFn: () =>
      listSessionMetadata({
        agentDialogBaseUrl: sessionQuery.data!.sandbox.agentDialogPublicBaseUrl,
        projectId,
        limit: 20,
        accessToken: sessionQuery.data!.runtimeAccess.accessToken ?? undefined,
      }),
    enabled: sessionQuery.isSuccess,
  })

  return {
    projectQuery,
    runtimeQuery,
    sessionQuery,
    filesQuery,
    previewQuery,
    changesQuery,
    sessionHistoryQuery,
  }
}

function isAgentDialogStartupError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false
  }
  const message = error.message.toLowerCase()
  return (
    message.includes("failed to fetch") ||
    message.includes("http 502") ||
    message.includes("http 503") ||
    message.includes("connection refused")
  )
}

function toProjectSessionView(
  runtime: Awaited<ReturnType<typeof createProjectRuntime>>,
  session: Awaited<ReturnType<typeof createAgentDialogSession>>,
  browserClientId: string,
): ProjectSessionView {
  return {
    project: runtime.project,
    session: {
      agentSessionId: session.agentSessionId,
      agentDialogSessionId: session.agentDialogSessionId,
      provider: runtime.project.provider,
      runnerMode: runtime.project.runnerMode,
      sessionStatus: "ready",
      externalSessionId: session.externalSessionId ?? null,
      availableModels: session.availableModels,
      availableModelOptions: session.availableModelOptions,
      lastActiveAt: new Date().toISOString(),
    },
    sandbox: runtime.sandbox,
    runtimeDefaults: {
      model: session.defaults.model,
      permissionMode: session.defaults.permissionMode,
      thinkingEnabled: session.defaults.thinkingEnabled,
    },
    capabilities: {
      supportsInterrupt: true,
      supportsApproval: true,
      supportsReasoning: true,
      supportsAttachments: true,
      supportsSlashTools: true,
    },
    runtimeAccess: runtime.runtimeAccess,
    browserLease: {
      browserClientId,
      replacedPrevious: false,
    },
  }
}
