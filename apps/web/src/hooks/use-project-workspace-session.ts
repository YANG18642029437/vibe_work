import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { createProjectSession, getProject, getProjectPreview } from "@/lib/api/control-plane-client"
import { listSessionMetadata, listWorkspaceChanges, listWorkspaceFiles } from "@/lib/api/agent-dialog-client"
import { getBrowserClientId } from "@/lib/browser-client-id"

export function useProjectWorkspaceSession(projectId: string) {
  const browserClientId = useMemo(() => getBrowserClientId(), [])

  const projectQuery = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject(projectId),
    enabled: projectId.length > 0,
  })

  const sessionQuery = useQuery({
    queryKey: ["project-session", projectId, browserClientId],
    queryFn: () =>
      createProjectSession(projectId, {
        browserClientId,
      }),
    enabled: projectId.length > 0,
    retry: false,
  })

  const filesQuery = useQuery({
    queryKey: ["project-files", projectId, sessionQuery.data?.session.agentDialogSessionId],
    queryFn: () =>
      listWorkspaceFiles({
        agentDialogBaseUrl: sessionQuery.data!.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionQuery.data!.session.agentDialogSessionId,
        accessToken: sessionQuery.data!.runtimeAccess.accessToken ?? undefined,
      }),
    enabled: sessionQuery.isSuccess,
  })

  const previewQuery = useQuery({
    queryKey: ["project-preview", projectId],
    queryFn: () => getProjectPreview(projectId),
    enabled: sessionQuery.isSuccess,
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
    sessionQuery,
    filesQuery,
    previewQuery,
    changesQuery,
    sessionHistoryQuery,
  }
}
